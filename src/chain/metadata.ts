import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';

/** Only raw IPFS blocks can be verified directly against the gateway response. */
export async function fetchPublicMetadata(uri: string): Promise<Record<string, unknown>> {
  if (!/^ipfs:\/\/[a-zA-Z0-9]+$/.test(uri)) throw new Error('Metadata must identify one IPFS block');
  const cid = CID.parse(uri.slice(7));
  if (cid.code !== 0x55 || cid.multihash.code !== 0x12) throw new Error('Metadata requires a raw SHA-256 IPFS CID');
  const gateways = ['https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/'];
  let response: Response | undefined;
  let failure: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      response = await fetch(`${gateways[attempt % gateways.length]}${cid.toString()}`, { redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (response.ok) break;
      const status = response.status;
      await response.body?.cancel();
      response = undefined;
      throw new Error(`IPFS metadata request failed (${status})`);
    } catch (error) {
      failure = error;
      if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  if (!response?.ok) throw new Error('Public IPFS gateways could not return the metadata', { cause: failure });
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty IPFS metadata response');
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      length += value.length;
      if (length > 65536) throw new Error('IPFS metadata exceeds 64 KiB');
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const digest = await sha256.digest(bytes);
  if (!digest.digest.every((byte, index) => byte === cid.multihash.digest[index])) throw new Error('IPFS metadata does not match its CID');
  const metadata: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new Error('Invalid NFT metadata');
  return metadata as Record<string, unknown>;
}
export function metadataTraits(metadata: Record<string, unknown>): Record<string, string> {
  if (!Array.isArray(metadata.attributes)) throw new Error('Missing public NFT traits');
  const traits: Record<string, string> = {};
  for (const value of metadata.attributes) {
    if (!value || typeof value !== 'object') continue;
    const { trait_type, value: content } = value as Record<string, unknown>;
    if (typeof trait_type !== 'string' || !['Hash', 'Tier', 'Rarity', 'ID'].includes(trait_type)) continue;
    if (typeof content !== 'string' || traits[trait_type.toLowerCase()] !== undefined) throw new Error('Invalid or duplicate public trait');
    traits[trait_type.toLowerCase()] = content;
  }
  return traits;
}
