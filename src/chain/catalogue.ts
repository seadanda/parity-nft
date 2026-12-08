import { AccountId } from '@polkadot-api/substrate-bindings';

export const ASSET_HUB_GENESIS = '0x68d56f15f85d3136970ec16946040bc1752654e906147f7e43e9d539d7c3de2f';
export const MAX_ITEMS = 10000;
export interface CatalogueItem {
  id: number;
  hash: string;
  tier: string;
  rarity: string;
  owner: string;
  metadataUri: string;
  image: string;
  animationUrl: string;
}
export type Item = CatalogueItem;
export interface Catalogue {
  chainGenesis: string;
  collectionId: number;
  blockHash: string;
  blockNumber: number;
  generatedAt: string;
  items: CatalogueItem[];
}
const hashPattern = /^0x[0-9a-f]{64}$/;
const tiers = new Set(['Silver', 'Graphite', 'Bronze', 'Copper', 'Emerald', 'Sapphire', 'Green', 'Ruby', 'Gold', 'Magenta', 'Obelisk', 'Obelisk Ultra']);
const isId = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 0xffffffff;
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid catalogue object');
  return value as Record<string, unknown>;
}
function string(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Invalid catalogue string');
  return value;
}
export function ownerMatches(owner: string, query: string): boolean {
  try {
    const codec = AccountId();
    return codec.enc(owner).every((byte, index) => byte === codec.enc(query.trim())[index]);
  } catch { return false; }
}
export function parseCatalogue(value: unknown): Catalogue {
  const data = object(value);
  if (data.chainGenesis !== ASSET_HUB_GENESIS || !isId(data.collectionId) || !hashPattern.test(string(data.blockHash)) || !isId(data.blockNumber) || !Number.isFinite(Date.parse(string(data.generatedAt)))) throw new Error('Invalid catalogue provenance');
  if (!Array.isArray(data.items) || data.items.length > MAX_ITEMS) throw new Error('Invalid catalogue inventory');
  const ids = new Set<number>();
  const hashes = new Set<string>();
  const items = data.items.map((raw): CatalogueItem => {
    const item = object(raw);
    if (!isId(item.id) || ids.has(item.id) || !hashPattern.test(string(item.hash)) || hashes.has(String(item.hash))) throw new Error('Invalid or duplicate NFT identity');
    if (!tiers.has(string(item.tier)) || !ownerMatches(string(item.owner), string(item.owner))) throw new Error('Invalid NFT attributes or owner');
    const metadataUri = string(item.metadataUri);
    if (!/^ipfs:\/\/[a-zA-Z0-9]+(?:\/[^\s]*)?$/.test(metadataUri)) throw new Error('Invalid metadata URI');
    const image = string(item.image);
    const animationUrl = string(item.animationUrl);
    if (image && !/^ipfs:\/\/[a-zA-Z0-9]+(?:\/[^\s]*)?$/.test(image) && image !== `/tier-images/${String(item.tier).toLowerCase().replaceAll(' ', '-')}.png`) throw new Error('Invalid preview image');
    if (animationUrl && !/^ipfs:\/\/[a-zA-Z0-9]+(?:[/?][^\s]*)?$/.test(animationUrl)) throw new Error('Invalid animation URI');
    ids.add(item.id); hashes.add(String(item.hash));
    return { id: item.id, hash: string(item.hash), tier: string(item.tier), rarity: string(item.rarity), owner: string(item.owner), metadataUri, image, animationUrl };
  }).sort((a, b) => a.id - b.id);
  return { chainGenesis: ASSET_HUB_GENESIS, collectionId: data.collectionId, blockHash: string(data.blockHash), blockNumber: data.blockNumber, generatedAt: string(data.generatedAt), items };
}
export function findItemByHash(catalogue: Catalogue, hash: string): CatalogueItem | undefined {
  return catalogue.items.find(item => item.hash === hash.toLowerCase());
}
const cached = new Map<string, Promise<Catalogue>>();
export function loadCatalogue(url = '/catalogue.json'): Promise<Catalogue> {
  const previous = cached.get(url);
  if (previous) return previous;
  const result = fetch(url).then(async response => {
    if (!response.ok) throw new Error('The public catalogue is unavailable');
    return parseCatalogue(await response.json());
  }).catch(error => { cached.delete(url); throw error; });
  cached.set(url, result);
  return result;
}
