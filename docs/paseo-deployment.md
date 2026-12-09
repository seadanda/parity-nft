# Publish the archive on paseo.li

The Paseo archive contains the artwork, viewer and saved collection records. It displays owners and public names from finalized snapshots, so browsing does not require a live connection to Polkadot Hub or Polkadot People.

## Prepare and review

```sh
npm run build:paseo
```

The script writes `paseo-package/app/`, an inventory and SHA-256 checksums. It opens directly to the gallery, with Gallery and Tiers navigation. It includes the interface, collection and identity records, original artwork renderer, fonts, logo and 24 WebP tier previews. Hero assets and full-size PNG tier previews remain in the source tree but are excluded from this package because the host downloads the entire archive before rendering it. It checks that the renderer’s bytes match `public/`. Repeating it against identical build files produces identical package files. Use the SHA-256 checksums to check the package’s files. The publishing tool calculates the Bulletin CIDs separately.

Serve `paseo-package/app/` with a static HTTP server. Check the root gallery, `/#/tiers` and a recorded item's `/#/view/HASH` route. Confirm that the catalogue's block reference is visible, ownership refresh is absent and the animation matches the existing viewer. Use hash routes on hosts without path rewrites. Copy link uses the canonical `https://tenyearsofparity.paseo.li/#/view/HASH` address, and exposes a selectable link when the sandbox blocks clipboard access. Run `node scripts/check-paseo-browser.mjs` to check the packaged gallery, tiers, legacy routes, renderer and sharing without chain requests.

Paseo serves an app launcher for document navigations inside its sandbox. A normal iframe URL therefore starts another launcher instead of the artwork. The archive fetches the original `viewer.html` as an asset, opens a blank iframe document, sets its URL and hash, then writes the fetched HTML. The renderer still reads its original query parameter and loads its original relative assets. None of the four renderer files are rewritten. The browser check reproduces the launcher response and verifies the renderer's completed image, hash and tier.

## Name, account and publishing tool

The official CLI is `@parity/polkadot-app-deploy`, requiring Node 22 or later. This deployment uses `tenyearsofparity.paseo` in the `paseo-next-v2` environment, served at `https://tenyearsofparity.paseo.li`. Use the account that will own the name. The CLI supports QR wallet login and `whoami`; its default testnet flow uses a worker then transfers the name to the signed-in account. See the [official CLI instructions](https://github.com/paritytech/polkadot-app-deploy/blob/main/README.md).

```sh
npm exec --yes --package=@parity/polkadot-app-deploy@0.24.0 -- polkadot-app-deploy --version
npm exec --yes --package=@parity/polkadot-app-deploy@0.24.0 -- polkadot-app-deploy --list-environments
npm exec --yes --package=@parity/polkadot-app-deploy@0.24.0 -- polkadot-app-deploy whoami
```

If a session is needed, run `npm exec --yes --package=@parity/polkadot-app-deploy@0.24.0 -- polkadot-app-deploy login` interactively. The generated config uses `tenyearsofparity.paseo`; confirm that the publishing account can register or update it before proceeding. Then, from the repository root:

```sh
npm exec --yes --package=@parity/polkadot-app-deploy@0.24.0 -- polkadot-app-deploy ./paseo-package/app tenyearsofparity.paseo --env paseo-next-v2 --js-merkle --config ./paseo-package/polkadot-app-deploy.config.ts
```

The publish command uploads the package and updates its name records. Version 0.24.0 has a first-publication limitation: after transferring the name to the signed-in account, manifest publishing still uses the temporary worker and fails its ownership check. Once the name has transferred, finish the records through the authenticated owner's session. Do not transfer it back to the worker or repeat registration. `--content-only` still writes the root contenthash; it is not an upload-only option.

For an archive correction, the SDK's `storeDirectoryV2()` uploads without changing name records. Select the `paseo-next-v2` Bulletin endpoints and testnet network, and pass the previous storage CID as `previousContenthash` to reuse unchanged chunks. Publish the returned `storageCid`, not its inner `ipfsCid`. Wait for finality and check chunk integrity before changing the records.

## Manifest records and verification

The generated config supplies the icon and app directory to the publisher. `root-manifest.example.json` shows the root record with a placeholder icon CID. The CLI builds the published root record from the config and the uploaded icon’s CID. `app-manifest.json` shows the executable record. The publisher obtains the actual CIDs. The [config reference](https://github.com/paritytech/polkadot-app-deploy/blob/main/docs/product-manifest.md) describes these inputs.

Verify the root `manifest` text record on `tenyearsofparity.paseo` before the app is launched. The `executable` text record and IPFS `contenthash` belong on `app.tenyearsofparity.paseo`. A missing root manifest makes the product undiscoverable. The app archive must contain `index.html` at its root. These are the [product manifest requirements](https://github.com/paritytech/host-rust-core/blob/main/docs/rfcs/product-manifest.md).

Record the deployed CIDs and name owner, then open `https://tenyearsofparity.paseo.li` to check name resolution, the gallery and an animated piece.

When completing records with the SDK, await `getAuthClient('paseo-next-v2')`, call its `getSessionSigner()`, and connect `DotNS` with the session's signer and SS58 address. Check that its product H160 address owns the name. Write the root manifest with `ensureResolverAndSetTextRecord()`, create the `app` subname only if it is unowned, and publish its contenthash and executable manifest atomically with `setContenthashAndTextRecord()`. Update the root contenthash too, for hosts that still resolve the archive from the root name. Read back both owners and all records. The session sends transaction requests to the paired host; keep it available during publishing.

## Bulletin archive, 9 December 2026

The corrected archive contains 38 files totalling 10,631,020 bytes before the publisher adds its deployment manifest. All chunks and the storage root were verified at finalized chain state.

| Record | Value |
| --- | --- |
| Bulletin storage CID | `bafybeigtxdayfhajolhysgx54ig3xlsjkir246zsyjs33bzicvvnqlbg3e` |
| Inner IPFS root | `bafybeih2z4wolcjgl7s6sbednq7a4rxvtt52ns6w5sftif3g6lko7cqwwu` |
| Icon CID | `bafk2bzaceb6g67gknbuyau6ipjafgm2g3qaz2erbbrfpjbkhpumrkg4e7zsse` |
| Bulletin block | `3104354` |
| Bulletin transaction | `0x6af425b16cb745d7bd9f5b18c1a91ee0d7e42d21bf917cbce1c1fc8c32645235` |

Bulletin upload accounts need storage authorization; DotNS accounts need the permissions and funds required by the chosen environment. If an upload fails for lack of authorization, ask the environment operator to check the storage account’s quota. See the [environment setup guide](https://github.com/paritytech/polkadot-app-deploy/blob/main/DEPLOYMENT.md).
