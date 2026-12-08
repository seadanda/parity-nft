# Publish the archive on paseo.li

The Paseo archive contains the artwork, viewer and saved collection records. It displays owners and public names from finalized snapshots, so browsing does not require a live connection to Polkadot Hub or Polkadot People.

## Prepare and review

```sh
npm run build:paseo
```

The script writes `paseo-package/app/`, an inventory and SHA-256 checksums. It includes the interface, collection and identity records, hero, artwork, dependencies and tier previews. It checks that the renderer’s bytes match `public/`. Repeating it against identical build files produces identical package files. Use the SHA-256 checksums to check the package’s files. The publishing tool calculates the Bulletin CIDs separately.

Serve `paseo-package/app/` with a static HTTP server. Check the gallery, `/#/how-it-works` and a recorded item's `/#/view/HASH` route. Confirm that the catalogue's block reference is visible, ownership refresh is absent and the animation matches the existing viewer. Use hash routes on hosts without path rewrites.

## Name, account and publishing tool

The official CLI is `@parity/polkadot-app-deploy`, requiring Node 22 or later. This deployment uses `tenyearsofparity.paseo` in the `paseo-next-v2` environment, served at `https://tenyearsofparity.paseo.li`. Use the account that will own the name. The CLI supports QR wallet login and `whoami`; its default testnet flow uses a worker then transfers the name to the signed-in account. See the [official CLI instructions](https://github.com/paritytech/polkadot-app-deploy/blob/main/README.md).

```sh
npm install -g @parity/polkadot-app-deploy@0.24.0
polkadot-app-deploy --version
polkadot-app-deploy --list-environments
polkadot-app-deploy whoami
```

If a session is needed, run `polkadot-app-deploy login` interactively. The generated config uses `tenyearsofparity.paseo`; confirm that the publishing account can register or update it before proceeding. Then, from the repository root:

```sh
polkadot-app-deploy ./paseo-package/app tenyearsofparity.paseo --env paseo-next-v2 --js-merkle --config ./paseo-package/polkadot-app-deploy.config.ts
```

The publish command uploads the package and updates its name records. Leave out `--content-only` so that it also publishes the product manifests.

## Manifest records and verification

The generated config supplies the icon and app directory to the publisher. `root-manifest.example.json` shows the root record with a placeholder icon CID. The CLI builds the published root record from the config and the uploaded icon’s CID. `app-manifest.json` shows the executable record. The publisher obtains the actual CIDs. The [config reference](https://github.com/paritytech/polkadot-app-deploy/blob/main/docs/product-manifest.md) describes these inputs.

Verify the root `manifest` text record on `tenyearsofparity.paseo` before the app is launched. The `executable` text record and IPFS `contenthash` belong on `app.tenyearsofparity.paseo`. A missing root manifest makes the product undiscoverable. The app archive must contain `index.html` at its root. These are the [product manifest requirements](https://github.com/paritytech/host-rust-core/blob/main/docs/rfcs/product-manifest.md).

Record the deployed CIDs and name owner, then open `https://tenyearsofparity.paseo.li` to check name resolution, the gallery and an animated piece.

Bulletin upload accounts need storage authorization; DotNS accounts need the permissions and funds required by the chosen environment. If an upload fails for lack of authorization, ask the environment operator to check the storage account’s quota. See the [environment setup guide](https://github.com/paritytech/polkadot-app-deploy/blob/main/DEPLOYMENT.md).
