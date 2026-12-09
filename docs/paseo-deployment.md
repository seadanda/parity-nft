# Publish the archive on paseo.li

The Paseo archive contains the artwork, viewer and saved collection records. It displays owners and public names from finalized snapshots, so browsing does not require a live connection to Polkadot Hub or Polkadot People.

## Hosting plan

Vercel is temporary hosting for the web viewer. The Paseo site is a static archive with saved collection and owner records. When hosting on Polkadot through `.dot.li` is usable, the site will move there and the Vercel deployment will be retired.

The planned Polkadot viewer will read current ownership from Polkadot Hub and public identities from Polkadot People through the host’s chain client. It will remain view-only: live reads do not restore minting, claims or transaction signing. The saved catalogue and artwork remain available while chain data loads. This migration has not been implemented; the current Paseo archive does not read live chain state.

## Prepare and review

```sh
npm run build:paseo
```

The script writes `paseo-package/app/`, an inventory and SHA-256 checksums. It opens to the gallery with the collection title, a short overview and the original rotating hero in a compact header. The About tab contains the making-of article and diagrams; Tiers has its own navigation tab. The package includes collection and identity records, the original artwork renderer, fonts, logo and 24 WebP tier previews. The package also includes the hero’s model, environment map and rendering modules. Full-size PNG previews remain in the source tree. The script checks that the renderer’s bytes match `public/`. Repeating it against identical build files produces identical package files. Use the SHA-256 checksums to check the package’s files. The publishing tool calculates the Bulletin CIDs separately.

Serve `paseo-package/app/` with a static HTTP server. Check the gallery overview, `/#/about`, `/#/tiers` and a recorded item's `/#/view/HASH` route. Confirm that the article's diagrams and the catalogue's block reference are visible, ownership refresh is absent and the animation matches the existing viewer. Use hash routes on hosts without path rewrites. Copy link uses the canonical `https://tenyearsofparity.paseo.li/#/view/HASH` address, and exposes a selectable link when the sandbox blocks clipboard access. Run `node scripts/check-paseo-browser.mjs` to check the rotating hero, navigation, overview, About page, tiers, legacy routes, renderer and sharing without chain requests.

Paseo serves an app launcher for document navigations inside its sandbox, and nested frames cannot access the parent app's archive files. The archive fetches the original HTML, CSS and scripts in the parent, supplies the CSS and scripts through Blob URLs, then writes the HTML into a blank iframe with the original hash query parameter. Only the runtime HTML references change; the four stored renderer files remain byte-for-byte identical. The hero uses the same parent-fetch approach, with its module imports, model and environment map supplied through Blob URLs. The browser check blocks child requests for archive files and verifies hero rotation, renderer output and navigation. Filtering and pagination preserve the existing hero iframe.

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

Version 0.24.0 also omits the phone-signer flag from its manifest batch submissions. Pass `isPhoneSigner: true` to the connected client's `signAndSubmitWithRetry()` for the session signer so that a missing signature stops the operation instead of queuing overlapping requests. Confirm readiness immediately before each write. Its automatic funding helper requests the desired total balance as a transfer amount; if that exceeds the testnet sources' funds, calculate the actual shortfall and use bounded contributions through `attemptTestnetTopUp()`, preserving its source reserve. Verify the testnet environment and recipient before using that helper directly.

## Deployment, 9 December 2026

The archive contains 48 files totalling 19,370,054 bytes before the publisher adds its deployment manifest. All chunks and the storage root were verified at finalized chain state. Both names' owners and contenthashes, the root manifest and the executable record were read back after publication. The public gallery shows the original rotating hero, and the Tiers tab works in the mobile navigation. Browser checks cover rotation, filtering, pagination, the About article and the original artwork renderer. The previous archive’s live check also verified the animated Bronze piece with mint ID `65EBFE29` and its artwork links. The artwork and metadata links use the Bulletin gateway; the [original-file preservation record](bulletin-preservation.md) documents their separate import. Cached sessions may show a “New version available” notice; its Reload button loads the updated archive.

| Record | Value |
| --- | --- |
| Names | `tenyearsofparity.paseo`, `app.tenyearsofparity.paseo` |
| Owner of both names | `0x5834d7ea3409dd4123e3abae2a1d1df8bc28ac6a` |
| Bulletin storage CID | `bafybeidc24eclsq6pjlumzt2ixyzcnhi34c6m5tocllzthfttpd3raam74` |
| Inner IPFS root | `bafybeihj7cxaohsqnreus3eeehzydsuueefwggi2tb4jkegiwp76m7lcxe` |
| Icon CID | `bafk2bzaceb6g67gknbuyau6ipjafgm2g3qaz2erbbrfpjbkhpumrkg4e7zsse` |
| Bulletin block | `3104855` |
| Bulletin transaction | `0xa292a9b1e6cb0e5dbab10381f110460e9ed06c39f516c2da72c66854d52d93ff` |
| App contenthash transaction | `0x44d11f51d50f79853205062db08100ba60d80d29359274fde3cfafaab4a2899b` |
| Root contenthash transaction | `0xdadf2a5be540f3d26bbbe86185fc6e498b107695fa7ae77c62a00cdf0de58f34` |

Bulletin upload accounts need storage authorization; DotNS accounts need the permissions and funds required by the chosen environment. If an upload fails for lack of authorization, ask the environment operator to check the storage account’s quota. See the [environment setup guide](https://github.com/paritytech/polkadot-app-deploy/blob/main/DEPLOYMENT.md).

## Prepared update, 9 December 2026

The revised archive corrects the viewer instructions and explains the move from temporary Vercel hosting to a future live Polkadot viewer. Both builds and both browser checks pass. Its 48 files total 19,370,104 bytes before the publisher adds its manifest.

- Storage CID: `bafybeiaurhr22w7ltacmqjgycquyubf4tbtzm7monypwpmzy2ifz724iem`
- Inner IPFS root: `bafybeieibo5j2rfcelbiyncxrps3mvm4qc6qdiu4s22flrvxopqhi5ef6i`
- Finalized upload transaction: `0xf92c601fa8f86ce12d6f11743ed8f3ef80d2a7b5f9ed3ff610079c705b58c63d`

All 22 storage blocks were retrieved and checked against their CIDs. The renewal inventory retains the previous deployment and adds the five new blocks. The live name records still point to the earlier archive; updating both pointers requires the owner's wallet signatures.
