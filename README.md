# Parity anniversary NFT viewer

A static viewer for the NFT collection celebrating Parity's tenth anniversary on Polkadot Hub. The drop is closed. Visitors can browse the public collection and open the original generative artwork without signing in or connecting a wallet.

The [How I built this article](docs/how-it-works.md) explains how to launch a collection using the Nfts pallet, publish its artwork and metadata, verify the mint, and build a viewer. It also records the original application's stack and why the viewing site no longer needs its backend.

## Run locally

```sh
npm install
npm run dev
```

`npm install` generates the PAPI descriptors through the `postinstall` script. To check types and produce the static site:

```sh
npm run build
npm run preview
```

Vite writes the site to `dist/`. No database, email service, IPFS upload credential or signing key is required to serve it.

## Public data and chain reads

`public/catalogue.json` contains public NFT records exported at a finalized block. Its provenance includes the chain genesis hash, collection ID, block hash and block number. The browser uses PAPI to refresh owners at a finalized block, checks the chain genesis hash and reports unavailable reads separately from a successful result. A saved owner is a snapshot, not a claim of current ownership.

Owner names come from public identities on Polkadot People. The viewer shows a display name above its address when one is set, including parent/subidentities. `public/identities.json` records a finalized snapshot; the Vercel edition also looks up visible owners directly on People. Unavailable reads retain the saved name. Run `npm run export:identities` after exporting the catalogue to update that snapshot.

To export a verified collection, provide its ID and explicitly confirm the chain:

```sh
npx tsx scripts/export-catalogue.ts --collection COLLECTION_ID --genesis 0x68d56f15f85d3136970ec16946040bc1752654e906147f7e43e9d539d7c3de2f --out public/catalogue.json
```

Review the exported provenance, item count and artwork hashes before publishing. Do not substitute a new random hash for a missing item. The exporter rejects incomplete records rather than inventing artwork.

The chain records ownership and metadata pointers. The referenced JSON and artwork are off-chain content. Browser RPC endpoints and IPFS gateways remain external availability dependencies even though the site has no application backend.

## Routes and artwork

The site provides `/gallery`, `/tiers`, `/how-it-works` and a closed-drop message at `/mint`. Existing links in the forms `/view/:hash`, `/hash-viewer/:hash`, `/view?hash=…` and `/index.html?hash=…` open the artwork. Hash routes such as `/#/gallery` also support static hosts without path rewrites.

The original standalone viewer is `public/viewer.html`. Preserve its bytes and the existing sketch, model, texture and rendering dependencies when changing the surrounding site. Preserve the recorded hashes, tier weights and hash-to-seed behaviour as well. A framework change must not produce a different NFT.

## Hosting

`vercel.json` configures `npm run build`, the `dist` output directory and static route fallback. The project's Git integration deploys pushes to `main`; a local build alone does not establish that a deployment is live. Former API and cron paths return a closed response.

The build produces static files that can also be served by another host. Verify that host's base path, routes, response headers and browser access to the RPC endpoints before publishing a copy.

## Source layout

- `src/main.ts` and `src/style.css`: the static interface.
- `src/chain/`: catalogue validation and public chain reads.
- `src/content/how-it-works.ts`: the article rendered by the site; keep its text aligned with `docs/how-it-works.md`.
- `scripts/export-catalogue.ts`: export public collection data.
- `public/`: catalogue, original artwork and static assets.

The earlier Next.js minting service used Turso/SQLite, Nodemailer with ProtonMail SMTP, Pinata and PAPI. Its implementation remains in Git history for reference; it is not part of the current serving architecture.

## License

MIT
