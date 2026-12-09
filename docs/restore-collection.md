# Restore the Parity anniversary collection

The recovery bundle contains the original NFT data as IPFS blocks, complete CARs for the viewer's IPFS directory, Bulletin storage wrapper and icon, and the viewer's static files. Importing the CARs preserves their CIDs. Re-adding extracted files can produce different CIDs because the chunking and directory layout may differ.

A backup preserves the bytes. It does not keep a gateway serving them or renew their Bulletin records. The current Bulletin deployment is on the `paseo-next-v2` testnet. Keep independently operated copies and check that renewal remains active before retiring an existing pinning service.

## Build and verify the backup

From this repository, run:

```sh
node scripts/build-preservation-backup.mjs
```

The default destination is `/tmp/parity-nft-recovery`; pass a directory as the first argument to choose another location. The script takes an explicit list of public files, verifies the original CAR's recorded SHA-256 digest and the viewer inventory, and produces a deterministic `parity-nft-recovery.tar.gz` and its checksum. It does not upload anything. Copy both files to durable storage; `/tmp` is temporary.

The input directory `bulletin-preservation/` is deliberately excluded from Git. Obtain it from a previous recovery bundle or the verified import artifacts. Its viewer CAR verification must establish that every block digest is correct and every DAG link is present. The build checks that this proof matches the CAR bytes; it does not rerun the DAG traversal.

After downloading a backup, verify and unpack it:

```sh
shasum -a 256 -c parity-nft-recovery.tar.gz.sha256
mkdir restored-collection
tar -xzf parity-nft-recovery.tar.gz -C restored-collection
cd restored-collection
shasum -a 256 -c SHA256SUMS
```

`bundle.json` records each file's size and digest. The external checksum detects download corruption; retain a copy through a separate trusted channel if authenticity matters.

The 9 December 2026 restore test imported all four CARs into a fresh offline Kubo repository. All 100 checked NFT and viewer files matched their recorded sizes and SHA-256 digests. The bundle includes that test receipt.

## Restore the original NFT CIDs

`originals/collection-674.car` contains all 48 roots referenced by collection 674: 38 metadata documents, nine PNG images and the shared renderer directory. Its 175 blocks preserve their original bytes, codecs and hashes. The original CAR's SHA-256 is `3e9a7976bc45da351d6dad82fc6b0ecca253ab2aea8c500a6b18d7939b19d6a9`.

To restore them to a Kubo IPFS node with persistent storage:

```sh
ipfs dag import --pin-roots=true originals/collection-674.car
```

Keep that node available and retain the root pins. A gateway needs access to a node serving the blocks. Importing the CAR to a private or disconnected node alone will not make public IPFS gateways able to retrieve it. Use `originals/inventory.json` to check that every root can be fetched from the intended delivery route. Keep the renderer URL's `?hash=` parameter, which selects the individual NFT's artwork.

To restore the original blocks to Bulletin, use a publishing-tool version with `--store-blocks` support, an account authorized for the target environment, and the original CAR:

```sh
node /path/to/polkadot-app-deploy/bin/polkadot-app-deploy \
  --store-blocks originals/collection-674.car \
  --env paseo-next-v2
```

The import used upstream commit `015834c3cc8951d3765a9e925850a3d7cf525aaf`; see [the preservation record](bulletin-preservation.md). Uploading the CAR as an ordinary file is insufficient: the importer must store the individual blocks under their existing CIDs. Wait for finality, verify every block, then fetch the metadata, images and renderer through the intended gateway. No NFT metadata or ownership records need to change.

## Restore the viewer

`viewer/viewer.ipfs.car` contains the complete IPFS directory for the published viewer, including the publisher's deployment manifest. Import it to IPFS in the same way:

```sh
ipfs dag import --pin-roots=true viewer/viewer.ipfs.car
```

`viewer/uploaded.json` distinguishes the inner IPFS CID from the Bulletin storage CID. The CAR preserves the inner CID. `viewer/viewer-storage.car` separately preserves the Bulletin storage wrapper and every transport chunk under their existing CIDs. Import that CAR with the Bulletin block importer to restore the exact outer CID; import `viewer/icon.car` to restore the icon referenced by the root manifest. Use an importer that preserves each block's codec and multihash, including the icon's Blake2b hash. Read back every block after finality. Do not change either DotNS pointer merely to restore the original NFT files or restore the same viewer archive.

```sh
node /path/to/polkadot-app-deploy/bin/polkadot-app-deploy \
  --store-blocks viewer/viewer-storage.car \
  --env paseo-next-v2
node /path/to/polkadot-app-deploy/bin/polkadot-app-deploy \
  --store-blocks viewer/icon.car \
  --env paseo-next-v2
```

The corresponding `*-blocks.json` files record the exported CAR checksums and block CIDs. A `renewal-receipt.json` is included when available at build time; it records an observation, not a guarantee that authorization and renewals remain active.

The extracted `viewer/app/` is a standalone static site. It can be served by an ordinary static host; hash routes preserve individual viewer links. `viewer/published.json` and [the deployment record](paseo-deployment.md) record the names and CIDs. The example root manifest contains a placeholder icon CID and is not the published root manifest.

Before switching a gateway or cancelling a pinning service, test all original CIDs from the replacement route with the old service unavailable. Keep the GitHub recovery bundle available and test a restore periodically. Bulletin availability also requires renewal of every stored block or chunk, including manifests, under an active authorization with sufficient quota.

## Published recovery copy

The [9 December 2026 GitHub release](https://github.com/seadanda/parity-nft/releases/tag/recovery-2026-12-09) holds the recovery archive and its checksum. The uploaded archive was downloaded again and verified against SHA-256 `f8f4e134c879806bf23f00e37afd45ebd48c26b5c8cab5e1e66171bfd597a301`. Its size is 65,106,883 bytes. It predates renewal setup; later renewal receipts are separate release assets.

The current backup arrangement is the GitHub recovery release plus the retained and renewed Bulletin content. No additional backup service is configured. Public IPFS discovery and retrieval must be verified separately before retiring Pinata; see [the retrieval check](public-ipfs-retrieval.md).
