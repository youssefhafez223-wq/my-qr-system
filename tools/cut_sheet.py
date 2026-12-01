"""Cut a ChatGPT flower sheet (flowers + leaves on white) into transparent sprites.
usage: python3 tools/cut_sheet.py SHEET.png public/flowers/<style-id>
Writes 1.webp..N.webp (flowers) and leaf1.webp..leafM.webp (green items), 256px."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
white_only = "--white-only" in sys.argv  # drop green bits from flower sprites (white flowers in light mode)
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    if f.endswith((".png", ".webp")) and f != "thumb.webp": os.remove(os.path.join(out, f))
a = np.asarray(Image.open(src).convert("RGB")).astype(float)
mn = a.min(axis=2)
alpha = np.clip((240 - mn) / 40, 0, 1)
mask = ndimage.binary_opening(alpha > 0.4, iterations=1)
lab, n = ndimage.label(mask)
objs = ndimage.find_objects(lab)
areas = ndimage.sum(mask, lab, range(1, n + 1))
big = max(areas)
items = [(i + 1, objs[i]) for i in range(n) if areas[i] > big * 0.08]
items.sort(key=lambda t: (round(t[1][0].start / (a.shape[0] / 8)), t[1][1].start))
fl = lf = 0
for idx, s in items:
    reg = ndimage.binary_dilation(lab == idx, iterations=3)
    rgb = a[(lab == idx) & (alpha > 0.9)]; r, g, b = rgb[:, 0].mean(), rgb[:, 1].mean(), rgb[:, 2].mean()
    white_share = (rgb.min(axis=1) > 185).mean()
    leaf = g > r * 1.05 and g > b and white_share < 0.12
    y0, y1, x0, x1 = s[0].start, s[0].stop, s[1].start, s[1].stop
    sz = max(y1 - y0, x1 - x0) + 8; cy = (y0 + y1) // 2; cx = (x0 + x1) // 2
    canvas = np.zeros((sz, sz, 4))
    Y0, X0 = cy - sz // 2, cx - sz // 2
    ys, xs = slice(max(Y0, 0), min(Y0 + sz, a.shape[0])), slice(max(X0, 0), min(X0 + sz, a.shape[1]))
    sub = canvas[ys.start - Y0:ys.stop - Y0, xs.start - X0:xs.stop - X0]
    sub[..., :3] = a[ys, xs]; sub[..., 3] = alpha[ys, xs] * reg[ys, xs] * 255
    im = Image.fromarray(canvas.astype("uint8"), "RGBA").resize((256, 256), Image.LANCZOS)
    if not leaf and white_only:
        px = np.asarray(im).astype(float); bright = px[..., :3].min(axis=2)
        px[..., 3] *= np.clip((bright - 120) / 50, 0, 1)
        im = Image.fromarray(px.astype("uint8"), "RGBA")
    if leaf: lf += 1; im.save(f"{out}/leaf{lf}.webp", "WEBP", quality=80, method=3)
    else: fl += 1; im.save(f"{out}/{fl}.webp", "WEBP", quality=80, method=3)
import json
json.dump({"flowers": fl, "leaves": lf}, open(f"{out}/manifest.json", "w"))
print(f"flowers={fl} leaves={lf}")
