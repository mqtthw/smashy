"""The Ultimate trainers' card pictures draw their fighters painted (round 1390): a frame cut from the painted sheets
paint.mjs made (public/outlines/ultimate/<set>/<who>.sprites-N.webp, placed by the file's `sprites`), scaled to the card
and laid on it, its feet at (x0, y0), optionally mirrored, faded, or ringed in a color that says something (the shield's
blue, a hint's gold), as the trainers ring a painted fighter. Used by the build-*-card.py scripts (any Python with Pillow).
"""
import json

from PIL import Image, ImageFilter

PLAIN = (232, 236, 255)
_files, _sheets = {}, {}


def paint(img, set_, who, state, frame, x0, y0, k, flip=False, alpha=255, rim=None):
    """Lays the painted frame on `img` (RGBA) at `k` pixels a game unit."""
    path = f"public/outlines/ultimate/{set_}/{who}.json"
    o = _files.setdefault(path, None) or _files.__setitem__(path, json.load(open(path))) or _files[path]
    sp = o["sprites"]
    at = sp["frames"][state][frame - 1]
    if not at:
        return
    n, x, y, w, h, left, top = at
    sheet_path = f"public/outlines/ultimate/{set_}/" + sp["sheets"][n].split("?")[0]
    if sheet_path not in _sheets:
        _sheets[sheet_path] = Image.open(sheet_path).convert("RGBA")
    s = k / sp["cells"]
    piece = _sheets[sheet_path].crop((x, y, x + w, y + h)).resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    px = x0 + left * s
    if flip:
        piece = piece.transpose(Image.FLIP_LEFT_RIGHT)
        px = x0 - left * s - piece.width
    py = y0 + top * s
    if alpha < 255:
        piece.putalpha(piece.getchannel("A").point(lambda v: v * alpha // 255))
    pad = 6
    layer = Image.new("RGBA", (piece.width + 2 * pad, piece.height + 2 * pad))
    if rim and rim != PLAIN:
        mask = Image.new("L", layer.size)
        mask.paste(piece.getchannel("A"), (pad, pad))
        ring = mask.filter(ImageFilter.MaxFilter(7)).point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.GaussianBlur(1.2))
        if alpha < 255:
            ring = ring.point(lambda v: v * alpha // 255)
        layer.paste(Image.new("RGBA", layer.size, rim + (255,)), (0, 0), ring)
    layer.alpha_composite(piece, (pad, pad))
    img.alpha_composite(layer, (round(px) - pad, round(py) - pad))
