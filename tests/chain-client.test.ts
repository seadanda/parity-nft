import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountId } from '@polkadot-api/substrate-bindings';
import { ASSET_HUB_GENESIS, type Catalogue } from '../src/chain/catalogue';
const mocks = vi.hoisted(() => ({ createClient: vi.fn(), provider: vi.fn((endpoint: string) => endpoint) }));
vi.mock('polkadot-api', () => ({ createClient: mocks.createClient }));
vi.mock('polkadot-api/ws-provider', () => ({ getWsProvider: mocks.provider }));
vi.mock('@polkadot-api/descriptors', () => ({ dot: {} }));
import { refreshOwners, withChain } from '../src/chain/client';
const owner = AccountId(0).dec(new Uint8Array(32).fill(1));
const block = { hash: `0x${'a'.repeat(64)}`, number: 100 };
function client(genesisHash = ASSET_HUB_GENESIS) {
  const getValue = vi.fn().mockResolvedValue({ owner });
  return { getChainSpecData: vi.fn().mockResolvedValue({ genesisHash }), getFinalizedBlock: vi.fn().mockResolvedValue(block), getTypedApi: () => ({ query: { Nfts: { Item: { getValue } } } }), destroy: vi.fn(), getValue };
}
const catalogue: Catalogue = { chainGenesis: ASSET_HUB_GENESIS, collectionId: 674, blockHash: block.hash, blockNumber: 90, generatedAt: '2026-12-08T00:00:00Z', items: [1, 2].map(id => ({ id, hash: `0x${String(id).repeat(64)}`, owner, tier: 'Gold', rarity: 'Ultra Rare', metadataUri: 'ipfs://bafymetadata', image: '/tier-images/gold.png', animationUrl: '' })) };
beforeEach(() => { vi.clearAllMocks(); });
describe('finalized ownership reads', () => {
  it('pins all item reads to one finalized block and reports missing items', async () => {
    const rpc = client(); rpc.getValue.mockResolvedValueOnce(undefined); mocks.createClient.mockReturnValue(rpc);
    const result = await refreshOwners(catalogue);
    expect(result).toEqual({ blockHash: block.hash, blockNumber: 100, owners: { 1: null, 2: owner } });
    expect(rpc.getFinalizedBlock).toHaveBeenCalledTimes(1);
    for (const call of rpc.getValue.mock.calls) expect(call[2].at).toBe(block.hash);
    expect(rpc.destroy).toHaveBeenCalledOnce();
  });
  it('rejects a wrong chain before querying its items and tries the next endpoint', async () => {
    const wrong = client('wrong'); const valid = client(); mocks.createClient.mockReturnValueOnce(wrong).mockReturnValueOnce(valid);
    await refreshOwners(catalogue);
    expect(wrong.getValue).not.toHaveBeenCalled(); expect(wrong.destroy).toHaveBeenCalledOnce(); expect(valid.getValue).toHaveBeenCalledTimes(2);
  });
  it('times out and cleans up a stalled connection without returning cached owners', async () => {
    const stalled = client(); stalled.getChainSpecData.mockReturnValue(new Promise(() => {})); mocks.createClient.mockReturnValue(stalled);
    await expect(withChain(async () => 'not reached', ['wss://test'], 5)).rejects.toThrow(/Unable to verify/);
    expect(stalled.destroy).toHaveBeenCalledOnce();
  });
});
