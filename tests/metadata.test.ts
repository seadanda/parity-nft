import { afterEach, describe, expect, it, vi } from 'vitest';
import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';
import { fetchPublicMetadata, metadataTraits } from '../src/chain/metadata';
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('public IPFS metadata', () => {
  it('verifies the content digest before returning metadata', async () => {
    const text = JSON.stringify({ attributes: [{ trait_type: 'Hash', value: 'public-hash' }], email: 'ignored' });
    const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode(text)));
    const fetch = vi.fn().mockResolvedValue(new Response(text)); vi.stubGlobal('fetch', fetch);
    expect(metadataTraits(await fetchPublicMetadata(`ipfs://${cid}`))).toEqual({ hash: 'public-hash' });
    expect(fetch.mock.calls[0][0]).toBe(`https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/${cid}`);
    fetch.mockResolvedValue(new Response('{}'));
    await expect(fetchPublicMetadata(`ipfs://${cid}`)).rejects.toThrow(/does not match/);
  });
  it('retries a rate-limited gateway and verifies the fallback response', async () => {
    vi.useFakeTimers();
    const text = '{}';
    const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode(text)));
    const fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 429 })).mockResolvedValueOnce(new Response(text));
    vi.stubGlobal('fetch', fetch);
    const result = fetchPublicMetadata(`ipfs://${cid}`);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual({});
    expect(fetch.mock.calls[1][0]).toBe(`https://gateway.pinata.cloud/ipfs/${cid}`);
  });
  it('rejects arbitrary URLs before issuing a request', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    await expect(fetchPublicMetadata('http://localhost/secrets')).rejects.toThrow(/IPFS block/);
    await expect(fetchPublicMetadata('ipfs://example/path')).rejects.toThrow(/IPFS block/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects duplicated public trait keys', () => {
    expect(() => metadataTraits({ attributes: [{ trait_type: 'Hash', value: 'a' }, { trait_type: 'Hash', value: 'b' }] })).toThrow(/duplicate/);
  });
});
