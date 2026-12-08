import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "public/tier-images");
const destination = path.join(root, "public/tier-thumbnails");
const encoder = process.env.CWEBP || "cwebp";
const sizes = [512, 1024];
const originals = readdirSync(source)
  .filter((name) => name.endsWith(".png"))
  .sort();
if (originals.length !== 12)
  throw new Error("Expected the twelve original tier previews");
mkdirSync(destination, { recursive: true });
console.log(
  `cwebp ${execFileSync(encoder, ["-version"], { encoding: "utf8" }).trim()}`,
);
let total = 0;
for (const filename of originals) {
  for (const size of sizes) {
    const output = path.join(
      destination,
      `${path.basename(filename, ".png")}-${size}.webp`,
    );
    execFileSync(encoder, [
      "-quiet",
      "-q",
      "84",
      "-m",
      "6",
      "-resize",
      String(size),
      String(size),
      "-metadata",
      "none",
      path.join(source, filename),
      "-o",
      output,
    ]);
    total += statSync(output).size;
  }
}
console.log(
  `Generated ${originals.length * sizes.length} gallery thumbnails (${total.toLocaleString()} bytes). Original PNGs were not changed.`,
);
