"""Contact sheets for the visual review (#1263, #1264): one PNG per adventure.

Top band: the ten finished figures, large. Middle band: the same at 72 px, the size
of a small phone card. Bottom band: the ten reveal steps of each figure, cumulative.
    python scripts/contact_sheets.py            every chapter
    python scripts/contact_sheets.py 3 9        chapter 3, adventure 9
    python scripts/contact_sheets.py overview   one PNG per chapter, 100 figures side by side
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from compile_figures import ROOT, read_compiled

BG = (11, 17, 36)
OUT = ROOT / "validation" / "planches"


def font(size):
    for name in ("segoeui.ttf", "DejaVuSans.ttf", "NotoSans-Regular.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def rgb(text):
    return tuple(int(text[i : i + 2], 16) for i in (1, 3, 5))


def draw_figure(d, c, x, y, size, step=10, stars=True):
    g = c["figure"]
    ink, accent = rgb(g["colors"]["ink"]), rgb(g["colors"]["accent"])
    pts = {p["id"]: (x + p["x"] * size, y + p["y"] * size) for p in g["stars"]}
    width = max(1, round(size / 150))
    for e in g["segments"]:
        if e["reveal"] <= step:
            d.line((pts[e["from"]], pts[e["to"]]), fill=ink, width=width)
    if not stars:
        return
    for p in g["stars"]:
        if p["reveal"] > step:
            continue
        px, py = pts[p["id"]]
        r = max(1.0, p["size"] * size / 150)
        main = p["id"] == g["principal"]
        d.ellipse((px - r, py - r, px + r, py + r), fill=accent if main else (250, 241, 226))


def sheet(adventure):
    items = adventure["constellations"]
    big, small, tiny, pad = 300, 72, 96, 14
    W = pad + 5 * (big + pad)
    H = 46 + 2 * (big + 34) + 30 + small + 30 + len(items) * (tiny + 6) + pad
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((pad, 12), f'{adventure["id"]} · {adventure["title"]}', font=font(22), fill=(250, 241, 226))
    for i, c in enumerate(items):
        x = pad + (i % 5) * (big + pad)
        y = 46 + (i // 5) * (big + 34)
        d.rectangle((x, y, x + big, y + big), outline=(40, 52, 84))
        draw_figure(d, c, x, y, big)
        d.text((x + 4, y + big + 4), f'{c["id"][-3:]} {c["name"]} · {c["figure"]["starCount"]}★', font=font(15), fill=(200, 205, 225))
    y = 46 + 2 * (big + 34) + 8
    d.text((pad, y), "72 px", font=font(13), fill=(150, 160, 190))
    for i, c in enumerate(items):
        draw_figure(d, c, pad + 50 + i * (small + 20), y, small)
    y += small + 30
    for row, c in enumerate(items):
        yy = y + row * (tiny + 6)
        d.text((pad, yy + 38), c["id"][-3:], font=font(13), fill=(150, 160, 190))
        for step in range(1, 11):
            draw_figure(d, c, pad + 40 + (step - 1) * (tiny + 8), yy, tiny, step)
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f'{adventure["id"]}.png'
    im.quantize(64).save(target, optimize=True)
    return target


def overview(ch):
    """Every figure of a chapter on one sheet: a row per adventure, to spot look-alikes."""
    cell, pad, left = 150, 8, 54
    W = left + 10 * (cell + pad) + pad
    H = 40 + len(ch["adventures"]) * (cell + 22) + pad
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((pad, 10), f'C{ch["number"]:02} · {ch["title"]} · vue générale', font=font(20), fill=(250, 241, 226))
    for row, adventure in enumerate(ch["adventures"]):
        y = 40 + row * (cell + 22)
        d.text((pad, y + 60), f'A{adventure["order"]:02}', font=font(15), fill=(150, 160, 190))
        for i, c in enumerate(adventure["constellations"]):
            x = left + i * (cell + pad)
            d.rectangle((x, y, x + cell, y + cell), outline=(40, 52, 84))
            draw_figure(d, c, x + 6, y + 6, cell - 12)
            d.text((x + 3, y + cell + 2), c["name"][:24], font=font(11), fill=(170, 178, 205))
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f'C{ch["number"]:02}-vue-ensemble.png'
    im.quantize(64).save(target, optimize=True)
    return target


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "overview":
        for ch in read_compiled():
            print(overview(ch))
        sys.exit(0)
    chapter = int(sys.argv[1]) if len(sys.argv) > 1 else None
    number = int(sys.argv[2]) if len(sys.argv) > 2 else None
    for ch in read_compiled():
        if chapter and ch["number"] != chapter:
            continue
        for adventure in ch["adventures"]:
            if number and adventure["order"] != number:
                continue
            print(sheet(adventure))
