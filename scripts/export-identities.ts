import { readFile, writeFile } from 'node:fs/promises';
import { parseCatalogue } from '../src/chain/catalogue';
import { readIdentitySnapshot } from '../src/chain/identity-client';
const catalogue = parseCatalogue(JSON.parse(await readFile('public/catalogue.json', 'utf8')));
const snapshot = await readIdentitySnapshot(catalogue.items.map(item => item.owner));
await writeFile('public/identities.json', `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`Exported ${Object.values(snapshot.identities).filter(Boolean).length} public identities for ${Object.keys(snapshot.identities).length} owners at finalized People block ${snapshot.blockNumber}`);
