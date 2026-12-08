import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountId } from '@polkadot-api/substrate-bindings';
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('../src/chain/identity-client', () => ({ readIdentitySnapshot: mocks.read }));
import { identityKey, lookupIdentities } from '../src/chain/identity';
const address = (byte: number) => AccountId(0).dec(new Uint8Array(32).fill(byte));
afterEach(() => { vi.clearAllMocks(); });
describe('live identity lookup results', () => {
  it('omits failed reads so merging does not erase a saved name', async () => {
    const owner = address(11); const key = identityKey(owner);
    const saved = { [key]: { address: owner, display: 'Saved name' } };
    mocks.read.mockRejectedValue(new Error('RPC unavailable'));
    const result = await lookupIdentities([owner]);
    expect(result).toEqual({});
    expect(Object.assign(saved, result)[key].display).toBe('Saved name');
  });
  it('returns and caches confirmed null to remove a former name', async () => {
    const owner = address(12); const key = identityKey(owner);
    mocks.read.mockResolvedValue({ identities: { [key]: null } });
    expect(await lookupIdentities([owner])).toEqual({ [key]: null });
    expect(await lookupIdentities([owner])).toEqual({ [key]: null });
    expect(mocks.read).toHaveBeenCalledOnce();
  });
  it('deduplicates simultaneous requests without caching failures', async () => {
    const owner = address(13); const key = identityKey(owner);
    let reject!: (error: Error) => void;
    mocks.read.mockReturnValue(new Promise((_, rejectRequest) => { reject = rejectRequest; }));
    const first = lookupIdentities([owner]);
    const second = lookupIdentities([owner]);
    await vi.waitFor(() => expect(mocks.read).toHaveBeenCalledOnce());
    reject(new Error('Offline'));
    expect(await first).toEqual({}); expect(await second).toEqual({});
    const identity = { address: owner, display: 'Current name' };
    mocks.read.mockResolvedValue({ identities: { [key]: identity } });
    expect(await lookupIdentities([owner])).toEqual({ [key]: identity });
    expect(mocks.read).toHaveBeenCalledTimes(2);
  });
});
