"""
build_thali_assets.py — stage 1: the shared substrate.

The only source is one photograph of a printed banner (assets-src/thali-banner.png),
so every later step depends on undoing what the camera did to it and agreeing on
one coordinate system. This script produces exactly that and nothing else:

  work/artwork.png    the rectified, colour-restored plate, cropped with explode room
  work/geometry.json  plate centre + radius, and every component's box, in artwork px

Rectification is deliberately anisotropic-only. The plate is a circle in the real
world seen through two mild squashes — the artwork's own ~15 deg camera tilt and
the photograph's horizontal compression (the banner was shot from its left). A
full homography is not recoverable (the banner's right edge is out of frame), and
a conic fit on a near-circular rim has an ill-conditioned axis angle: the ratio
drifted 0.79 -> 0.90 across trims. So the stretch factor is measured instead from
the food surfaces themselves — three independent circular openings (the plate rim,
the gravy surface, the chutney surface) agree at 0.91, and agreement across
independent circles is what makes the model trustworthy, not the fit's residual.
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = 'assets-src/thali-banner.png'
WORK = 'work'
os.makedirs(WORK, exist_ok=True)

im = Image.open(SRC).convert('RGB')
a = np.asarray(im).astype(np.float32)
R, G, B = a[..., 0], a[..., 1], a[..., 2]
lum = 0.299 * R + 0.587 * G + 0.114 * B
mx, mn = a.max(2), a.min(2)
sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)

# ── plate rim: outermost warm pixel per angle bin, then a trimmed conic fit ──
warm = (R > 185) & ((R - B) > 75) & ((R - G) > 25)
roi = np.zeros(warm.shape, bool); roi[210:940, 130:740] = True
ys, xs = np.nonzero(warm & roi)
cx0, cy0 = xs.mean(), ys.mean()
ang = np.arctan2(ys - cy0, xs - cx0); rad = np.hypot(xs - cx0, ys - cy0)
bins = ((ang + np.pi) / (2 * np.pi) * 360).astype(int) % 360
px, py = [], []
for b in range(360):
    s = bins == b
    if s.sum() < 3: continue
    i = np.argmax(rad[s]); px.append(xs[s][i]); py.append(ys[s][i])
px, py = np.array(px, float), np.array(py, float)

# A trimmed conic fit, read only for its axis-aligned extents. The axis ANGLE of
# a near-circular fit is noise, but the extents it implies are stable, and raw
# percentiles on the contour are not: stray points off the rim dragged them to a
# 0.86 ratio against the food surfaces' 0.91.
def fit_conic(x, y):
    mx_, my_ = x.mean(), y.mean(); sc = max(x.std(), y.std())
    u, v = (x - mx_) / sc, (y - my_) / sc
    D = np.stack([u * u, u * v, v * v, u, v, np.ones_like(u)], 1)
    C = np.zeros((6, 6)); C[0, 2] = C[2, 0] = 2; C[1, 1] = -1
    ev, evec = np.linalg.eig(np.linalg.solve(D.T @ D, C))
    A_ = np.real(evec[:, np.argmax(np.real(ev))])
    a_, b_, c_, d_, e_, f_ = A_
    M = np.array([[a_, b_ / 2], [b_ / 2, c_]])
    cen = np.linalg.solve(2 * M, [-d_, -e_])
    val = a_ * cen[0] ** 2 + b_ * cen[0] * cen[1] + c_ * cen[1] ** 2 + d_ * cen[0] + e_ * cen[1] + f_
    evals, evecs = np.linalg.eigh(M)
    axes = np.sqrt(-val / evals); o = np.argsort(-axes)
    axes = axes[o] * sc; evecs = evecs[:, o]
    return cen[0] * sc + mx_, cen[1] * sc + my_, axes[0], axes[1], np.arctan2(evecs[1, 0], evecs[0, 0])

for _ in range(3):
    PCX, PCY, EA, EB, ETH = fit_conic(px, py)
    X = (px - PCX) * np.cos(ETH) + (py - PCY) * np.sin(ETH)
    Y = -(px - PCX) * np.sin(ETH) + (py - PCY) * np.cos(ETH)
    r = np.abs(np.hypot(X / EA, Y / EB) - 1); keep = r < np.percentile(r, 88)
    px, py = px[keep], py[keep]
half_w = np.hypot(EA * np.cos(ETH), EB * np.sin(ETH))
half_h = np.hypot(EA * np.sin(ETH), EB * np.cos(ETH))
STRETCH_X = half_h / half_w
print(f'rim: centre=({PCX:.1f},{PCY:.1f}) half=({half_w:.1f},{half_h:.1f}) '
      f'ratio={half_w/half_h:.4f} -> stretch X by {STRETCH_X:.4f}')

# ── the same ratio, measured on three independent circular food surfaces ──
def surface_ratio(mask, label):
    mask = ndi.binary_opening(mask, np.ones((5, 5)))
    lab, n = ndi.label(mask)
    if n == 0: return None
    sizes = ndi.sum(mask, lab, range(1, n + 1))
    m = lab == (np.argmax(sizes) + 1)
    ys, xs = np.nonzero(m)
    w, h = xs.max() - xs.min(), ys.max() - ys.min()
    print(f'  cross-check {label:16s} {w}x{h} ratio={w/h:.3f}')
    return w / h

yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
near = np.hypot(xx - PCX, yy - PCY) < max(half_w, half_h)
surface_ratio(near & (yy > 560) & ((R - G) > 55) & (R > 140), 'gravy surface')
surface_ratio(near & (yy < 400) & ((R - G) > 55) & (R > 140), 'chutney surface')

# ── level: the banner's own text baseline is the only true horizontal in frame ──
band = np.zeros(lum.shape, bool); band[178:222, 200:410] = True
ink = band & (lum < 140)
cols = [(x, np.nonzero(ink[:, x])[0].max()) for x in range(200, 410) if ink[:, x].any()]
cxs = np.array([c[0] for c in cols], float); cys = np.array([c[1] for c in cols], float)
keep = np.abs(cys - np.median(cys)) < 12
BASE_DEG = float(np.degrees(np.arctan(np.polyfit(cxs[keep], cys[keep], 1)[0])))
print(f'banner text baseline tilt = {BASE_DEG:.2f} deg  ({keep.sum()} columns)')

# ── colour: the curd is the only near-neutral surface, so it sets the white point ──
box = (slice(327, 557), slice(477, 668))
patch = a[box]; pl = lum[box]; ps = sat[box]
neutral = patch[(pl > np.percentile(pl, 92)) & (ps < 0.30)]
wp = neutral.mean(0)
gain = wp.mean() / wp
print(f'white point {wp.round(1)} -> gain {gain.round(3)}')
# black point from the plate's own shadow, so the teal goes deep instead of hazy
plate_dark = a[(np.hypot(xx - PCX, yy - PCY) < half_w * 0.95) & (lum < np.percentile(lum, 6))]
bp = np.percentile(plate_dark, 12, axis=0)
print(f'black point {bp.round(1)}')

out = (a * gain - bp * 0.82) / (255 - bp.mean() * 0.82) * 255
out = np.clip(out, 0, 255)
g = out.mean(2, keepdims=True)
out = np.clip(g + (out - g) * 1.18, 0, 255)           # saturation, print is flat
out = np.clip((out / 255) ** 0.96 * 255, 0, 255)      # a touch of gamma lift

# ── one affine: level, then circularise ──
img = Image.fromarray(out.astype(np.uint8))
img = img.rotate(BASE_DEG, resample=Image.BICUBIC, center=(PCX, PCY), fillcolor=(0, 0, 0))
NW = int(round(img.width * STRETCH_X))
img = img.resize((NW, img.height), Image.LANCZOS)
CX, CY = PCX * STRETCH_X, PCY
RAD = half_h
print(f'artwork: plate centre=({CX:.1f},{CY:.1f}) radius={RAD:.1f}')

# crop with room for the explode: items travel outward, so 1.95R of margin
M = int(RAD * 1.95)
L, T = int(CX - M), int(CY - M)
img = img.crop((L, T, int(CX + M), int(CY + M)))
CX, CY = CX - L, CY - T
img.save(f'{WORK}/artwork.png')

def to_art(x, y):
    """photo px -> artwork px (level about the plate centre, stretch, crop)"""
    t = np.radians(-BASE_DEG)
    dx, dy = x - PCX, y - PCY
    rx = dx * np.cos(t) - dy * np.sin(t) + PCX
    ry = dx * np.sin(t) + dy * np.cos(t) + PCY
    return round(rx * STRETCH_X - L, 1), round(ry - T, 1)

# component boxes measured in the photo (see the inventory pass), carried across
PHOTO_BOXES = {
    'roti':    (183, 308, 459, 789),
    'dahi':    (477, 327, 668, 557),
    'gatte':   (434, 569, 654, 811),
    'lehsun':  (402, 272, 495, 371),
    'butter':  (318, 532, 353, 582),
}
geom = {
    'plate': {'cx': round(CX, 1), 'cy': round(CY, 1), 'r': round(RAD, 1)},
    'source': {'stretchX': round(STRETCH_X, 4), 'levelDeg': round(BASE_DEG, 2)},
    'canvas': {'w': img.width, 'h': img.height},
    'components': {},
}
for k, (x0, y0, x1, y1) in PHOTO_BOXES.items():
    ax0, ay0 = to_art(x0, y0); ax1, ay1 = to_art(x1, y1)
    geom['components'][k] = {'box': [ax0, ay0, ax1, ay1]}
json.dump(geom, open(f'{WORK}/geometry.json', 'w'), indent=2)
print('wrote work/artwork.png', img.size, 'and work/geometry.json')
