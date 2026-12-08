# Publish the archive on paseo.li

This package preserves the original renderer and the verified public catalogue. It omits live ownership refresh, so viewing does not depend on a Polkadot RPC connection. Owners are labelled as a snapshot, with public names from a saved Polkadot People identity snapshot. The archive has no wallet, signing or host-login flow.

## Prepare and review

```sh
npm run build:paseo
```

The script writes `paseo-package/app/`, an inventory and SHA-256 checksums. It copies only the interface, catalogue, original renderer, its bundled dependencies and tier previews. It checks that the renderer's bytes match `public/`; it does not regenerate artwork. Repeating it against identical build files produces identical package files. SHA-256 checksums are review aids, not Bulletin CIDs.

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

This command uploads content and changes name records. Package preparation does neither. Do not use `--content-only`: this deployment includes product manifests.

## Manifest records and verification

The generated config supplies the icon and app directory to the publisher. `root-manifest.example.json` is a review example with a deliberately unresolved icon CID; do not publish that placeholder. `app-manifest.json` shows the executable record. The publisher obtains the actual CIDs. The [config reference](https://github.com/paritytech/polkadot-app-deploy/blob/main/docs/product-manifest.md) describes these inputs.

Verify the root `manifest` text record on `tenyearsofparity.paseo` before the app is launched. The `executable` text record and IPFS `contenthash` belong on `app.tenyearsofparity.paseo`. A missing root manifest makes the product undiscoverable. The app archive must contain `index.html` at its root. These are the [product manifest requirements](https://github.com/paritytech/host-rust-core/blob/main/docs/rfcs/product-manifest.md).

Record the deployed CIDs and name owner, then open `https://tenyearsofparity.paseo.li` and repeat the viewing checks. A successful local build does not verify host rendering or name resolution.

Bulletin upload accounts need storage authorization; DotNS accounts need the permissions and funds required by the chosen environment. Resolve an authorization failure through the environment operator rather than treating funding as an upload quota. See the [environment setup guide](https://github.com/paritytech/polkadot-app-deploy/blob/main/DEPLOYMENT.md).
