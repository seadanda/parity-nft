import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false }, account: { type: 'string' }, receipt: { type: 'string' }, inventory: { type: 'string' } } });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = process.env.BULLETIN_CLI_DIR;
assert(cli, 'Set BULLETIN_CLI_DIR to the built publishing-tool checkout');
const requireCli = createRequire(path.join(path.resolve(cli), 'package.json'));
const dependency = name => import(pathToFileURL(requireCli.resolve(name)).href);
const local = name => import(pathToFileURL(path.join(path.resolve(cli), 'dist', `${name}.js`)).href);
const [{ loadStack }, { connectChainClient }, { probeChunks }, { Keyring }, { cryptoWaitReady, decodeAddress }, { getTxCreator }, { CID }] = await Promise.all([
  local('stacks'), local('genesis'), local('chunk-probe'), dependency('@polkadot/keyring'), dependency('@polkadot/util-crypto'), dependency('polkadot-api/tx-creator'), import(pathToFileURL(path.join(path.resolve(cli), 'node_modules/multiformats/dist/src/cid.js')).href),
]);
const environment = 'paseo-next-v2';
const endpoint = 'wss://paseo-bulletin-next-rpc.polkadot.io';
const genesisHash = '0x8cfe6717dc4becfda2e13c488a1e2061ff2dfee96e7d031157f72d36716c0a22';
const inventory = JSON.parse(await readFile(values.inventory ?? path.join(root, 'docs/bulletin-renewal-inventory.json'), 'utf8'));
assert.equal(inventory.environment, environment);
assert.equal(inventory.genesisHash, genesisHash);
assert(inventory.blocks.length > 0 && inventory.blocks.length <= 1000, 'Unexpected inventory size');
const entries = new Map();
for (const block of inventory.blocks) {
  assert(Number.isSafeInteger(block.bytes) && block.bytes > 0, 'Invalid block size');
  const cid = CID.parse(block.cid);
  assert.equal(cid.multihash.digest.length, 32, 'Expected a 256-bit content hash');
  const hash = `0x${Buffer.from(cid.multihash.digest).toString('hex')}`;
  if (entries.has(hash)) assert.equal(entries.get(hash).bytes, block.bytes, 'Conflicting content hash');
  entries.set(hash, { cid: block.cid, bytes: block.bytes, hash });
}
const blocks = [...entries.values()];
const totalBytes = blocks.reduce((sum, block) => sum + BigInt(block.bytes), 0n);
const grantBytes = 1024n ** 3n;
assert(totalBytes * 3n < grantBytes, 'Inventory exceeds the bounded renewal grant');
const stack = await loadStack({ env: environment });
assert.equal(stack.network, 'testnet');
assert.equal(stack.chains.Bulletin.genesisHash, genesisHash);
assert(stack.chains.Bulletin.rpc.includes(endpoint));
assert.equal(stack.bulletinAutoAuthorize, true);
assert(stack.bulletinAuthorizer, 'The configured testnet has no authorizer');
await cryptoWaitReady();
const keyring = new Keyring({ type: 'sr25519' });
let key;
if (process.env.BULLETIN_RENEWAL_SEED) {
  try { key = keyring.addFromUri(process.env.BULLETIN_RENEWAL_SEED); }
  catch { throw new Error('BULLETIN_RENEWAL_SEED is not a valid sr25519 seed'); }
}
const account = values.account ?? process.env.BULLETIN_RENEWAL_ADDRESS ?? key?.address;
assert(account, 'Set BULLETIN_RENEWAL_ADDRESS or pass --account for a read-only check');
const sameAccount = (a, b) => Buffer.from(decodeAddress(a)).equals(Buffer.from(decodeAddress(b)));
if (key) assert(sameAccount(account, key.address), 'The seed does not match the renewal account');
if (values.apply) assert(key, '--apply requires BULLETIN_RENEWAL_SEED');
const signer = key && getTxCreator(key.publicKey, 'Sr25519', bytes => key.sign(bytes));
const receiptPath = values.receipt ?? process.env.BULLETIN_RENEWAL_RECEIPT ?? '/tmp/parity-nft-renewal-receipt.json';
const receipt = { environment, endpoint, genesisHash, account, mode: values.apply ? 'apply' : 'read-only', checkedAt: new Date().toISOString(), transactions: [], complete: false };
const json = value => JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2);
const client = await connectChainClient(stack, 'Bulletin', [endpoint]);
const api = client.getUnsafeApi();
const at = async () => client._request('chain_getFinalizedHead', []);
const mortality = { mortal: true, period: 64 };
async function snapshot() {
  const hash = await at();
  const [number, retention, authorization, registrations] = await Promise.all([
    api.query.System.Number.getValue({ at: hash }),
    api.query.TransactionStorage.RetentionPeriod.getValue({ at: hash }),
    api.apis.BulletinTransactionStorageApi.account_authorization(account, { at: hash }),
    api.query.DataRenewal.Renewals.getValues(blocks.map(block => [block.hash]), { at: hash }),
  ]);
  const probeClient = { _request: (method, params) => method === 'chain_getFinalizedHead' ? Promise.resolve(hash) : client._request(method, params) };
  const presence = await probeChunks(blocks.map(block => block.cid), { client: probeClient, atFinalized: true });
  return { hash, number: Number(number), retention: Number(retention), authorization, blocks: blocks.map((block, i) => ({ ...block, presence: presence[i], renewal: registrations[i] ?? null })) };
}
function authorizationStatus(state) {
  const auth = state.authorization;
  if (!auth) return { needsGrant: true, needsRefresh: false };
  for (const name of ['expires_at', 'bytes_allowance', 'bytes_permanent_used', 'transactions_allowance', 'transactions_used']) assert(auth[name] != null, `Missing authorization field: ${name}`);
  // Seven days at the expected six-second block interval; also bounded by half a retention window.
  const buffer = Math.max(100800, Math.floor(state.retention / 2));
  return {
    needsRefresh: Number(auth.expires_at) <= state.number + buffer,
    needsGrant: BigInt(auth.bytes_allowance) - BigInt(auth.bytes_permanent_used) < totalBytes * 3n || Number(auth.transactions_allowance) - Number(auth.transactions_used) < blocks.length * 3,
  };
}
function authorizationHealthy(state) {
  const status = authorizationStatus(state);
  return !status.needsGrant && !status.needsRefresh;
}
async function submit(tx, txSigner, label, nonce) {
  try {
    const result = await tx.createAndSubmit(txSigner, { mortality, ...(nonce === undefined ? {} : { nonce }) });
    receipt.transactions.push({ label, txHash: result.txHash, block: result.block, ok: result.ok, ...(result.ok ? {} : { dispatchError: result.dispatchError }) });
    assert(result.ok, `Dispatch failed for ${label}: ${json(result.dispatchError)}`);
    return result;
  } catch (error) {
    receipt.failedTransactions ??= [];
    receipt.failedTransactions.push({ label, error: error instanceof Error ? error.message : 'Transaction failed without an error message' });
    throw error;
  }
}

