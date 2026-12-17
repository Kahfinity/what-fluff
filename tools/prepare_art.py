"""Turn the painted master into the bytes main.ts ships.

The contest wants /output/entry.png at exactly 1024 x 1024 and at most 1 MiB
(1,048,576 bytes), and its scorer accepts PNG or JPEG bytes. The master is a
1254 x 1254 watercolour-texture PNG of about 3.2 MB, and even at 1024 px a
lossless PNG of that paper grain stays well over the cap. So this script:

1. scales the master to 1024 x 1024 with a Lanczos filter,
2. encodes baseline JPEG with full-resolution chroma (4:4:4, so the red sofa
   and the ink outlines keep crisp edges) and optimised Huffman tables,
3. searches for the highest quality whose file fits under BUDGET, a round
   1,000,000 bytes that leaves room below the hard cap,
4. writes art/what-fluff.jpg and prints its size, quality and PSNR.

Run from the repository root:  python tools/prepare_art.py
Needs Pillow. main.ts itself needs nothing but Node.
"""

import io
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / "art" / "master.png"
OUT = ROOT / "art" / "what-fluff.jpg"
SIDE = 1024
BUDGET = 1_000_000


def encode(img: Image.Image, quality: int) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, subsampling=0, optimize=True, progressive=False)
    return buf.getvalue()


def psnr(a: Image.Image, b: Image.Image) -> float:
    diff = ImageChops.difference(a, b)
    mse = sum(v * v for v in ImageStat.Stat(diff).rms) / 3
    return float("inf") if mse == 0 else 20 * math.log10(255 / math.sqrt(mse))


def main() -> int:
    master = Image.open(MASTER).convert("RGB")
    img = master.resize((SIDE, SIDE), Image.LANCZOS) if master.size != (SIDE, SIDE) else master

    lo, hi, best = 50, 100, None
    while lo <= hi:
        q = (lo + hi) // 2
        data = encode(img, q)
        if len(data) <= BUDGET:
            best = (q, data)
            lo = q + 1
        else:
            hi = q - 1
    if best is None:
        print("no quality from 50 up fits the budget", file=sys.stderr)
        return 1

    q, data = best
    OUT.write_bytes(data)
    back = Image.open(io.BytesIO(data)).convert("RGB")
    print(f"{OUT.name}: {len(data):,} bytes, quality {q}, {back.size[0]}x{back.size[1]}, "
          f"PSNR {psnr(img, back):.1f} dB against the 1024 px master")
    return 0


if __name__ == "__main__":
    sys.exit(main())
