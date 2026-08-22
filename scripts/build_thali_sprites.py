"""
build_thali_sprites.py — stage 2: sprites and the clean plate.

Every dish is lifted off the plate as its own RGBA sprite, and the plate is
repainted as if the food had never been there. That second half is the part
that is easy to forget: you cannot move a foreground element without a "clean
plate" behind it, or it leaves a hole where it used to be.

The cut is one rule, not six, and the rule is temperature. Inside the rim the
plate is the only cool surface (blue at or above red); every dish is warm or
near-white. Position cannot do this job — at every radius the dishes cover most
of the circle, so a median around one lands on food, which is exactly what a
first attempt did (it returned tan for a teal plate).

Touching bowls are separated by a normalised-distance partition rather than by
connected components, because the curd and the gravy bowls overlap: components
would hand one blob to two names and the same pixels would be drawn twice.
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

WORK, OUT = 'work', 'work/sprites'
os.makedirs(OUT, exist_ok=True)
g = json.load(open(f'{WORK}/geometry.json'))
CX, CY, R = g['plate']['cx'], g['plate']['cy'], g['plate']['r']
a = np.asarray(Image.open(f'{WORK}/artwork.png').convert('RGB')).astype(np.float32)
H, W = a.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
rr = np.hypot(xx - CX, yy - CY)
lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]

# True teal: blue clearly above red. A looser test ("blue not far below red")
# also swallowed the curd's own shadowed white. Deep shade counts as plate too —
# nothing on this plate is that dark except the shadow the dishes cast.
# Cool AND saturated. Coolness alone is not enough: the curd is a cool white
# (blue a shade above red) and gets eaten. A luminance cap is not enough
# either: it hands the plate's own bright highlights to the dishes as teal
# shards along every cut line. Saturation separates them cleanly — the teal
# stays saturated at any brightness, the curd never does.
sat = (a.max(2) - a.min(2)) / np.maximum(a.max(2), 1)
plateish = (a[..., 2] > a[..., 0] + 8) & (sat > 0.18)
# The banner the plate is printed on is bright yellow-green, and the boxes of
# the two rim bowls overhang onto it. Green alone cannot reject it — the
# coriander chutney is green too — but the banner is far bluer-starved and much
# brighter: G-B of 105 against the chutney's 26.
background = ((a[..., 1] > a[..., 0] + 25) & (a[..., 1] > a[..., 2] + 45) & (lum > 110))
plateish |= background
print(f'plate colour {np.median(a[plateish & (rr < R)], axis=0).round(1)}')
# Boxes bound the search; colour decides the shape. A radial cutoff cannot do
# the bounding: the two small bowls sit ON the rim and the chutney bowl
# overhangs the plate edge entirely, so any "well" radius that excludes the
# rim also decapitates them.
BOXES = {
    'roti':   (345, 375, 710, 870),
    'dahi':   (672, 400, 900, 630),
    'gatte':  (618, 630, 888, 910),
    'lehsun': (558, 310, 728, 465),
    'hari':   (443, 790, 637, 972),
}
names = list(BOXES)
inbox = np.zeros((H, W), bool)
for b in BOXES.values(): inbox[b[1]:b[3], b[0]:b[2]] = True

# Clipped to just past the plate: the banner is not uniformly green (it goes
# pale near the headline) so the colour test alone leaves slabs in the box
# corners that sit off the plate entirely. 1.04R still covers the chutney
# bowl, the one dish that overhangs the rim.
food = inbox & ~plateish & (rr < R * 1.04)
food = ndi.binary_closing(food, np.ones((9, 9)))
food = ndi.binary_fill_holes(food)
food = ndi.binary_opening(food, np.ones((7, 7)))
food = ndi.binary_fill_holes(food)

cost = np.stack([
    np.hypot(xx - (b[0] + b[2]) / 2, yy - (b[1] + b[3]) / 2) / np.hypot(b[2] - b[0], b[3] - b[1])
    for b in BOXES.values()
])
own = np.argmin(cost, axis=0)

def hull_of(m):
    """convex hull of a binary blob, rasterised (Andrew monotone chain)"""
    ys, xs = np.nonzero(m)
    if len(xs) < 8: return m
    pts = sorted(set(zip(xs.tolist(), ys.tolist())))
    def half(ps):
        out = []
        for p in ps:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) \
                                 - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out
    hull = half(pts)[:-1] + half(pts[::-1])[:-1]
    img = Image.new('1', (W, H), 0)
    ImageDraw.Draw(img).polygon(hull, fill=1)
    return np.asarray(img, bool)

masks = {}
strong_teal = plateish & (sat > 0.5)
for i, k in sorted(enumerate(names), key=lambda t: t[1] == 'roti'):
    if k == 'roti':
        # a crescent of two overlapping breads: only colour can describe it
        # bowls are already resolved (see the sort above); whatever the Voronoi
        # handed the roti that actually belongs to a bowl is subtracted here,
        # or a crescent of gravy rides along on the bread
        taken = np.zeros((H, W), bool)
        for mm in masks.values(): taken |= mm
        # The bread is golden; the shaded plate the Voronoi hands it along its
        # right edge is teal, and joined too broadly for erosion to part. Warmth
        # is the honest test — char spots that fail it are interior and come
        # back with the hole fill.
        warm_food = a[..., 0] > a[..., 2] + 25
        m = food & (own == i) & warm_food & ~ndi.binary_dilation(taken, np.ones((5, 5)))
        lab, n = ndi.label(m)
        if n:
            sizes = ndi.sum(m, lab, range(1, n + 1))
            m = lab == (np.argmax(sizes) + 1)
        m = ndi.binary_closing(m, np.ones((19, 19)))
        # The closing that joins the two breads also welds on a thin crescent of
        # plate along their shadow line. Erode until such threads part, keep the
        # body, then grow back inside the original mask: the bread is unchanged,
        # the thread is gone.
        core = ndi.binary_erosion(m, np.ones((13, 13)))
        lab0, n0 = ndi.label(core)
        if n0:
            sz0 = ndi.sum(core, lab0, range(1, n0 + 1))
            m = ndi.binary_propagation(lab0 == (np.argmax(sz0) + 1), mask=m)
    else:
        # Every bowl is an ellipse, and its measured box IS that ellipse's
        # bounding box, so the shape prior beats any threshold: the pale rim
        # the colour test kept losing (it reads as cool, tinted by the teal it
        # sits on) is simply inside the ellipse. Only unmistakable plate is
        # then subtracted back out.
        x0, y0, x1, y1 = BOXES[k]
        ex, ey = (x0 + x1) / 2, (y0 + y1) / 2
        m = (((xx - ex) / ((x1 - x0) / 2)) ** 2 + ((yy - ey) / ((y1 - y0) / 2)) ** 2) <= 1.0
        m &= ~strong_teal
    m = ndi.binary_fill_holes(m)
    lab, n = ndi.label(m)
    if n:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = lab == (np.argmax(sizes) + 1)
    m = ndi.binary_fill_holes(m) & (rr < R * 1.04)
    masks[k] = m
    ys, xs = np.nonzero(m)
    print(f'  {k:7s} px={m.sum():6d} box=({xs.min()},{ys.min()})-({xs.max()},{ys.max()})')

# ── clean plate ───────────────────────────────────────────────────────────────
# The plate's structure is radial (flat well, bright rim), so the median of the
# surviving plate pixels at the same radius is the honest guess for a covered
# one. A heavily blurred correction field puts the lighting gradient back,
# because a radial median alone would flatten it into a flat disc.
hole = np.zeros((H, W), bool)
for m in masks.values(): hole |= m
hole[560:830, 890:990] = True      # the drink glass overlaps the rim; paint it out
hole = ndi.binary_dilation(hole, np.ones((11, 11)))
known = plateish & (rr < R * 1.03) & ~hole

NB = 240
ridx = np.clip((rr / (R * 1.03) * NB).astype(int), 0, NB - 1)
prof = np.zeros((NB, 3), np.float32)
have = np.zeros(NB, bool)
for b in range(NB):
    s = known & (ridx == b)
    if s.sum() > 30:
        prof[b] = np.median(a[s], axis=0); have[b] = True
idx = np.arange(NB)                            # bridge radii with no plate left
for c in range(3):
    prof[:, c] = np.interp(idx, idx[have], prof[have, c])
radial = prof[ridx]

# The plate is radially symmetric, so rather than inpaint around the dishes we
# rebuild it from its own radial profile: one colour per radius, swept round.
# Inpainting left a dark bruise in the middle (few plate pixels survive at small
# radii) and crescents of bowl edge; a swept profile cannot have either, and it
# is the same plate — just without the things that were sitting on it.
from scipy.ndimage import median_filter, uniform_filter1d
prof = median_filter(prof, size=(9, 1))
prof = uniform_filter1d(prof, 7, axis=0)
clean = prof[ridx]

# put a gentle key light back, so the sweep does not read as a flat sticker
gx = (xx - CX) / R; gy = (yy - CY) / R
clean = clean * np.clip(1.045 - 0.075 * (gx * 0.55 + gy * 0.85), 0.90, 1.09)[..., None]
clean = np.clip(clean, 0, 255)

alpha = np.clip((R * 1.005 - rr) / 2.5, 0, 1) * 255
Image.fromarray(np.dstack([clean, alpha]).astype(np.uint8)).save(f'{OUT}/plate.png')

# ── sprites ───────────────────────────────────────────────────────────────────
def sprite(m, name):
    core = ndi.binary_erosion(m, np.ones((3, 3)))     # drop the mixed edge pixel
    al = np.clip((ndi.gaussian_filter(core.astype(np.float32), 1.1) - 0.28) / 0.5, 0, 1)
    ys, xs = np.nonzero(al > 0.02)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    Image.fromarray(np.dstack([a[y0:y1, x0:x1], al[y0:y1, x0:x1] * 255]).astype(np.uint8)) \
        .save(f'{OUT}/{name}.png')
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    return {'file': f'{name}.png', 'w': int(x1 - x0), 'h': int(y1 - y0),
            'cx': round(float(cx), 1), 'cy': round(float(cy), 1),
            'r': round(float(np.hypot(cx - CX, cy - CY) / R), 4),
            'theta': round(float(np.degrees(np.arctan2(cy - CY, cx - CX))), 2)}

info = {k: sprite(m, k) for k, m in masks.items()}
for k, v in info.items():
    print(f'  {k:7s} {v["w"]}x{v["h"]}  r={v["r"]:.3f}R  theta={v["theta"]:+.1f}deg')
g['sprites'] = info
json.dump(g, open(f'{WORK}/geometry.json', 'w'), indent=2)

tiles = ['plate'] + names
TS = 320
sheet = Image.new('RGB', (TS * len(tiles), TS), (26, 26, 30))
for i in range(0, TS * len(tiles), 20):
    for j in range(0, TS, 20):
        if (i // 20 + j // 20) % 2: sheet.paste((48, 48, 54), (i, j, i + 20, j + 20))
for i, t in enumerate(tiles):
    s = Image.open(f'{OUT}/{t}.png'); s.thumbnail((TS - 10, TS - 10), Image.LANCZOS)
    sheet.paste(s, (i * TS + (TS - s.width) // 2, (TS - s.height) // 2), s)
sheet.save(f'{WORK}/contact-sprites.png')
print('wrote', len(tiles), 'sprites + contact sheet')
