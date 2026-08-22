"""
build_chaas.py — the chaas glass, lifted off the banner and un-occluded.

The only picture of this glass is the right edge of assets-src/thali-banner.png,
where two real objects stand between the camera and the print: a scaffolding pole
crosses it diagonally and a teal curtain hangs over its right side. Between them
they cover about two thirds of the glass, and the two never leave the same strip
clean twice — the pole starts on the glass's axis at the rim and has slid off its
left edge by the base, while the curtain eats the right until its hem lifts at
y 820. So no single vertical half survives, and a plain half-mirror cannot work.

Three symmetries do the repair instead, in this order:

  bilateral  a tumbler is symmetric about its axis, so wherever the mirrored
             column is clean it supplies the missing one. Row by row, not in
             one piece, because which side is clean changes with height.
  separable  the LIGHT is not symmetric — the source runs 103 at the left wall
             to 207 at the right — so only the mirrored DETAIL travels. The
             shading is modelled as log I = P(u) + S(y), u normalised across the
             tumbler so the profile follows the taper, and it stays where it is.
             Mirroring the pixels outright turns a lit cylinder into a flat tube.
  smooth     what neither the pole nor the curtain ever showed is solved as a
             Poisson problem, so the graft carries the mirror's gradients but
             matches the real pixels at its border and leaves no seam.

Geometry is measured, not guessed, and it had to be: a least-squares ellipse on
the visible base arc runs away to A=200 (a short shallow arc does not determine
its ellipse — the same ill-conditioning stage 1 hit on the plate rim). The axis
is fixed instead by the one edge the occluders leave alone, the left wall, which
holds x=683 for 175 rows, and by the rim arc that meets it. Under those the base
arc fits to 2.5 px. The last 8 px of warm pixels below the fitted base are the
glass's own caustic on the banner and are cut off with it: nothing may bake a
shadow in, the box scene lights this sprite.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import spsolve

SRC = 'assets-src/thali-banner.png'
OUT = 'public/thali/prop-chaas.webp'
OUT_W = 340                 # ~2x the ~170 px the pack billboard ever renders at

# ── the glass, in source pixels ───────────────────────────────────────────────
AXIS = 751.0                # left wall holds 683 over y 550..725; +68.5 = axis
WALL = 68.5
RIM_CY, RIM_A, RIM_B = 527.0, 69.0, 37.0        # rim ellipse; top of glass = 490
TAPER_Y, TAPER_P = 830.0, 1.25                  # the foot draws in below here
BASE_CY, BASE_A, BASE_B = 901.6, 52.0, 51.7     # base ellipse; bottom = 953.3
# The two ellipse ratios agree on one horizon (0.54 at y=527, 0.99 at y=902 both
# give y=78), which is the cross-check that neither fit alone could provide.
TOP, BOT = RIM_CY - RIM_B, BASE_CY + BASE_B
# The pole's left edge, fit over 400 rows; the band is a constant 50 px wide.
POLE_M, POLE_C, POLE_W = -0.207, 845.9, 52.0
STRETCH_X = 1.0954          # the banner was shot from its left — stage 1's figure
WIN = (660, 845, 480, 965)  # x0, x1, y0, y1


def half_width(y):
    """outer silhouette half-width at row y: rim arc, straight wall, foot, base"""
    y = np.asarray(y, float)
    w = np.full(np.shape(y), WALL, float)
    t = np.clip((RIM_CY - y) / RIM_B, 0, 1)
    w = np.where(y < RIM_CY, RIM_A * np.sqrt(1 - t * t), w)
    f = np.clip((y - TAPER_Y) / (BASE_CY - TAPER_Y), 0, 1)
    w = np.where((y >= TAPER_Y) & (y <= BASE_CY), WALL + (BASE_A - WALL) * f ** TAPER_P, w)
    t = np.clip((y - BASE_CY) / BASE_B, 0, 1)
    w = np.where(y > BASE_CY, BASE_A * np.sqrt(1 - t * t), w)
    return np.maximum(w, 1e-3)


a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float64)
H, W, _ = a.shape
R, G, B = a[..., 0], a[..., 1], a[..., 2]
lum = .299 * R + .587 * G + .114 * B
yy, xx = np.mgrid[0:H, 0:W]

hw = half_width(yy)
# 1 px inside the fitted outline: the printed edge is the mixed pixel, and the
# feather below puts a soft edge back where a hard one would fringe teal
sil = (np.abs(xx - AXIS) <= hw - 1.0) & (yy >= TOP) & (yy <= BOT)

# ── what is not the glass ─────────────────────────────────────────────────────
# The curtain clips red to near zero at every exposure it takes, lit or folded,
# so red alone names it. Filling its holes swallows the knot and the pale string
# tied through it, which a colour test would leave sitting on the drink.
curtain = (R < 62) & ((G - R) > 22)
curtain = ndi.binary_fill_holes(ndi.binary_closing(curtain, np.ones((21, 21))))
teal = (R < 95) & (B > R + 18)                       # the plate, seen past the rim
banner = ((G - R) > 14) & ((G - B) > 55) & (lum > 95)
# Below the rim nothing on this glass is neutral — the chaas holds G-B above 40
# at every depth — so a narrow G-B is the pole or its shadow. Above the rim it
# would eat the drink's own grey-white foam, hence the row bound.
neutral = ((G - B) < 22) & (yy > 585)
pole_l = POLE_M * yy + POLE_C
pole = (xx >= pole_l - 4) & (xx <= pole_l + POLE_W)
bad = sil & (ndi.binary_dilation(curtain | teal | banner | neutral, np.ones((5, 5))) | pole)
bad = ndi.binary_dilation(ndi.binary_closing(bad, np.ones((3, 3))), np.ones((3, 3))) & sil

x0, x1, y0, y1 = WIN
crop = lambda m: m[y0:y1, x0:x1]
I = a[y0:y1, x0:x1].copy()
S, OK = crop(sil), crop(sil & ~bad)
U = (crop(xx) - AXIS) / crop(hw)
h, w = S.shape
print(f'glass {int(sil.sum())} px, {2*WALL:.0f}x{BOT-TOP:.0f} in source; '
      f'{100*OK.sum()/S.sum():.0f}% of it is unoccluded')

# ── separable shading, fit on the unoccluded pixels only ──────────────────────
NB = 141
ub = np.clip(((U + 1) / 2 * (NB - 1)).round().astype(int), 0, NB - 1)
L = np.log(np.clip(I, 4, None))
P, Sy = np.zeros((NB, 3)), np.zeros((h, 3))
ib, iy = np.arange(NB), np.arange(h)
for _ in range(40):
    r = L - P[ub]
    n = OK.sum(1)
    for c in range(3):
        # a row the occluders nearly closed cannot set its own level: the knot
        # sits on four surviving pixels and paints its pink across the whole row
        v = np.where(n >= 14, np.where(OK, r[..., c], 0).sum(1) / np.maximum(n, 1), np.nan)
        g = ~np.isnan(v)
        Sy[:, c] = np.interp(iy, iy[g], v[g])
    r = L - Sy[:, None, :]
    for c in range(3):
        num = np.bincount(ub[OK], weights=r[..., c][OK], minlength=NB)
        den = np.bincount(ub[OK], minlength=NB)
        v = np.where(den > 3, num / np.maximum(den, 1), np.nan)
        g = ~np.isnan(v)
        P[:, c] = np.interp(ib, ib[g], v[g])
    P = ndi.uniform_filter1d(P, 7, axis=0, mode='nearest')
Sy = ndi.uniform_filter1d(Sy, 5, axis=0, mode='nearest')
M = np.exp(P[ub] + Sy[:, None, :])
D = np.where(OK[..., None], I / np.clip(M, 1, None), 1.0)

# ── bilateral mirror of the detail, grafted by Poisson ────────────────────────
mi = np.clip((2 * (AXIS - x0) - np.arange(w)).round().astype(int), 0, w - 1)
Dm = D[:, mi, :]
# A graft from less than 16 px away is the neighbouring pixel with its twin
# stapled on: astride the axis it prints a symmetric butterfly down the middle
# of the drink. Let the solve carry those columns instead.
OKm = (OK & S)[:, mi] & (np.abs(np.arange(w) + x0 - AXIS) > 8)
hole = S & ~OK
print(f'  mirror answers {100*(hole & OKm).sum()/S.sum():.0f}%, '
      f'{100*(hole & ~OKm).sum()/S.sum():.0f}% was never shown to the camera')

ids = np.nonzero(hole)
idm = -np.ones((h, w), int)
idm[ids] = np.arange(len(ids[0]))
N = len(ids[0])
rows, cols, vals = [], [], []
rhs = np.zeros((N, 3))
# The rim's features are arcs of one family of concentric ellipses, and across
# the 45 px the pole leaves dead the top arc sags 3 px: flat. So up there the
# solve is made to diffuse sideways, which carries the rim line straight across.
# Isotropic diffusion averages it away and the glass loses its mouth.
rim_row = (np.arange(h) + y0) <= RIM_CY + RIM_B
for k, (py, px) in enumerate(zip(*ids)):
    diag = 0.0
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny, nx = py + dy, px + dx
        if not (0 <= ny < h and 0 <= nx < w and S[ny, nx]):
            continue                                  # zero flux across the outline
        wgt = 0.15 if (dy and rim_row[py]) else 1.0
        diag += wgt
        if OKm[py, px] and OKm[ny, nx]:
            rhs[k] += wgt * (Dm[py, px] - Dm[ny, nx])  # guidance = mirror's gradient
        if hole[ny, nx]:
            rows.append(k); cols.append(idm[ny, nx]); vals.append(-wgt)
        else:
            rhs[k] += wgt * D[ny, nx]                 # Dirichlet on real detail
    rows.append(k); cols.append(k); vals.append(max(diag, 1e-3))
D[ids] = spsolve(csr_matrix((vals, (rows, cols)), shape=(N, N)).tocsc(), rhs)
D = np.clip(np.nan_to_num(D, nan=1.0), 0.4, 2.1)

# ── grain ─────────────────────────────────────────────────────────────────────
# Condensation speckle is stationary over the body, so a clean strip of it tiles
# into the solved region. Without this the fill reads as a plastic sheen: its
# high-pass energy measures 0.5 against 2.5 on pixels the camera actually saw.
gy0, gy1 = int(555 - y0), int(740 - y0)               # the untouched left wall
gx0, gx1 = int(686 - x0), int(716 - x0)
strip = D[gy0:gy1, gx0:gx1]
# a 3 px high pass, so only the speckle tiles and not the drip streaks that run
# down the wall: tiled streaks repeat, and a repeat is worse than a smooth patch
speck = 0.55 * (strip - ndi.uniform_filter(strip, (3, 3, 1)))
gh, gw = speck.shape[:2]
tri = lambda n, p: np.where((np.arange(n) % (2 * p)) < p,
                            np.arange(n) % (2 * p), 2 * p - 1 - (np.arange(n) % (2 * p)))
D += np.where(hole[..., None], speck[np.ix_(tri(h, gh), tri(w, gw))], 0.0)
rgb = np.clip(M * D, 0, 255)

# ── colour, the same restoration the rest of the thali went through ───────────
# The curd is the only near-neutral surface on the banner, so it sets the white
# point; the plate's own shade sets the black. Recomputed here rather than read
# from work/, so this script stands alone — the source and the code are the same.
box = (slice(327, 557), slice(477, 668))
patch, pl = a[box], lum[box]
mx, mn = patch.max(2), patch.min(2)
sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
wp = patch[(pl > np.percentile(pl, 92)) & (sat < 0.30)].mean(0)
gain = wp.mean() / wp
# plate centre and half-width in SOURCE pixels — stage 1 reports them stretched
# and cropped (work/geometry.json), and the wrong circle samples the curtain,
# which returns a black point with no red in it and turns the drink orange.
plate = a[(np.hypot(xx - 451.2, yy - 565.2) < 301.9 * 0.95) & (lum < np.percentile(lum, 6))]
bp = np.percentile(plate, 12, axis=0)
print(f'  white point {wp.round(1)} -> gain {gain.round(3)}, black point {bp.round(1)}')
rgb = np.clip((rgb * gain - bp * .82) / (255 - bp.mean() * .82) * 255, 0, 255)
g = rgb.mean(2, keepdims=True)
rgb = np.clip(g + (rgb - g) * 1.18, 0, 255)
rgb = np.clip((rgb / 255) ** .96 * 255, 0, 255)

# ── grade to chaas ───────────────────────────────────────────────────────────
# The restoration is faithful to the source and the source is wrong: the glass
# is lit through a chartreuse banner, so the drink reads fluorescent green
# (median 139,164,97) where chaas is pale cream. Faithful-to-the-print is not
# the goal — faithful to the drink is. Pull most of the way to luminance, warm
# what is left, and lift: the condensation, rim and base survive because they
# are luminance structure, not hue.
_l = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2])[..., None]
rgb = np.clip(_l + (rgb - _l) * 0.22, 0, 255)
rgb = np.clip(rgb * np.array([1.20, 1.14, 1.05]) + 26, 0, 255)

# ── matte, rectify, write ─────────────────────────────────────────────────────
# Erode before feathering: the outline's own pixel is half banner, and a hard
# alpha on it fringes the cutout teal against a dark tray.
core = ndi.binary_erosion(S, np.ones((3, 3)))
alpha = np.clip((ndi.gaussian_filter(core.astype(np.float64), 1.0) - 0.30) / 0.45, 0, 1)
ys, xs = np.nonzero(alpha > 0.02)
im = Image.fromarray(np.dstack([rgb, alpha * 255])[ys.min():ys.max() + 1,
                                                   xs.min():xs.max() + 1].astype(np.uint8))
im = im.resize((round(im.width * STRETCH_X), im.height), Image.LANCZOS)
im = im.resize((OUT_W, round(im.height * OUT_W / im.width)), Image.LANCZOS)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
im.save(OUT, 'WEBP', quality=82, method=6, exact=True)
print(f'wrote {OUT}  {im.width}x{im.height}  {os.path.getsize(OUT)/1024:.1f} KB')
