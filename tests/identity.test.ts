import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountId, Binary } from '@polkadot-api/substrate-bindings';
import { decodeIdentityData, identityKey, parseIdentitySnapshot, PEOPLE_GENESIS } from '../src/chain/identity';
const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('polkadot-api', () => ({ createClient: mocks.createClient }));
vi.mock('polkadot-api/ws-provider', () => ({ getWsProvider: (endpoint: string) => endpoint }));
vi.mock('@polkadot-api/descriptors', () => ({ people: {} }));
import { readIdentitySnapshot } from '../src/chain/identity-client';
const address = AccountId(0).dec(new Uint8Array(32).fill(1));
const parent = AccountId(0).dec(new Uint8Array(32).fill(2));
const raw = (text: string) => ({ type: `Raw${new TextEncoder().encode(text).length}`, value: Binary.fromText(text) });
const block = { hash: `0x${'a'.repeat(64)}`, number: 10 };
afterEach(() => { vi.clearAllMocks(); });
describe('public identities', () => {
  it('normalizes account keys independently of SS58 prefix', () => {
    expect(identityKey(address)).toBe(identityKey(AccountId(42).dec(new Uint8Array(32).fill(1))));
    expect(identityKey('invalid')).toBe('');
  });
  it('decodes only raw text, removes control characters and rejects invalid UTF8', () => {
    expect(decodeIdentityData(raw('  Alice\u202e\n '))).toBe('Alice');
    expect(decodeIdentityData({ type: 'Sha256', value: Binary.fromText('not a display') })).toBe('');
    expect(decodeIdentityData({ type: 'Raw1', value: new Uint8Array([255]) })).toBe('');
    expect(decodeIdentityData({ type: 'None' })).toBe('');
  });
  it('pins parent/subidentity reads to the same finalized block', async () => {
    const identity = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce({ info: { display: raw('Parent') } });
    const superOf = vi.fn().mockResolvedValue([parent, raw('Child')]);
    const destroy = vi.fn();
    mocks.createClient.mockReturnValue({ getChainSpecData: async () => ({ genesisHash: PEOPLE_GENESIS }), getFinalizedBlock: async () => block, getTypedApi: () => ({ query: { Identity: { IdentityOf: { getValue: identity }, SuperOf: { getValue: superOf } } } }), destroy });
    const snapshot = await readIdentitySnapshot([address]);
    expect(snapshot.identities[identityKey(address)]).toEqual({ address, display: 'Parent/Child', parent: { address: parent, display: 'Parent' } });
    for (const call of [...identity.mock.calls, ...superOf.mock.calls]) expect(call[1].at).toBe(block.hash);
    expect(destroy).toHaveBeenCalledOnce();
  });
  it('rejects a wrong genesis before looking up a name', async () => {
    const query = vi.fn(); const destroy = vi.fn();
    mocks.createClient.mockReturnValue({ getChainSpecData: async () => ({ genesisHash: 'wrong' }), getTypedApi: query, destroy });
    await expect(readIdentitySnapshot([address], ['wss://test'])).rejects.toThrow(/unavailable/);
    expect(query).not.toHaveBeenCalled(); expect(destroy).toHaveBeenCalledOnce();
  });
  it('accepts a missing identity and rejects snapshot address/key mismatch', () => {
    const snapshot = { chainGenesis: PEOPLE_GENESIS, blockHash: block.hash, blockNumber: 10, generatedAt: '2026-12-08T00:00:00Z', identities: { [identityKey(address)]: null } };
    expect(parseIdentitySnapshot(snapshot).identities[identityKey(address)]).toBeNull();
    expect(() => parseIdentitySnapshot({ ...snapshot, identities: { [identityKey(address)]: { address: parent, display: 'Wrong' } } })).toThrow(/Invalid public/);
  });
});
