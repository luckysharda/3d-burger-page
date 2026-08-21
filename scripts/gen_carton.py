"""
gen_carton.py — the ALL STAR BURGERS red fry carton, as two flat texture
panels for the small 3D carton prop.

  public/box/carton-front.png  700 x 620  trapezoid, seal + BURGERS
  public/box/carton-side.png   420 x 620  trapezoid, plain

No perspective, no shadows — these are printed panels, not renders. Everything
is drawn at 4x and box/lanczos-downsampled; the RGB layer is red edge to edge
and the trapezoid only ever lives in the alpha channel, so the cut edge can
never pick up a white halo.

Run: /path/to/.venv/bin/python scripts/gen_carton.py
"""
import os
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont

random.seed(11)
np.random.seed(11)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public")

# ---------------------------------------------------------------- brand ----
RED = (217, 31, 44)          # #D91F2C  packaging print red
BONE = (245, 243, 238)       # #F5F3EE  printed white
S = 4                        # supersample factor

BOTTOM_FRAC = 0.62           # bottom edge width as a fraction of the top edge
RIM_FRAC = 0.10              # rolled-rim band as a fraction of panel height

ANTON = "/Users/luckysharda/.claude/skills/embedded-captions/modes/standard/fonts/files/anton-latin-400-normal.woff2"
FALLBACK = "/System/Library/Fonts/Supplemental/Impact.ttf"


def display_font(px):
    """Anton if the packaged webfont is on this machine, Impact if not."""
    for path in (ANTON, FALLBACK):
        try:
            return ImageFont.truetype(path, px)
        except Exception:
            continue
    return ImageFont.load_default()


def mix(c, t, k):
    """Blend colour c toward colour t by k."""
    return tuple(c[i] + (t[i] - c[i]) * k for i in range(3))


def _bayer(n=3):
    m = np.array([[0]], np.float32)
    for _ in range(n):
        m = np.block([[4 * m, 4 * m + 2], [4 * m + 3, 4 * m + 1]])
    return m / m.size


BAYER8 = _bayer()


def dither(arr):
    """8x8 ordered dither, then truncate to 8 bit."""
    h, w = arr.shape[:2]
    t = np.tile(BAYER8, (h // 8 + 1, w // 8 + 1))[:h, :w, None]
    return np.clip(arr + t, 0, 255).astype(np.uint8)


# ------------------------------------------------------------ the panel ----
def board(w, h):
    """The printed red field: very subtle vertical shading + rolled-rim band.

    Full bleed — no trapezoid here. Mid-panel sits at exactly #D91F2C.
    """
    W, H = w * S, h * S
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]

    # +6% at the top edge, -6% at the bottom, dead-on brand red at mid-panel
    shade = 1.06 - 0.12 * yy

    base = np.array(RED, np.float32)[None, None, :]
    img = base * shade[..., None]
    img = np.repeat(img, W, axis=1)

    # rolled rim: the top 10% prints a touch lighter, with a darker crease
    # hairline where the roll meets the body of the carton.
    rim_h = int(round(RIM_FRAC * H))
    lighter = np.array(mix(RED, (255, 255, 255), 0.13), np.float32)[None, None, :]
    img[:rim_h] = lighter * shade[:rim_h][..., None]

    crease = max(2, int(round(2.5 * S)))
    darker = np.array(mix(RED, (0, 0, 0), 0.20), np.float32)[None, None, :]
    img[rim_h:rim_h + crease] = darker * shade[rim_h:rim_h + crease][..., None]

    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def trapezoid_alpha(w, h):
    """Top edge full width, bottom edge BOTTOM_FRAC of it. Alpha only."""
    W, H = w * S, h * S
    inset = (W - W * BOTTOM_FRAC) / 2.0
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(
        [(0, 0), (W - 1, 0), (W - 1 - inset, H - 1), (inset, H - 1)], fill=255
    )
    # BOX = exact area average, so the cut edge is a clean coverage ramp
    # with none of the ringing a lanczos kernel would put there.
    return m.resize((w, h), Image.BOX)


# ------------------------------------------------------------- the print ---
def star_points(cx, cy, r_out, r_in, n=5):
    """A five-point star, one point straight up."""
    pts = []
    for i in range(n * 2):
        a = -math.pi / 2 + i * math.pi / n
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def front_print(w, h):
    """White one-colour print mask: the seal, then BURGERS beneath it."""
    W, H = w * S, h * S
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)

    cx = W / 2.0
    cy = 312 * S            # seal centre

    def disc(r, v):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=v)

    # seal: heavy outer ring, thin inset hairline ring, filled star
    disc(95 * S, 255)          # Ø190 overall
    disc(86 * S, 0)            # -> 9px ring
    disc(82 * S, 255)
    disc(79 * S, 0)            # -> 3px inset hairline
    d.polygon(star_points(cx, cy, 58 * S, 58 * S * 0.382), fill=255)

    # BURGERS — small tracked caps, letterspaced by hand (PIL has no tracking)
    word = "BURGERS"
    size = 49 * S
    track = 5.0 * S
    f = display_font(size)

    widths = [d.textlength(ch, font=f) for ch in word]
    total = sum(widths) + track * (len(word) - 1)
    x = cx - total / 2.0
    # anchor "ls" = left / baseline, so the cap band lands exactly where I want
    baseline = 473 * S
    for ch, cw in zip(word, widths):
        d.text((x, baseline), ch, font=f, fill=255, anchor="ls")
        x += cw + track

    return m.resize((w, h), Image.LANCZOS)


# ------------------------------------------------------------------ build --
def panel(w, h, printed):
    rgb = board(w, h)

    if printed:
        pm = front_print(w, h)
        arr = np.asarray(rgb.resize((w, h), Image.LANCZOS), np.float32)
        k = (np.asarray(pm, np.float32) / 255.0)[..., None]
        ink = np.array(BONE, np.float32)[None, None, :]
        arr = arr * (1.0 - k) + ink * k
    else:
        arr = np.asarray(rgb.resize((w, h), Image.LANCZOS), np.float32)

    # The vertical shading only travels ~25 levels over 620 rows, which is
    # exactly the range where straight rounding leaves visible stair-step
    # bands. An 8x8 ordered dither pushes each pixel to the neighbouring
    # level instead — invisible at print size, and being a repeating tile it
    # costs almost nothing in the PNG (random grain here triples the file).
    out = Image.fromarray(dither(arr), "RGB").convert("RGBA")
    out.putalpha(trapezoid_alpha(w, h))
    return out


def main():
    box = os.path.join(PUB, "box")
    os.makedirs(box, exist_ok=True)

    jobs = [("carton-front.png", 700, 620, True), ("carton-side.png", 420, 620, False)]
    for name, w, h, printed in jobs:
        p = os.path.join(box, name)
        panel(w, h, printed).save(p, "PNG", optimize=True)
        print(f"{name}  {w}x{h}  {os.path.getsize(p)} bytes")


if __name__ == "__main__":
    main()
