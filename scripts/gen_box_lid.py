"""
gen_box_lid.py — flat printed panels for the ALL STAR BURGERS takeaway clamshell.

Outputs (all opaque RGB, drawn dead flat — no perspective, no shadow, no mockup):
  public/box/lid.png        1400 x 950  near-black board, centred lockup
  public/box/side.png       1400 x 260  near-black board, horizontal strap
  public/box/lid-inner.png  1400 x 950  kraft board, faint offset transfer

Run:
  /private/tmp/.../scratchpad/.venv/bin/python scripts/gen_box_lid.py
"""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

random.seed(11)
np.random.seed(11)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOX = os.path.join(ROOT, "public", "box")
os.makedirs(BOX, exist_ok=True)

# ---------------------------------------------------------------- palette
INK      = (11, 11, 12)     # #0B0B0C  board body
RED      = (217, 31, 44)    # #D91F2C  seal + printed rules
BONE     = (245, 243, 238)  # #F5F3EE  printed white
KRAFT    = (205, 164, 118)  # #CDA476  interior board
# orange #F0751F deliberately unused — UI only, never on packaging.

SS = 3  # supersample factor for all ink

# ---------------------------------------------------------------- fonts
def pick(paths):
    for p in paths:
        if os.path.exists(p):
            return p
    raise SystemExit("no usable font found in %r" % (paths,))

S = "/System/Library/Fonts/Supplemental/"
# Impact is a genuine heavy condensed grotesque — closest local stand-in for Anton,
# so no synthetic horizontal squeeze is needed.
DISPLAY = pick([S + "Impact.ttf", S + "Arial Narrow Bold.ttf", S + "Arial Black.ttf"])
CONDENSED_FALLBACK = not DISPLAY.endswith("Impact.ttf")
SMALL = pick([S + "Arial Bold.ttf", S + "Helvetica.ttc", S + "Arial.ttf"])


def font_for_cap(path, cap_px):
    """Binary-search the point size whose cap height ('H') is cap_px."""
    lo, hi = 4, 4000
    while lo < hi:
        mid = (lo + hi + 1) // 2
        bb = ImageFont.truetype(path, mid).getbbox("H")
        if (bb[3] - bb[1]) <= cap_px:
            lo = mid
        else:
            hi = mid - 1
    return ImageFont.truetype(path, lo)


def cap_off(font):
    """Distance from PIL's default 'la' anchor down to the top of a cap."""
    return font.getbbox("H")[1]


def tracked_w(text, font, track):
    if not text:
        return 0.0
    return sum(font.getlength(c) for c in text) + track * (len(text) - 1)


def draw_tracked(d, x, cap_top, text, font, fill, track):
    """PIL cannot letter-space, so advance one character at a time."""
    off = cap_off(font)
    cx = float(x)
    for ch in text:
        d.text((cx, cap_top - off), ch, font=font, fill=fill)
        cx += font.getlength(ch) + track
    return cx - track


# ---------------------------------------------------------------- noise
def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def fbm(w, h, octaves=6, base=4.0, persistence=0.55):
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0; f = base
    for _ in range(octaves):
        gh, gw = max(2, int(f)), max(2, int(f * w / h))
        g = np.random.rand(gh, gw).astype(np.float32)
        layer = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255.0
        acc += layer * amp; tot += amp; amp *= persistence; f *= 2.0
    return acc / tot


def anis_fbm(w, h, octaves=6, base=4.0, stretch=9.0, persistence=0.55):
    """fBm stretched along x — reads as board fibre rather than cloud."""
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0; f = base
    for _ in range(octaves):
        gh = max(2, int(f * 2.0))
        gw = max(2, int(f * 2.0 * (w / h) / stretch))
        g = np.random.rand(gh, gw).astype(np.float32)
        layer = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255.0
        acc += layer * amp; tot += amp; amp *= persistence; f *= 2.0
    return acc / tot


def norm01(a):
    lo, hi = float(a.min()), float(a.max())
    return (a - lo) / max(1e-6, hi - lo)


def fibre(w, h):
    """Board fibre: mostly fine tooth, a little directional grain, faint blotch.

    Weighted toward the fine octaves — heavy stretched noise reads as corduroy
    or brushed metal rather than paper.
    """
    g = (0.30 * anis_fbm(w, h, 6, 20.0, 4.5)
         + 0.50 * anis_fbm(w, h, 5, 110.0, 2.4)
         + 0.20 * fbm(w, h, 4, 7.0))
    return norm01(g)


# ---------------------------------------------------------------- boards
def black_board(w, h):
    g = fibre(w, h)
    base = np.array(INK, np.float32)
    # luminance swings roughly 6 -> 16 so the panel never reads as a flat fill
    img = base[None, None, :] * (0.60 + 0.90 * g)[..., None]
    # very slow uneven ink lay across the sheet, kept small — broad blotches on
    # near-black read as smudges
    img *= (0.97 + 0.06 * fbm(w, h, 3, 2.0))[..., None]
    return img, g


