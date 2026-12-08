# Gallery thumbnails

These 512px and 1024px WebP derivatives are generated from the original PNGs in `public/tier-images`. Only the gallery uses them; the tier pages, full-size previews and published artwork keep their original assets.

Run `npm run generate:thumbnails` with `cwebp` installed (generated with version 1.6.0). The script uses quality 84, method 6 and strips metadata. Set `CWEBP` to an encoder path if it is not on `PATH`.

Commit the generated files with any thumbnail changes. Normal builds use the committed files and do not run the encoder.
