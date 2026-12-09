# Original NFT files on Bulletin

The files referenced by collection 674 are mirrored on Paseo Bulletin. Each original IPFS block was stored with its existing bytes, codec and hash, so every content identifier remains unchanged. No NFT record, metadata document, image or renderer was rewritten.

The 38 NFTs reference 48 distinct roots: 38 metadata documents, nine PNG images and one shared renderer directory. Together they contain 175 blocks and 30,588,560 bytes of block data. The gallery’s WebP previews are separate derivatives; they do not replace the PNGs referenced by the NFTs.

The site’s artwork and metadata links use `https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/`. The shared renderer is at `bafybeiblebews2qtwocqwlsdgi2gpnqeczyksl327djlf2ytban2kyjmda/`. Each artwork link retains the NFT’s `?hash=` parameter. The directory contains `index.html`, `style.css`, `p5.min.js` and `sketch.js`.

## Importing the original blocks

The site archive and the original NFT files are separate uploads. Uploading an archive as a new file gives that archive its own CID; it does not make the blocks inside it available under their original CIDs. An import must store each original block individually, with the codec and hashing recorded in that block’s CID.

The upstream publishing tool’s `--store-blocks` mode does this without changing DotNS records. This import used the implementation at commit [`015834c3cc8951d3765a9e925850a3d7cf525aaf`](https://github.com/paritytech/polkadot-app-deploy/tree/015834c3cc8951d3765a9e925850a3d7cf525aaf), which identifies itself as version 0.26.0. The npm release available at the time was 0.24.0 and did not support this mode.

With that source version built, the equivalent import command is:

```sh
node /path/to/polkadot-app-deploy/bin/polkadot-app-deploy \
  --store-blocks bulletin-preservation/collection-674.car \
  --env paseo-next-v2
```

The import used the tool’s storage API directly with a testnet pool account. Small blocks were submitted six at a time, with at most 1.5 MiB in flight; recovery retained the tool’s one-block limit. Existing blocks were checked on-chain before being skipped. Every block’s digest was verified before upload. A separate check pinned all final storage reads to one finalized block rather than accepting a best-chain result.

The complete preservation CAR and inventory are kept locally in the ignored `bulletin-preservation/` directory. The CAR is 30,597,322 bytes with SHA-256 `3e9a7976bc45da351d6dad82fc6b0ecca253ab2aea8c500a6b18d7939b19d6a9`.

## Verification, 9 December 2026

All 175 blocks were present at finalized block hash `0xdab5dcd830e20b091d78d85301d74bca045f13a42ff667fcaf2116dd437a08aa`. Their storage transactions were included in Bulletin blocks 3104712–3104758.

Gateway checks fetched all 38 metadata documents, nine original PNGs and four renderer files, then compared their SHA-256 digests with the verified originals. The artwork URL with its hash query also returned the original HTML. Responses had the expected JSON, PNG, HTML, CSS or JavaScript content types. A browser check rendered Bronze with mint ID `65EBFE29` from the Bulletin gateway.

The original pins have not been removed. This mirror is on the `paseo-next-v2` testnet; NFT ownership and metadata pointers remain on Polkadot Hub.
