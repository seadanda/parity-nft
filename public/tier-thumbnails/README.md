# Gallery thumbnails

These 512px and 1024px WebP derivatives are generated from the original PNGs in `public/tier-images`. Both galleries use them. The Paseo edition also uses them for its introductory artwork, tier pages and still previews. The Vercel tier pages and full-size previews use the original PNGs. The published NFT assets and links remain unchanged.

Run `npm run generate:thumbnails` with `cwebp` installed (generated with version 1.6.0). The script uses quality 84, method 6 and strips metadata. Set `CWEBP` to an encoder path if it is not on `PATH`.

Commit the generated files with any thumbnail changes. Normal builds use the committed files and do not run the encoder.
