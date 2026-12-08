import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

// Published viewer: ipfs://bafybeiblebews2qtwocqwlsdgi2gpnqeczyksl327djlf2ytban2kyjmda
// SHA-256 values were verified against the files exported from that IPFS directory.
// The published index.html is served locally as viewer.html. Keep every file byte-identical.
const publishedFiles = [
  [
    "viewer.html",
    "d8d955f4f441ac89347064f4b4b3315e63f8e9550dd78dcdc32864f16837b391",
  ],
  [
    "style.css",
    "352d3bf5169033fa540b67b467e9ee00b84aae1314208fcd0a43d116c87e3cad",
  ],
  [
    "p5.min.js",
    "f6a8b6151265d13992d9ddb1ede097acc1ec6f692f22e19238524135f4d6952c",
  ],
  [
    "sketch.js",
    "b556509fd195695317984d41f3cff29c3baf41e9e473d48cd93134bb1283012a",
  ],
] as const;

describe("published IPFS renderer preservation", () => {
  it.each(publishedFiles)(
    "preserves the published bytes of %s",
    async (filename, expectedHash) => {
      const bytes = await readFile(
        new URL(`../public/${filename}`, import.meta.url),
      );
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(
        expectedHash,
      );
    },
  );
});
