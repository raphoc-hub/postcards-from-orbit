"""Builds the deck as an editable PowerPoint file for Canva, from what export-canva.mjs measured.

Each sheet becomes one slide 1920 x 1080 px: the sheet without its text as the slide's background
picture (Canva keeps it as the page background, not as an element), and every block of text as its own
live text box where it stood on the sheet, in the same font, size, weight, colour, letter spacing and
line height. Lines break where the browser broke them, so Canva never re-wraps a line differently.
Canva flattens a change of font family or size inside one paragraph, so such a change starts a new box;
bold, italic and colour stay runs of the same box. A line that starts somewhere else than the line above it
gets a box of its own, and a box that mixes opacities gets solid colours instead (Canva keeps one opacity per
box). The speaker's notes go into each slide's notes.

    python3 presentation/deck/make-pptx.py [dir]     default: presentation/deck/export/canva
"""
import json
import os
import statistics
import sys
from collections import Counter

from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.enum.text import MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Pt

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "export", "canva"))
OUT = os.path.join(DIR, "Postcards from Orbit - Group 2.pptx")
PX = 9525  # EMU per CSS pixel
SLACK = 1.10  # Canva wraps a line that nearly fills its box: every box is 10% wider than its longest line, plus 16 px

# The deck's fonts by weight, under the names Canva's PowerPoint import turns into those weights (tried
# one by one on test imports, 4 Dec 2026). "Barlow Condensed Semi-Bold" becomes Barlow Condensed SemiBold
# only when plain "Barlow Condensed" is also in the file (alone it falls to Barlow, the wide family);
# "Barlow Condensed SemiBold" and "BarlowCondensed-SemiBold" become Regular or wide Barlow. Canva's IBM Plex
# has no SemiBold (Thin, Regular, Medium, Bold), so 600 is set bold. A heavier run inside a box is set bold.
FACES = {
    ("Barlow Condensed", 600): ("Barlow Condensed Semi-Bold", False),
    ("Barlow Condensed", 700): ("Barlow Condensed", True),
    ("IBM Plex Mono", 400): ("IBM Plex Mono", False),
    ("IBM Plex Mono", 500): ("IBM Plex Mono Medium", False),
    ("IBM Plex Mono", 600): ("IBM Plex Mono", True),
    ("IBM Plex Sans", 400): ("IBM Plex Sans", False),
    ("IBM Plex Sans", 500): ("IBM Plex Sans Medium", False),
    ("IBM Plex Sans", 600): ("IBM Plex Sans", True),
    ("IBM Plex Sans", 700): ("IBM Plex Sans", True),
}


# Canva sets a box's first line lower or higher than the browser does: lower for big type in tight
# leading, higher for small type in loose leading. Measured on the 439 boxes of the deck's first import
# (Canva's export against the sheets, each box matched within 6 x 45 px): the shift in px is
# a * size + b * line height + c for each family, every box within 2.2 px of it. Boxes are moved up by it.
CANVA_SHIFT = {
    "Barlow Condensed": (0.575, -0.476, -0.72),
    "IBM Plex Sans": (0.735, -0.589, -1.79),
    "IBM Plex Mono": (0.667, -0.577, -0.55),
}


def canva_shift(fam, size, lh):
    a, b, c = CANVA_SHIFT.get(fam, (0, 0, 0))
    return a * size + b * lh + c


# Notes that name a key of the page deck, said as it works in Canva's Present mode (checked there: the film,
# the background of its slide, starts by itself when the slide opens, with its sound, so the fallback key goes).
CANVA_NOTES = {" If it has not started after three seconds, press K.": ""}


def canva_notes(text):
    for old, new in CANVA_NOTES.items():
        text = text.replace(old, new)
    return text


