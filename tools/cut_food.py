#!/usr/bin/env python3
"""python3 tools/cut_food.py SHEET.png public/food/<name> [--keep 0.8]
Cuts a food sheet (pieces on white) into WebP sprites: 1..N small pieces (darkest `keep` share) and h1,h2 (two largest = heroes)."""
import sys, json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
keep = float(sys.argv[sys.argv.index('--keep')+1]) if '--keep' in sys.argv else 0.8
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    if f.endswith('.webp') or f.endswith('.json'): os.remove(os.path.join(out, f))
im = Image.open(src).convert('RGB'); a = np.array(im).astype(int)
mask = a.min(axis=2) < 232
mask = ndi.binary_closing(mask, iterations=2); mask = ndi.binary_fill_holes(mask); mask = ndi.binary_opening(mask, iterations=2)
lab, n = ndi.label(mask); objs = ndi.find_objects(lab)
items = []
for i, o in enumerate(objs):
    m = lab[o] == i+1; area = int(m.sum())
    items.append((area, i+1, o))
items.sort(reverse=True)
med = np.median([x[0] for x in items])
items = [x for x in items if x[0] > med*0.25]
heroes, pieces = items[:2], items[2:]
def sprite(it):
    area, idx, o = it; m = lab[o] == idx
    m = ndi.binary_fill_holes(m); alpha = (ndi.gaussian_filter(m.astype(float), 0.9)*255).astype(np.uint8)
    rgb = np.array(im)[o]; s = Image.fromarray(np.dstack([rgb, alpha]), 'RGBA'); return s, float(a[o][m].mean())
ps = [sprite(x) for x in pieces]
lums = sorted(l for _, l in ps); cut = lums[max(0, int(len(lums)*keep)-1)]
ps = [s for s, l in ps if l <= cut]
def save(s, name, side):
    r = side / max(s.size); s = s.resize((max(1, int(s.size[0]*r)), max(1, int(s.size[1]*r))), Image.LANCZOS); s.save(os.path.join(out, name), 'WEBP', quality=88, method=4)
for i, s in enumerate(ps, 1): save(s, f'{i}.webp', 150)
hs = [sprite(x)[0] for x in heroes]
for i, s in enumerate(hs, 1): save(s, f'h{i}.webp', 320)
json.dump({"flowers": len(ps), "leaves": 0, "heroes": len(hs)}, open(os.path.join(out, 'manifest.json'), 'w'))
print(os.path.basename(out), 'pieces', len(ps), 'heroes', len(hs))