def kraft_board(w, h):
    g = fibre(w, h)
    base = np.array(KRAFT, np.float32)
    # centred so the middle of the sheet reads as #CDA476 itself
    img = base[None, None, :] * (0.925 + 0.19 * g)[..., None]

    # noticeably darker toward every edge, softened by noise so it is not a
    # clean photographic vignette
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ex = np.minimum(xx, (w - 1) - xx) / (0.5 * w)
    ey = np.minimum(yy, (h - 1) - yy) / (0.5 * h)
    e = np.minimum(ex, ey) + 0.15 * (fbm(w, h, 4, 3.0) - 0.5)
    fall = 0.76 + 0.24 * smoothstep(0.0, 0.44, e)
    img *= fall[..., None]

    # a couple of soft scuffs so the interior is not perfectly even — kept light,
    # heavier low-frequency noise starts to read as staining rather than board
    img *= (0.975 + 0.05 * fbm(w, h, 3, 2.5))[..., None]
    return img, g


# ---------------------------------------------------------------- marks
def star_pts(cx, cy, R, inner=0.382, rot_deg=-90.0):
    """Regular point-up pentagram. inner/outer = 0.382 keeps it a star, not a badge."""
    pts = []
    for i in range(10):
        a = math.radians(rot_deg + i * 36.0)
        r = R if i % 2 == 0 else R * inner
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def draw_seal(d, cx, cy, R, ink_only=False):
    """Red disc, inset thin ring, point-up star.

    ink_only=True punches the ring and star out to alpha 0 — used for the kraft
    offset transfer, where only the red ink would ever come off the lid.
    """
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=RED + (255,))

    ring_r = R * 0.855
    ring_w = max(1.0, R * 0.036)
    hole = (0, 0, 0, 0) if ink_only else BONE + (255,)
    d.ellipse([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r],
              outline=hole, width=int(round(ring_w)))

    sr = R * 0.575
    # centre on the circumscribed circle, nudged a hair down so the point-heavy
    # top does not make it read high
    d.polygon(star_pts(cx, cy + R * 0.020, sr), fill=hole)


def draw_star_glyph(d, cx, cy, R, fill):
    d.polygon(star_pts(cx, cy, R), fill=fill)


# ---------------------------------------------------------------- compositor
def flatten(board, ink_img, grain, ink_grain=0.05, mottle=0.025):
    """Lay the downscaled ink onto the board so the print sits *in* the fibre.

    Both defaults are deliberately tiny: any more and clean screen print starts
    to read as scratched metal.
    """
    h, w = board.shape[:2]
    a = np.asarray(ink_img, np.float32)
    rgb, al = a[..., :3], a[..., 3] / 255.0

    if mottle > 0:
        m = 1.0 - mottle * norm01(fbm(w, h, 5, 60.0))
        al = al * m

    rgb = rgb * (1.0 - ink_grain + ink_grain * 2.0 * grain)[..., None]
    out = board * (1.0 - al[..., None]) + rgb * al[..., None]
    out += np.random.uniform(-0.8, 0.8, out.shape)  # dither: kills banding in the black
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def new_ink(w, h):
    im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def down(im, w, h):
    return im.resize((w, h), Image.LANCZOS)


# ---------------------------------------------------------------- 1. lid
def make_lid():
    W, H = 1400, 950
    board, grain = black_board(W, H)
    ink, d = new_ink(W, H)

    SEAL_R   = 150
    SEAL_CY  = 316
    CAP      = 82          # wordmark cap height
    L1_TOP   = 520
    L2_TOP   = 616
    RULE_Y   = 742
    RULE_W   = int(W * 0.55)
    TAG_CAP  = 20
    TAG_TOP  = 786
    CX       = W / 2.0

    f_disp = font_for_cap(DISPLAY, CAP * SS)
    f_tag  = font_for_cap(SMALL, TAG_CAP * SS)

    # ---- seal
    draw_seal(d, CX * SS, SEAL_CY * SS, SEAL_R * SS)

    # ---- line 1: ALL <star> STAR
    trk1 = 0.02 * f_disp.size
    star_R = CAP * SS * 0.58
    gap = CAP * SS * 0.27
    w_all  = tracked_w("ALL", f_disp, trk1)
    w_star = star_R * 1.902
    w_sta  = tracked_w("STAR", f_disp, trk1)
    w1 = w_all + gap + w_star + gap + w_sta

    x = CX * SS - w1 / 2.0
    draw_tracked(d, x, L1_TOP * SS, "ALL", f_disp, BONE + (255,), trk1)
    x += w_all + gap
    draw_star_glyph(d, x + w_star / 2.0, L1_TOP * SS + CAP * SS * 0.545, star_R, RED + (255,))
    x += w_star + gap
    draw_tracked(d, x, L1_TOP * SS, "STAR", f_disp, BONE + (255,), trk1)

    # ---- line 2: BURGERS, tracked out to sit flush with line 1
    nat = tracked_w("BURGERS", f_disp, 0.0)
    trk2 = min((w1 - nat) / 6.0, 0.30 * f_disp.size)
    w2 = tracked_w("BURGERS", f_disp, trk2)
    draw_tracked(d, CX * SS - w2 / 2.0, L2_TOP * SS, "BURGERS", f_disp, BONE + (255,), trk2)

    # ---- thin red rule
    th = max(1, int(round(4 * SS)))
    d.rectangle([(CX - RULE_W / 2) * SS, RULE_Y * SS,
                 (CX + RULE_W / 2) * SS, RULE_Y * SS + th], fill=RED + (255,))

    # ---- tagline, ~0.25em tracking
    tag = "MADE FRESH. MADE BOLD."
    trk3 = 0.25 * f_tag.size
    wt = tracked_w(tag, f_tag, trk3)
    draw_tracked(d, CX * SS - wt / 2.0, TAG_TOP * SS, tag, f_tag, BONE + (255,), trk3)

    img = flatten(board, down(ink, W, H), grain)
    p = os.path.join(BOX, "lid.png")
    img.save(p)
    return p