def flatten_alpha(b, bg):
    """Canva keeps one opacity per text box, not one per run: a box mixing opacities (a bold word at full strength
    in 72% text, a grey comment under a line of code) came out all at one of them. In such a box each colour is
    blended with the background behind the box (the median under its letters, read from the sheet without its
    text) into a solid colour, which Canva keeps run by run. A box with one opacity keeps it."""
    chars = [c for l in b["lines"] for c in l["chars"]]
    if len({round(c["color"][3], 3) for c in chars if c["ch"].strip()}) < 2:
        return
    k = bg.width / 1920
    spots = [(min(max(int((c["x"] + c["w"] * fx) * k), 0), bg.width - 1), min(max(int((c["y"] + c["h"] * fy) * k), 0), bg.height - 1))
             for c in chars for fx in (0.15, 0.85) for fy in (0.15, 0.85)]
    px = [bg.getpixel(s) for s in spots]
    under = [statistics.median(p[i] for p in px) for i in range(3)]
    for c in chars:
        a = c["color"][3]
        c["color"] = [round(a * c["color"][i] + (1 - a) * under[i]) for i in range(3)] + [1]


def face(fam, weight):
    weights = [w for (f, w) in FACES if f == fam]
    if not weights:
        raise SystemExit(f"no Canva face for {fam} {weight}: add it to FACES")
    return FACES[(fam, min(weights, key=lambda w: abs(w - weight)))]


def boxes_of(chars):
    """Chars in page order -> boxes: a new box when the block, the family or the size changes."""
    boxes = []
    for c in chars:
        b = boxes[-1] if boxes else None
        if not b or b["blk"] != c["blk"] or b["fam"] != c["fam"] or abs(b["size"] - c["size"]) > 0.01:
            b = {"blk": c["blk"], "fam": c["fam"], "size": c["size"], "lh": c["lh"], "align": c["align"], "lines": []}
            boxes.append(b)
        line = b["lines"][-1] if b["lines"] else None
        if not line or abs(c["y"] - line["y"]) > 0.5 * c["size"]:
            line = {"y": c["y"], "chars": []}
            b["lines"].append(line)
        line["chars"].append(c)
    for b in boxes:  # trim spaces at the ends of lines, drop empty lines
        for line in b["lines"]:
            while line["chars"] and line["chars"][0]["ch"] == " ":
                line["chars"].pop(0)
            while line["chars"] and line["chars"][-1]["ch"] == " ":
                line["chars"].pop()
        b["lines"] = [l for l in b["lines"] if l["chars"]]
    return [part for b in boxes if b["lines"] for part in split_starts(b)]


def split_starts(b):
    """A box starts every line at its own left edge, so lines that start elsewhere get a box of their own: the
    rest of a sentence after a word in another face (it starts mid-line), a label's text running back under the
    label, an indented line of code. One box for all of them sat them at the leftmost line and over each other."""
    if b["align"] not in ("start", "left"):
        return [b]
    parts = []
    for line in b["lines"]:
        left = min(c["x"] for c in line["chars"])
        if parts and abs(left - parts[-1]["left"]) <= 2:
            parts[-1]["lines"].append(line)
        else:
            parts.append({**b, "left": left, "lines": [line]})
    return parts


def runs_of(chars, base_weight):
    """Consecutive chars with the same look -> (text, weight, italic, colour, spacing)."""
    runs = []
    for c in chars:
        key = (c["weight"] > base_weight + 50, c["italic"], tuple(c["color"]), round(c["ls"], 2))
        if runs and runs[-1][0] == key:
            runs[-1][1].append(c["ch"])
        else:
            runs.append((key, [c["ch"]]))
    return [(k, "".join(t)) for k, t in runs]


