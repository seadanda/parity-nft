# Parity anniversary NFT viewer

A static viewer for the NFT collection celebrating Parity's tenth anniversary on Polkadot Hub. The drop is closed. Visitors can browse the public collection and open the original generative artwork without signing in or connecting a wallet.

The [How I built this article](docs/how-it-works.md) explains how to launch a collection using the Nfts pallet, publish its artwork and metadata, verify the mint, and build a viewer. It includes the choices behind the minting application and its replacement with a static viewer.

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

The interface uses a black starfield, translucent panels and Polkadot pink with lavender and champagne accents drawn from Obelisk Ultra. Geist Sans follows the [Polkadot brand guide](https://polkadot.com/brand/) and is served locally with its font licence. The original NFT artwork is unchanged.

## Public data and chain reads

`public/catalogue.json` contains NFT records exported at a finalized block, identified by the chain genesis hash, collection ID, block hash and block number. The Vercel edition can use PAPI to refresh owners from the chain. The Paseo archive shows the saved records. The interface identifies the snapshot or live block that supplied the owner details.

Owner names come from public identities on Polkadot People. The viewer shows the account’s display name above its address when one is set, including names inherited from a parent identity. `public/identities.json` records a finalized snapshot; the Vercel edition also looks up visible owners directly on People. Unavailable reads retain the saved name. Run `npm run export:identities` after exporting the catalogue to update that snapshot.

To export the collection, provide its ID and chain genesis hash:

```sh
npx tsx scripts/export-catalogue.ts --collection COLLECTION_ID --genesis 0x68d56f15f85d3136970ec16946040bc1752654e906147f7e43e9d539d7c3de2f --out public/catalogue.json
```

Before publishing, check the exported chain and block references, item count and artwork hashes. The exporter rejects incomplete records because a missing hash prevents the viewer from reproducing the artwork.

Polkadot Hub records ownership and metadata pointers. Copies of the original metadata and artwork are stored on Paseo Bulletin under their existing IPFS CIDs. The site opens those files through Bulletin’s IPFS gateway; live ownership and identity lookups use chain RPCs. See [the preservation record](docs/bulletin-preservation.md) for the imported content and verification.

## Routes and artwork

The site provides `/gallery`, `/tiers`, `/how-it-works` and a closed-drop message at `/mint`. Existing links in the forms `/view/:hash`, `/hash-viewer/:hash`, `/view?hash=…` and `/index.html?hash=…` open the artwork. Hash routes such as `/#/gallery` also support static hosts without path rewrites.

The original standalone viewer is `public/viewer.html`. Preserve its bytes and the existing sketch, model, texture and rendering dependencies when changing the surrounding site. Preserve the recorded hashes, tier weights and hash-to-seed behaviour as well. A framework change must not produce a different NFT.

## Hosting

`vercel.json` configures `npm run build`, the `dist` output directory and static route fallback. The project’s Git integration deploys pushes to `main`. Former API and cron paths return HTTP 410.

Vercel is temporary. The planned permanent home is a Polkadot `.dot.li` site once that hosting is usable, with live ownership and identity reads through the host’s chain client. The site will remain view-only, and the Vercel deployment will be retired after the move.

For the archive hosted through paseo.li, follow [the package and deployment instructions](docs/paseo-deployment.md). It opens to the gallery with a compact rotating hero and overview; `/#/about` contains the making-of article and diagrams. It uses the saved catalogue and identity records without live chain lookups.

## Source layout

- `src/main.ts` and `src/style.css`: the static interface.
- `src/chain/`: catalogue validation and public chain reads.
- `src/content/how-it-works.ts`: the article rendered by the site; keep its text aligned with `docs/how-it-works.md`.
- `scripts/export-catalogue.ts`: export public collection data.
- `public/`: catalogue, original artwork and static assets.

The earlier Next.js minting service used Turso/SQLite, Nodemailer with ProtonMail SMTP, Pinata and PAPI. Its implementation remains in Git history.

## License

MIT
