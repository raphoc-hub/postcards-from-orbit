"""Compares Canva's PDF export of the deck with the sheets as the browser draws them, page by page.

    python3 presentation/deck/check-canva.py <canva-export.pdf> [dir] [outDir]

dir holds sheet-NN.png from export-canva.mjs (default presentation/deck/export/canva). Writes, into
outDir (default dir/check): each Canva page as canva-NN.png, a picture of each page side by side with
its sheet and their difference (pair-NN.png), and prints the mean difference per page (0 to 255).
A mean of 2 to 8 is only font smoothing; still look at every pair, a hidden word barely moves the mean.
"""
import os
import sys

import fitz
from PIL import Image, ImageChops, ImageDraw, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__))
PDF = sys.argv[1]
DIR = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "export", "canva"))
OUT = os.path.abspath(sys.argv[3] if len(sys.argv) > 3 else os.path.join(DIR, "check"))
os.makedirs(OUT, exist_ok=True)

doc = fitz.open(PDF)
worst = []
for i, page in enumerate(doc, 1):
    pix = page.get_pixmap(matrix=fitz.Matrix(1920 / page.rect.width, 1920 / page.rect.width))
    canva = os.path.join(OUT, f"canva-{i:02d}.png")
    pix.save(canva)
    a = Image.open(canva).convert("RGB")
    src = os.path.join(DIR, f"sheet-{i:02d}.png")
    b = Image.open(src).convert("RGB").resize(a.size)
    diff = ImageChops.difference(a, b)
    mean = sum(ImageStat.Stat(diff).mean) / 3
    worst.append((round(mean, 1), i))
    pair = Image.new("RGB", (1920, 1080 * 3 // 2 + 8), "black")
    pair.paste(b.resize((960, 540)), (0, 0))
    pair.paste(a.resize((960, 540)), (960, 0))
    pair.paste(diff.point(lambda v: min(255, v * 3)).resize((960, 540)), (480, 548))
    d = ImageDraw.Draw(pair)
    for x, y, t in ((4, 4, "sheet"), (964, 4, "canva"), (484, 552, f"difference x3, mean {mean:.1f}")):
        d.rectangle([x, y, x + 8 * len(t), y + 14], fill="black")
        d.text((x + 2, y + 1), t, fill="white")
    pair.save(os.path.join(OUT, f"pair-{i:02d}.png"))
    print(f"page {i:2d}: mean difference {mean:5.1f}")
fonts = sorted({f[3].split("+")[-1] for p in doc for f in p.get_fonts()})
print("fonts in Canva's export:", ", ".join(fonts))
print("largest differences:", ", ".join(f"page {i} ({m})" for m, i in sorted(worst, reverse=True)[:5]))
