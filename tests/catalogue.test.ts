import { describe, expect, it } from 'vitest';
import { AccountId } from '@polkadot-api/substrate-bindings';
import { ASSET_HUB_GENESIS, findItemByHash, ownerMatches, parseCatalogue } from '../src/chain/catalogue';
const owner = AccountId(0).dec(new Uint8Array(32).fill(1));
const fixture = () => ({ chainGenesis: ASSET_HUB_GENESIS, collectionId: 674, blockHash: `0x${'a'.repeat(64)}`, blockNumber: 100, generatedAt: '2026-12-08T00:00:00.000Z', items: [{ id: 1, hash: `0x${'b'.repeat(64)}`, tier: 'Gold', rarity: 'Ultra Rare', owner, metadataUri: 'ipfs://bafypublicmetadata', image: '/tier-images/gold.png', animationUrl: '' }] });
describe('public catalogue', () => {
  it('retains only public schema fields and never resolves an unknown hash', () => {
    const value = fixture();
    const parsed = parseCatalogue({ ...value, email: 'private@example.com' });
    expect(parsed).toEqual(value);
    expect(findItemByHash(parsed, `0x${'c'.repeat(64)}`)).toBeUndefined();
    expect(findItemByHash(parsed, value.items[0].hash)?.id).toBe(1);
  });
  it('rejects duplicate identities and a different chain', () => {
    const value = fixture();
    expect(() => parseCatalogue({ ...value, items: [...value.items, value.items[0]] })).toThrow(/duplicate/);
    expect(() => parseCatalogue({ ...value, chainGenesis: `0x${'0'.repeat(64)}` })).toThrow(/provenance/);
  });
  it('rejects unsafe metadata and preview locations', () => {
    const value = fixture();
    expect(() => parseCatalogue({ ...value, items: [{ ...value.items[0], metadataUri: 'http://localhost/private' }] })).toThrow(/metadata/);
    expect(() => parseCatalogue({ ...value, items: [{ ...value.items[0], image: 'javascript:alert(1)' }] })).toThrow(/preview/);
  });
  it('compares the same public key across SS58 prefixes and rejects invalid addresses', () => {
    expect(ownerMatches(owner, AccountId(42).dec(new Uint8Array(32).fill(1)))).toBe(true);
    expect(ownerMatches(owner, AccountId(0).dec(new Uint8Array(32).fill(2)))).toBe(false);
    expect(ownerMatches('invalid', 'invalid')).toBe(false);
  });
});
