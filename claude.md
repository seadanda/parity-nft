## Architecture

This is a static, view-only Vite and TypeScript site. Minting is closed. The site uses a public catalogue and browser-side PAPI reads; it has no database, authentication service, email service or transaction signer. Do not restore the retired minting backend when changing the viewer.

Use `npm run build` to check TypeScript and generate `dist/`. Read `README.md` for local commands, public catalogue export and hosting behaviour.

## Artwork compatibility

Preserve the existing standalone viewer in `public/viewer.html` and its rendering assets byte for byte unless an artwork change is explicitly requested. Do not regenerate existing NFT hashes, change the hash-to-seed algorithm, alter tier weights or introduce random fallback values. Missing chain data must appear as missing data.

## Chain reads

Use PAPI (`polkadot-api`) with the generated descriptors. Verify the target chain and collection. Distinguish saved catalogue provenance from current ownership verified at a finalized block, and distinguish failed reads from empty results. Do not include signing keys, private allowlists or email records in static assets.

## Article

Keep `src/content/how-it-works.ts` and `docs/how-it-works.md` aligned. Distinguish the historical minting application from the current viewer. Ownership and metadata pointers are on-chain; IPFS metadata and artwork are off-chain. Do not describe IPFS pinning as a permanent availability guarantee or transfer locks as proof of unconditional immutability.
