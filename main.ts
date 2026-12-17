// What Fluff? — entry for make.fun's "Deny Everything: The Golden Retriever Sofa Cushion Contest".
//
// Writes the cartoon to /output/entry.png (or $MAKEFUN_OUTPUT_DIR/entry.png for a local run).
// The picture ships as art/what-fluff.jpg, prepared once from art/master.png by
// tools/prepare_art.py. The contest's scorer accepts PNG or JPEG bytes in entry.png, as long as
// the image is whole, exactly 1024 x 1024 and at most 1 MiB, so before copying the bytes this
// program walks the JPEG's marker segments and refuses anything that would fail that gate.
// Node standard library only: no clock, no randomness, no network, same bytes on every run.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SIDE = 1024;
const CAP = 1_048_576;

const here = dirname(fileURLToPath(import.meta.url));
const art = readFileSync(join(here, "art", "what-fluff.jpg"));

function fail(why: string): never {
  console.error(`entry not written: ${why}`);
  process.exit(1);
}

// Walk the markers up to the frame header and return its size and component count.
function jpegFrame(buf: Buffer): { width: number; height: number; components: number } {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) fail("art is not a JPEG (no SOI marker)");
  let at = 2;
  while (at + 4 <= buf.length) {
    if (buf[at] !== 0xff) fail(`marker expected at byte ${at}`);
    const marker = buf[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    const length = buf.readUInt16BE(at + 2);
    // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        height: buf.readUInt16BE(at + 5),
        width: buf.readUInt16BE(at + 7),
        components: buf[at + 9],
      };
    }
    at += 2 + length;
  }
  fail("no frame header found");
}

const frame = jpegFrame(art);
if (frame.width !== SIDE || frame.height !== SIDE) fail(`art is ${frame.width}x${frame.height}, not ${SIDE}x${SIDE}`);
if (frame.components !== 3) fail(`art has ${frame.components} colour components, expected 3`);
if (art[art.length - 2] !== 0xff || art[art.length - 1] !== 0xd9) fail("art is cut short (no EOI marker)");
if (art.length > CAP) fail(`art is ${art.length} bytes, over the ${CAP}-byte cap`);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, art);

// Read the file back: the gate judges what is on disk, so make sure every byte landed.
const written = readFileSync(outPath);
if (!written.equals(art)) fail(`${outPath} does not read back as the bytes just written`);
const digest = createHash("sha256").update(written).digest("hex");
console.log(`wrote ${outPath}: ${frame.width}x${frame.height} JPEG, ${written.length} bytes, sha256 ${digest}`);
