import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.argv[2] ?? '/tmp/parity-nft-recovery');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const files = new Map();
async function include(name, source = name) {
  assert(!path.isAbsolute(name) && name.split('/').every(part => part && part !== '.' && part !== '..'), `Unsafe path: ${name}`);
  const input = path.join(root, source);
  assert((await lstat(input)).isFile(), `Expected a regular file: ${source}`);
  const bytes = await readFile(input);
  assert(!files.has(name), `Duplicate path: ${name}`);
  files.set(name, bytes);
  return bytes;
}
const parse = bytes => JSON.parse(bytes.toString('utf8'));
const original = await include('originals/collection-674.car', 'bulletin-preservation/collection-674.car');
assert.equal(digest(original), '3e9a7976bc45da351d6dad82fc6b0ecca253ab2aea8c500a6b18d7939b19d6a9', 'Original collection CAR differs from the verified import');
for (const name of ['inventory.json', 'summary.json', 'parity-nft-bulletin-originals.json', 'parity-nft-bulletin-gateway.json']) {
  await include(`originals/${name}`, `bulletin-preservation/${name}`);
}
const proof = parse(await include('viewer/car-verification.json', 'bulletin-preservation/viewer-car-verification.json'));
const uploaded = parse(await include('viewer/uploaded.json', 'bulletin-preservation/viewer-uploaded.json'));
const published = parse(await include('viewer/published.json', 'bulletin-preservation/viewer-published.json'));
const viewerCar = await include('viewer/viewer.ipfs.car', 'bulletin-preservation/viewer.ipfs.car');
assert.equal(digest(viewerCar), proof.sha256, 'Viewer CAR differs from the verified DAG');
assert.equal(viewerCar.length, proof.bytes);
assert.equal(proof.closureVerified, true);
assert.deepEqual(proof.roots, [uploaded.ipfsCid]);
assert.equal(proof.blocks, proof.reachableBlocks);
assert.equal(uploaded.storageCid, published.contentCid);
for (const [name, cid] of [['viewer-storage', uploaded.storageCid], ['icon', published.iconCid]]) {
  const receipt = parse(await include(`viewer/${name}-blocks.json`, `bulletin-preservation/${name}-blocks.json`));
  const bytes = await include(`viewer/${name}.car`, `bulletin-preservation/${name}.car`);
  assert.equal(digest(bytes), receipt.carSha256, `Digest mismatch: ${name}.car`);
  assert.deepEqual(receipt.roots, [cid]);
  assert(receipt.blocks.some(block => block.cid === cid), `Missing root: ${name}`);
}
try {
  await lstat(path.join(root, 'bulletin-preservation/renewal-receipt.json'));
  await include('renewal-receipt.json', 'bulletin-preservation/renewal-receipt.json');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

await include('offline-restore.json', 'bulletin-preservation/offline-restore.json');

const inventory = parse(await include('viewer/inventory.json', 'paseo-package/inventory.json'));
assert.equal(inventory.mode, 'archive-only');
for (const file of inventory.files) {
  assert(!path.isAbsolute(file.path) && file.path.split('/').every(part => part && part !== '.' && part !== '..'), 'Unsafe app path');
  const bytes = await include(`viewer/app/${file.path}`, `paseo-package/app/${file.path}`);
  assert.equal(bytes.length, file.bytes, `Size mismatch: ${file.path}`);
  assert.equal(digest(bytes), file.sha256, `Digest mismatch: ${file.path}`);
}
for (const name of ['app-manifest.json', 'root-manifest.example.json', 'polkadot-app-deploy.config.ts']) {
  await include(`viewer/${name}`, `paseo-package/${name}`);
}
for (const name of ['restore-collection.md', 'bulletin-preservation.md', 'paseo-deployment.md']) await include(`docs/${name}`);
const ordered = () => [...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
files.set('bundle.json', Buffer.from(`${JSON.stringify({
  format: 1,
  collectionId: 674,
  originalCarSha256: digest(original),
  viewerIpfsCid: uploaded.ipfsCid,
  viewerStorageCid: uploaded.storageCid,
  storageWrapperIncluded: true,
  files: ordered().map(([name, bytes]) => ({ path: name, bytes: bytes.length, sha256: digest(bytes) })),
}, null, 2)}\n`));
files.set('SHA256SUMS', Buffer.from(ordered().map(([name, bytes]) => `${digest(bytes)}  ${name}\n`).join('')));

// Fixed tar metadata and gzip headers make identical inputs produce identical archives.
function tarEntry(name, bytes) {
  const header = Buffer.alloc(512);
  const split = name.length <= 100 ? -1 : name.lastIndexOf('/');
  const basename = split < 0 ? name : name.slice(split + 1);
  const prefix = split < 0 ? '' : name.slice(0, split);
  assert(Buffer.byteLength(basename) <= 100 && Buffer.byteLength(prefix) <= 155, 'Path exceeds ustar limits');
  header.write(basename, 0, 100);
  const octal = (value, offset, width) => {
    const encoded = value.toString(8).padStart(width - 1, '0') + '\0';
    assert.equal(encoded.length, width);
    header.write(encoded, offset, width);
  };
  octal(0o644, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(bytes.length, 124, 12);
  octal(0, 136, 12);
  header.fill(32, 148, 156);
  header.write('0', 156);
  header.write('ustar\0', 257);
  header.write('00', 263);
  header.write(prefix, 345, 155);
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return [header, bytes, Buffer.alloc((512 - bytes.length % 512) % 512)];
}
const archive = gzipSync(Buffer.concat([...ordered().flatMap(([name, bytes]) => tarEntry(name, bytes)), Buffer.alloc(1024)]), { level: 9 });
const name = 'parity-nft-recovery.tar.gz';
await mkdir(output, { recursive: true });
await writeFile(path.join(output, name), archive);
await writeFile(path.join(output, `${name}.sha256`), `${digest(archive)}  ${name}\n`);
console.log(JSON.stringify({ archive: path.join(output, name), bytes: archive.length, sha256: digest(archive), files: files.size, originalCidsPreserved: true, viewerIpfsCid: uploaded.ipfsCid, storageWrapperIncluded: true }, null, 2));