# ---------------------------------------------------------------- 2. side
def make_side():
    W, H = 1400, 260
    board, grain = black_board(W, H)
    ink, d = new_ink(W, H)

    MARGIN = 55
    SEAL_R = 84                                  # 168 tall: sits inside the middle 70% (y 39..221)
    seal_cx = MARGIN + SEAL_R
    cy = H / 2.0

    # The run lives between the seal and the right margin. Take the largest cap
    # height that fits that box, then centre the leftover slack — tracking the
    # strap out to force a flush right edge would read as stretched, not designed.
    x0 = (seal_cx + SEAL_R + 80) * SS
    x1 = (W - 60) * SS
    parts = [("t", "ALL"), ("s", None), ("t", "STAR"), ("d", None), ("t", "BURGERS")]

    def measure(c):
        f = font_for_cap(DISPLAY, c * SS)
        trk = 0.11 * f.size
        sR = c * SS * 0.58
        eg = c * SS * 0.40
        dot_r = c * SS * 0.075
        wd = []
        for kind, txt in parts:
            if kind == "t":
                wd.append(tracked_w(txt, f, trk))
            elif kind == "s":
                wd.append(sR * 1.902)
            else:
                wd.append(dot_r * 2.0)
        return f, trk, sR, eg, dot_r, wd, sum(wd) + eg * (len(parts) - 1)

    lo, hi = 40, 110
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if measure(mid)[-1] <= (x1 - x0):
            lo = mid
        else:
            hi = mid - 1
    cap = lo
    f, trk, sR, eg, dot_r, widths, total = measure(cap)

    x0 = x0 + ((x1 - x0) - total) / 2.0
    cap_top = cy * SS - cap * SS / 2.0

    draw_seal(d, seal_cx * SS, cy * SS, SEAL_R * SS)

    x = x0
    for (kind, txt), wpart in zip(parts, widths):
        if kind == "t":
            draw_tracked(d, x, cap_top, txt, f, BONE + (255,), trk)
        elif kind == "s":
            draw_star_glyph(d, x + wpart / 2.0, cap_top + cap * SS * 0.545, sR, RED + (255,))
        else:
            d.ellipse([x, cy * SS - dot_r, x + 2 * dot_r, cy * SS + dot_r], fill=BONE + (255,))
        x += wpart + eg

    img = flatten(board, down(ink, W, H), grain)
    p = os.path.join(BOX, "side.png")
    img.save(p)
    return p


# ---------------------------------------------------------------- 3. lid-inner
def make_lid_inner():
    W, H = 1400, 950
    board, grain = kraft_board(W, H)

    # faint offset transfer: red ink only, ring + star left as bare board
    R = 84
    pad = 26
    side = (R + pad) * 2
    tile = Image.new("RGBA", (side * SS, side * SS), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    draw_seal(td, side * SS / 2.0, side * SS / 2.0, R * SS, ink_only=True)
    tile = down(tile, side, side).rotate(-3.0, resample=Image.BICUBIC, expand=False)
    tile = tile.filter(ImageFilter.GaussianBlur(2.4))

    ink = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ink.paste(tile, (1148 - side // 2, 748 - side // 2), tile)

    a = np.asarray(ink, np.float32)
    a[..., 3] *= 0.12
    # break the transfer up so it looks lifted, not printed
    a[..., 3] *= (0.55 + 0.45 * norm01(fbm(W, H, 4, 9.0)))

    img = flatten(board, Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA"),
                  grain, ink_grain=0.30, mottle=0.0)
    p = os.path.join(BOX, "lid-inner.png")
    img.save(p)
    return p


if __name__ == "__main__":
    print("display face :", DISPLAY, "(condensed fallback squeeze needed:", CONDENSED_FALLBACK, ")")
    for fn in (make_lid, make_side, make_lid_inner):
        p = fn()
        with Image.open(p) as im:
            print("%-34s %s %s  %d bytes" % (os.path.relpath(p, ROOT), im.size, im.mode, os.path.getsize(p)))
