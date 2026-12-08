import { writeFile } from 'node:fs/promises';
import { dot } from '@polkadot-api/descriptors';
import { ASSET_HUB_GENESIS, MAX_ITEMS, parseCatalogue } from '../src/chain/catalogue';
import { withChain, RPC_ENDPOINTS } from '../src/chain/client';
import { fetchPublicMetadata, metadataTraits } from '../src/chain/metadata';

const args = process.argv.slice(2);
function argument(name: string): string | undefined { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1]; }
const collectionId = Number(argument('--collection'));
if (!Number.isSafeInteger(collectionId) || collectionId < 0 || !argument('--collection')) throw new Error('Pass a verified collection ID with --collection');
const genesis = argument('--genesis');
if (genesis !== ASSET_HUB_GENESIS) throw new Error(`Pass --genesis ${ASSET_HUB_GENESIS} to confirm the chain`);
const output = argument('--out') ?? 'public/catalogue.json';
const endpoint = argument('--rpc');
console.log(`Reading collection ${collectionId} from the finalized chain`);
const snapshot = await withChain(async (client, signal) => {
  const api = client.getTypedApi(dot);
  const block = await client.getFinalizedBlock();
  console.log(`Reading finalized block ${block.number} (${block.hash})`);
  const options = { at: block.hash, signal };
  const collection = await api.query.Nfts.Collection.getValue(collectionId, options);
  if (!collection) throw new Error('Collection does not exist');
  if (collection.items > MAX_ITEMS) throw new Error('Collection exceeds the export limit');
  const [entries, metadata, attributes] = await Promise.all([
    api.query.Nfts.Item.getEntries(collectionId, options),
    api.query.Nfts.ItemMetadataOf.getEntries(collectionId, options),
    api.query.Nfts.Attribute.getEntries(collectionId, options),
  ]);
  if (entries.length !== collection.items) throw new Error('Collection item count did not match the finalized inventory');
  const metadataById = new Map(metadata.map(entry => [entry.keyArgs[1], entry.value.data.asText()]));
  const traits = new Map<number, Record<string, string>>();
  for (const entry of attributes) {
    const [, id, namespace, key] = entry.keyArgs;
    if (id === undefined || namespace.type !== 'ItemOwner') continue;
    const name = key.asText();
    if (!['hash', 'tier', 'rarity'].includes(name)) continue;
    const values = traits.get(id) ?? {};
    values[name] = entry.value[0].asText(); traits.set(id, values);
  }
  console.log(`Read ${entries.length} items, ${metadata.length} metadata entries and ${attributes.length} attributes`);
  return { entries: entries.sort((a, b) => a.keyArgs[1] - b.keyArgs[1]), metadataById, traits, block };
}, endpoint ? [endpoint] : RPC_ENDPOINTS, 60000);
const { entries, metadataById, traits, block } = snapshot;
const items = [];
const verifiedMetadata = new Map<string, ReturnType<typeof fetchPublicMetadata>>();
let completed = 0;
for (let offset = 0; offset < entries.length; offset += 4) {
  const batch = await Promise.all(entries.slice(offset, offset + 4).map(async entry => {
    const id = entry.keyArgs[1];
    const metadataUri = metadataById.get(id);
    if (!metadataUri) throw new Error(`NFT ${id} lacks metadata`);
    let request = verifiedMetadata.get(metadataUri);
    if (!request) { request = fetchPublicMetadata(metadataUri); verifiedMetadata.set(metadataUri, request); }
    const metadata = await request;
    const publicTraits = metadataTraits(metadata);
    const onChain = traits.get(id) ?? {};
    for (const key of ['hash', 'tier', 'rarity']) {
      if (onChain[key] && publicTraits[key] && onChain[key] !== publicTraits[key]) throw new Error(`NFT ${id} has conflicting public ${key}`);
    }
    const values = { ...publicTraits, ...onChain };
    if (values.id !== String(id)) throw new Error(`NFT ${id} metadata identifies a different item`);
    if (!values.hash || !values.tier || !values.rarity) throw new Error(`NFT ${id} lacks public hash, tier or rarity`);
    console.log(`Verified metadata ${++completed}/${entries.length} (NFT ${id})`);
    return { id, hash: values.hash, tier: values.tier, rarity: values.rarity, owner: entry.value.owner, metadataUri, image: metadata.image ?? '', animationUrl: metadata.animation_url ?? '' };
  }));
  items.push(...batch);
}
const catalogue = parseCatalogue({ chainGenesis: genesis, collectionId, blockHash: block.hash, blockNumber: block.number, generatedAt: new Date().toISOString(), items });
await writeFile(output, `${JSON.stringify(catalogue, null, 2)}\n`, { flag: 'w' });
console.log(`Exported ${catalogue.items.length} public NFTs at finalized block ${catalogue.blockNumber} to ${output}`);