try {
  let state = await snapshot();
  receipt.before = state;
  assert(state.retention > 0, 'Invalid retention period');
  const missing = state.blocks.filter(block => block.presence.present !== true);
  assert.equal(missing.length, 0, `${missing.length} blocks are missing or could not be verified; restore them before renewal`);
  const conflicts = state.blocks.filter(block => block.renewal && (!sameAccount(block.renewal.account, account) || !block.renewal.recurring));
  assert.equal(conflicts.length, 0, `${conflicts.length} blocks have a different renewal owner or a one-time renewal; review those registrations without replacing them`);
  receipt.authorizationMaintenance = authorizationStatus(state);
  receipt.pending = state.blocks.filter(block => !block.renewal).map(block => block.cid);
  // Validate both calls against live metadata before any grant can be submitted.
  await Promise.all([
    api.tx.TransactionStorage.refresh_account_authorization({ who: account }).getEncodedData(),
    api.tx.TransactionStorage.authorize_account({ who: account, transactions: 10000, bytes: grantBytes }).getEncodedData(),
  ]);
  if (values.apply && !authorizationHealthy(state)) {
    const authorizer = keyring.addFromUri(stack.bulletinAuthorizer);
    const authorizerSigner = getTxCreator(authorizer.publicKey, 'Sr25519', bytes => authorizer.sign(bytes));
    if (authorizationStatus(state).needsGrant) {
      await submit(api.tx.TransactionStorage.authorize_account({ who: account, transactions: 10000, bytes: grantBytes }), authorizerSigner, 'Grant renewal allowance to the dedicated account');
      state = await snapshot();
      assert(state.authorization, 'Authorization is absent after finalization');
      assert(!authorizationStatus(state).needsGrant, 'Allowance remains insufficient after the bounded grant');
    }
    if (authorizationStatus(state).needsRefresh) {
      const previousExpiration = Number(state.authorization.expires_at);
      // Grants add quota without extending an active authorization's expiry.
      await submit(api.tx.TransactionStorage.refresh_account_authorization({ who: account }), authorizerSigner, 'Refresh the dedicated account authorization expiry');
      state = await snapshot();
      assert(state.authorization, 'Authorization is absent after refreshing expiry');
      assert(Number(state.authorization.expires_at) > previousExpiration, 'Authorization expiry did not advance');
    }
    assert(authorizationHealthy(state), 'Authorization remains insufficient after maintenance');
  }
  if (values.apply) {
    const pending = state.blocks.filter(block => !block.renewal);
    for (let offset = 0; offset < pending.length; offset += 6) {
      const batch = pending.slice(offset, offset + 6);
      const hash = await at();
      const checks = await Promise.all(batch.map(block => api.apis.BulletinTransactionStorageApi.can_renew(account, { type: 'ContentHash', value: block.hash }, { at: hash })));
      for (let index = 0; index < checks.length; index++) assert(checks[index] === true, `Renewal is not allowed for ${batch[index].cid}`);
      const accountState = await api.query.System.Account.getValue(account, { at: hash });
      const nonce = Number(accountState.nonce);
      assert(Number.isSafeInteger(nonce), 'Invalid account nonce');
      const results = await Promise.allSettled(batch.map((block, index) => submit(api.tx.DataRenewal.enable_auto_renew({ content_hash: block.hash }), signer, block.cid, nonce + index)));
      const failed = results.filter(result => result.status === 'rejected');
      assert.equal(failed.length, 0, `${failed.length} renewal transactions failed; read the finalized state before retrying`);
      console.log(`Finalized renewals: ${Math.min(offset + batch.length, pending.length)}/${pending.length}`);
    }
  }
  receipt.after = await snapshot();
  receipt.complete = authorizationHealthy(receipt.after) && receipt.after.blocks.every(block => block.presence.present === true && block.renewal?.recurring && sameAccount(block.renewal.account, account));
  console.log(json({ mode: receipt.mode, account, blocks: blocks.length, totalBytes, retentionBlocks: receipt.after.retention, authorizationExpiresAt: receipt.after.authorization?.expires_at ?? null, autoRenewed: receipt.after.blocks.filter(block => block.renewal?.recurring && sameAccount(block.renewal.account, account)).length, complete: receipt.complete, receipt: receiptPath }));
  if (!receipt.complete) process.exitCode = 2;
} catch (error) {
  receipt.error = error instanceof Error ? error.message : 'Renewal maintenance failed';
  console.error(receipt.error);
  process.exitCode = 1;
} finally {
  await mkdir(path.dirname(path.resolve(receiptPath)), { recursive: true });
  await writeFile(receiptPath, `${json(receipt)}\n`);
  client.destroy();
  key?.lock();
}
