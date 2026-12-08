import { createClient } from 'polkadot-api';
import { getWsProvider } from 'polkadot-api/ws-provider';
import { dot } from '@polkadot-api/descriptors';
import { ASSET_HUB_GENESIS, parseCatalogue, type Catalogue } from './catalogue';

export const RPC_ENDPOINTS = ['wss://polkadot-asset-hub-rpc.polkadot.io', 'wss://sys.ibp.network/asset-hub-polkadot'];
export type ChainClient = ReturnType<typeof createClient>;
export type ChainApi = ReturnType<ChainClient['getTypedApi']>;
export interface OwnerSnapshot { blockHash: string; blockNumber: number; owners: Record<number, string | null> }

export async function withChain<T>(operation: (client: ChainClient, signal: AbortSignal) => Promise<T>, endpoints = RPC_ENDPOINTS, timeoutMs = 30000): Promise<T> {
  let lastError: unknown;
  for (const endpoint of endpoints) {
    const client = createClient(getWsProvider(endpoint));
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          const spec = await client.getChainSpecData();
          if (spec.genesisHash !== ASSET_HUB_GENESIS) throw new Error('RPC returned the wrong chain');
          return operation(client, controller.signal);
        })(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('Chain request timed out')); }, timeoutMs); }),
      ]);
    } catch (error) { lastError = error; }
    finally { clearTimeout(timer); controller.abort(); client.destroy(); }
  }
  throw new Error('Unable to verify ownership on the finalized chain. Try again later.', { cause: lastError });
}

export async function refreshOwners(input: Catalogue): Promise<OwnerSnapshot> {
  const catalogue = parseCatalogue(input);
  return withChain(async (client, signal) => {
    const api = client.getTypedApi(dot);
    const block = await client.getFinalizedBlock();
    const owners: Record<number, string | null> = {};
    // Bound concurrent requests while keeping every read on the same finalized block.
    for (let offset = 0; offset < catalogue.items.length; offset += 20) {
      await Promise.all(catalogue.items.slice(offset, offset + 20).map(async item => {
        const value = await api.query.Nfts.Item.getValue(catalogue.collectionId, item.id, { at: block.hash, signal });
        owners[item.id] = value?.owner ?? null;
      }));
    }
    return { blockHash: block.hash, blockNumber: block.number, owners };
  });
}