def set_run(r, text, typeface, bold, italic, size, color, ls):
    r.text = text
    rpr = r._r.get_or_add_rPr()
    rpr.set("sz", str(round(size * 0.75 * 100)))
    rpr.set("b", "1" if bold else "0")
    rpr.set("i", "1" if italic else "0")
    rpr.set("spc", str(round(ls * 0.75 * 100)))
    for child in list(rpr):
        rpr.remove(child)
    fill = etree.SubElement(rpr, qn("a:solidFill"))
    clr = etree.SubElement(fill, qn("a:srgbClr"), val="%02X%02X%02X" % tuple(int(v) for v in color[:3]))
    if color[3] < 0.999:
        etree.SubElement(clr, qn("a:alpha"), val=str(round(color[3] * 100000)))
    # the same face for every script, or Office (and Canva after it) sets symbols such as × in Calibri
    for tag in ("a:latin", "a:ea", "a:cs", "a:sym"):
        etree.SubElement(rpr, qn(tag), typeface=typeface)


def background(slide, path):
    _, rid = slide.part.get_or_add_image_part(path)
    csld = slide._element.find(qn("p:cSld"))
    bg = etree.SubElement(csld, qn("p:bg"))
    csld.remove(bg)
    csld.insert(0, bg)
    bgpr = etree.SubElement(bg, qn("p:bgPr"))
    fill = etree.SubElement(bgpr, qn("a:blipFill"), dpi="0", rotWithShape="1")
    etree.SubElement(fill, qn("a:blip"), {qn("r:embed"): rid})
    etree.SubElement(fill, qn("a:srcRect"))
    etree.SubElement(etree.SubElement(fill, qn("a:stretch")), qn("a:fillRect"))
    etree.SubElement(bgpr, qn("a:effectLst"))


def main():
    sheets = json.load(open(os.path.join(DIR, "sheets.json")))
    prs = Presentation()
    prs.slide_width, prs.slide_height = Emu(1920 * PX), Emu(1080 * PX)
    blank = prs.slide_layouts[6]
    total = 0
    for sh in sheets:
        slide = prs.slides.add_slide(blank)
        background(slide, os.path.join(DIR, sh["bg"]))
        bg = Image.open(os.path.join(DIR, sh["bg"])).convert("RGB")
        for b in boxes_of(sh["chars"]):
            flatten_alpha(b, bg)
            weights = Counter(c["weight"] for l in b["lines"] for c in l["chars"])
            base = weights.most_common(1)[0][0]
            typeface, base_bold = face(b["fam"], base)
            lefts = [min(c["x"] for c in l["chars"]) for l in b["lines"]]
            rights = [max(c["x"] + c["w"] for c in l["chars"]) for l in b["lines"]]
            x0, x1 = min(lefts), max(rights)
            first = b["lines"][0]["chars"]
            content = max(c["h"] for c in first)
            top = min(c["y"] for c in first) - (b["lh"] - content) / 2 - canva_shift(b["fam"], b["size"], b["lh"])
            width = (x1 - x0) * SLACK + 16
            align = {"center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT, "end": PP_ALIGN.RIGHT}.get(b["align"], PP_ALIGN.LEFT)
            left = x0 if align == PP_ALIGN.LEFT else (x0 + x1) / 2 - width / 2 if align == PP_ALIGN.CENTER else x1 - width
            height = b["lh"] * len(b["lines"])
            tb = slide.shapes.add_textbox(Emu(round(left * PX)), Emu(round(top * PX)), Emu(round(width * PX)), Emu(round(height * PX)))
            tf = tb.text_frame
            tf.word_wrap = True
            tf.auto_size = MSO_AUTO_SIZE.NONE
            tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
            p = tf.paragraphs[0]
            p.alignment = align
            p.line_spacing = Pt(b["lh"] * 0.75)
            for li, line in enumerate(b["lines"]):
                if li:
                    p.add_line_break()
                for (heavier, italic, color, ls), text in runs_of(line["chars"], base):
                    set_run(p.add_run(), text, typeface, base_bold or heavier, italic, b["size"], color, ls)
            total += 1
        notes = sh["notes"]
        slide.notes_slide.notes_text_frame.text = canva_notes((f"{notes['who']}\n\n" if notes["who"] else "") + notes["text"])
    prs.save(OUT)
    print(f"{len(sheets)} slides, {total} text boxes, notes on every slide: {OUT} ({os.path.getsize(OUT) / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
