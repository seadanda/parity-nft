import { createClient } from 'polkadot-api';
import { getWsProvider } from 'polkadot-api/ws-provider';
import { people } from '@polkadot-api/descriptors';
import { AccountId } from '@polkadot-api/substrate-bindings';
import { PEOPLE_GENESIS, decodeIdentityData, identityKey, parseIdentitySnapshot, type IdentitySnapshot, type PublicIdentity } from './identity';
export const PEOPLE_ENDPOINTS = ['wss://polkadot-people-rpc.polkadot.io', 'wss://sys.ibp.network/people-polkadot'];
export async function readIdentitySnapshot(addresses: string[], endpoints = PEOPLE_ENDPOINTS): Promise<IdentitySnapshot> {
  if (addresses.length > 10000) throw new Error('Identity lookup limit exceeded');
  const unique = [...new Map(addresses.map(address => { const key = identityKey(address); if (!key) throw new Error('Invalid owner address'); return [key, AccountId(0).dec(AccountId().enc(address))]; })).values()];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    const client = createClient(getWsProvider(endpoint));
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          if ((await client.getChainSpecData()).genesisHash !== PEOPLE_GENESIS) throw new Error('Wrong People chain genesis');
          const block = await client.getFinalizedBlock();
          const api = client.getTypedApi(people);
          const options = { at: block.hash, signal: controller.signal };
          const identities: IdentitySnapshot['identities'] = {};
          for (let offset = 0; offset < unique.length; offset += 8) {
            await Promise.all(unique.slice(offset, offset + 8).map(async address => {
              const registration = await api.query.Identity.IdentityOf.getValue(address, options);
              const display = decodeIdentityData(registration?.info.display);
              let identity: PublicIdentity | null = display ? { address, display } : null;
              if (!identity) {
                const parent = await api.query.Identity.SuperOf.getValue(address, options);
                if (parent) {
                  const parentRegistration = await api.query.Identity.IdentityOf.getValue(parent[0], options);
                  const parentDisplay = decodeIdentityData(parentRegistration?.info.display);
                  const subDisplay = decodeIdentityData(parent[1]);
                  if (parentDisplay && subDisplay) identity = { address, display: `${parentDisplay}/${subDisplay}`, parent: { address: parent[0], display: parentDisplay } };
                }
              }
              identities[identityKey(address)] = identity;
            }));
          }
          return parseIdentitySnapshot({ chainGenesis: PEOPLE_GENESIS, blockHash: block.hash, blockNumber: block.number, generatedAt: new Date().toISOString(), identities });
        })(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('Identity lookup timed out')); }, 20000); }),
      ]);
    } catch (error) { lastError = error; }
    finally { clearTimeout(timer); controller.abort(); client.destroy(); }
  }
  throw new Error('Public identity lookup unavailable', { cause: lastError });
}
