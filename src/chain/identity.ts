import { AccountId } from '@polkadot-api/substrate-bindings';

export const PEOPLE_GENESIS = '0x67fa177a097bfa18f77ea95ab56e9bcdfeb0e5b8a40e46298bb93e16b6fc5008';
export interface PublicIdentity { address: string; display: string; parent?: { address: string; display: string } }
export interface IdentitySnapshot { chainGenesis: string; blockHash: string; blockNumber: number; generatedAt: string; identities: Record<string, PublicIdentity | null> }
export function identityKey(address: string): string {
  try { return '0x' + Array.from(AccountId().enc(address.trim()), byte => byte.toString(16).padStart(2, '0')).join(''); }
  catch { return ''; }
}
function cleanText(text: string): string { return text.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 128); }
export function decodeIdentityData(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const { type, value } = data as { type?: unknown; value?: unknown };
  if (typeof type !== 'string' || !/^Raw(?:[0-9]|[12][0-9]|3[0-2])$/.test(type)) return '';
  try {
    const bytes = value instanceof Uint8Array ? value : (value as { asBytes?: () => Uint8Array })?.asBytes?.();
    if (!bytes || bytes.length > 32) return '';
    return cleanText(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch { return ''; }
}
export function parseIdentitySnapshot(value: unknown): IdentitySnapshot {
  const data = value as IdentitySnapshot;
  if (!data || data.chainGenesis !== PEOPLE_GENESIS || !/^0x[0-9a-f]{64}$/.test(data.blockHash) || !Number.isSafeInteger(data.blockNumber) || data.blockNumber < 0 || !Number.isFinite(Date.parse(data.generatedAt)) || !data.identities || typeof data.identities !== 'object' || Array.isArray(data.identities) || Object.keys(data.identities).length > 10000) throw new Error('Invalid identity snapshot');
  const identities: IdentitySnapshot['identities'] = {};
  for (const [key, identity] of Object.entries(data.identities)) {
    if (!/^0x[0-9a-f]{64}$/.test(key)) throw new Error('Invalid identity key');
    if (identity === null) { identities[key] = null; continue; }
    if (!identity || identityKey(identity.address) !== key || typeof identity.display !== 'string' || !identity.display || cleanText(identity.display) !== identity.display) throw new Error('Invalid public identity');
    const result: PublicIdentity = { address: identity.address, display: identity.display };
    if (identity.parent) {
      if (!identityKey(identity.parent.address) || typeof identity.parent.display !== 'string' || !identity.parent.display || cleanText(identity.parent.display) !== identity.parent.display) throw new Error('Invalid parent identity');
      result.parent = { address: identity.parent.address, display: identity.parent.display };
    }
    identities[key] = result;
  }
  return { chainGenesis: PEOPLE_GENESIS, blockHash: data.blockHash, blockNumber: data.blockNumber, generatedAt: data.generatedAt, identities };
}
export async function loadIdentitySnapshot(url = '/identities.json'): Promise<IdentitySnapshot> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Identity snapshot unavailable');
  return parseIdentitySnapshot(await response.json());
}
const cache = new Map<string, { value: PublicIdentity | null; expires: number }>();
const inFlight = new Map<string, Promise<PublicIdentity | null | undefined>>();
export async function lookupIdentities(addresses: string[]): Promise<Record<string, PublicIdentity | null>> {
  const unique = [...new Map(addresses.slice(0, 50).filter(address => identityKey(address)).map(address => [identityKey(address), address])).values()];
  const result: Record<string, PublicIdentity | null> = {};
  const pending = unique.filter(address => {
    const key = identityKey(address);
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) { result[key] = cached.value; return false; }
    return !inFlight.has(key);
  });
  if (pending.length) {
    const request = import('./identity-client').then(({ readIdentitySnapshot }) => readIdentitySnapshot(pending));
    for (const address of pending) {
      const key = identityKey(address);
      const value = request.then(snapshot => {
        const identity = snapshot.identities[key] ?? null;
        cache.set(key, { value: identity, expires: Date.now() + 300000 });
        return identity;
      }).catch(() => undefined).finally(() => { inFlight.delete(key); });
      inFlight.set(key, value);
    }
  }
  await Promise.all(unique.map(async address => {
    const key = identityKey(address);
    if (!(key in result)) {
      const request = inFlight.get(key);
      const value = request ? await request : cache.get(key)?.value;
      // An absent result preserves saved names when the live chain is unavailable.
      if (value !== undefined) result[key] = value;
    }
  }));
  return result;
}
