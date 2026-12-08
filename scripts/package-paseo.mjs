import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const source = path.resolve(process.argv[2] ?? 'dist-paseo');
const destination = path.resolve('paseo-package');
const app = path.join(destination, 'app');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const index = await readFile(path.join(source, 'index.html'), 'utf8');
if (/\b(?:src|href)=["']\/(?!\/)/.test(index)) throw new Error('Build with --base=./ for portable asset paths');
const catalogueBytes = await readFile(path.join(source, 'catalogue.json'));
const catalogue = JSON.parse(catalogueBytes);
if (!Number.isSafeInteger(catalogue.collectionId) || !/^0x[\da-f]{64}$/i.test(catalogue.blockHash) || !Array.isArray(catalogue.items) || !catalogue.items.length) {
  throw new Error('A nonempty verified catalogue is required');
}
const assetNames = (await readdir(path.join(source, 'assets'))).filter(name => /\.(?:js|css|woff2?)$/.test(name));
const scripts = await Promise.all(assetNames.filter(name => name.endsWith('.js')).map(name => readFile(path.join(source, 'assets', name), 'utf8')));
if (!scripts.some(script => script.includes('Archive edition'))) throw new Error('Build with VITE_ARCHIVE_ONLY=true before packaging');
if (source === destination || source.startsWith(`${destination}${path.sep}`)) throw new Error('Build source must be outside paseo-package');

const renderer = ['viewer.html', 'style.css', 'p5.min.js', 'sketch.js'];
for (const file of renderer) {
  const [built, original] = await Promise.all([readFile(path.join(source, file)), readFile(path.join('public', file))]);
  if (!built.equals(original)) throw new Error(`Artwork bytes changed: ${file}`);
}
const tiers = (await readdir(path.join(source, 'tier-images'))).filter(name => name.endsWith('.png'));
const thumbnails = (await readdir(path.join(source, 'tier-thumbnails'))).filter(name => name.endsWith('.webp'));
if (thumbnails.length !== 24) throw new Error('Expected 24 generated gallery thumbnails');
const heroFiles = ['hero-viewer.html', 'hero-scene.js', 'royal_esplanade_2k.hdr', 'logo3d-joined_uv.glb', 'hero-lib/build/three.module.js', 'hero-lib/build/three.core.js', 'hero-lib/examples/jsm/loaders/GLTFLoader.js', 'hero-lib/examples/jsm/loaders/HDRLoader.js', 'hero-lib/examples/jsm/utils/BufferGeometryUtils.js', 'hero-lib/LICENSE'];
const files = [...heroFiles, 'index.html', 'catalogue.json', 'identities.json', 'font-license.txt', 'parity-10-years-logo.png', ...renderer, ...assetNames.map(name => `assets/${name}`), ...tiers.map(name => `tier-images/${name}`), ...thumbnails.map(name => `tier-thumbnails/${name}`)].sort();
await rm(destination, { recursive: true, force: true });
await mkdir(app, { recursive: true });
const inventory = [];
for (const file of files) {
  const input = path.join(source, file);
  if (!(await stat(input)).isFile()) throw new Error(`Expected a regular file: ${file}`);
  const bytes = await readFile(input);
  await mkdir(path.dirname(path.join(app, file)), { recursive: true });
  await cp(input, path.join(app, file));
  inventory.push({ path: file, bytes: bytes.length, sha256: hash(bytes) });
}
const description = "View the closed Parity anniversary NFT collection and its original artwork.";
const rootExample = { $v: 1, displayName: '10 Years of Parity', description, icon: { cid: 'REPLACE_WITH_PUBLISHED_ICON_CID', format: 'png' } };
const appManifest = { $v: 1, appVersion: [1, 0, 0], kind: 'app' };
await writeFile(path.join(destination, 'root-manifest.example.json'), `${JSON.stringify(rootExample, null, 2)}\n`);
await writeFile(path.join(destination, 'app-manifest.json'), `${JSON.stringify(appManifest, null, 2)}\n`);
await writeFile(path.join(destination, 'polkadot-app-deploy.config.ts'), `export default {
  domain: 'tenyearsofparity.paseo',
  displayName: '10 Years of Parity',
  description: ${JSON.stringify(description)},
  icon: { path: './app/parity-10-years-logo.png', format: 'png' },
  executables: [{ kind: 'app', path: './app', appVersion: [1, 0, 0] }],
};\n`);
await writeFile(path.join(destination, 'inventory.json'), `${JSON.stringify({ format: 1, mode: 'archive-only', catalogue: { collectionId: catalogue.collectionId, blockHash: catalogue.blockHash, blockNumber: catalogue.blockNumber, items: catalogue.items.length, sha256: hash(catalogueBytes) }, totalBytes: inventory.reduce((total, file) => total + file.bytes, 0), files: inventory }, null, 2)}\n`);
await writeFile(path.join(destination, 'SHA256SUMS'), inventory.map(file => `${file.sha256}  app/${file.path}\n`).join(''));
console.log(`Prepared ${files.length} files (${inventory.reduce((total, file) => total + file.bytes, 0)} bytes) in ${app}`);
console.log('No content was uploaded and no name records were changed.');
