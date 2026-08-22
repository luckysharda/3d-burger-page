"""
gen_og_thali.py — the share card for /special.

Run from the repo root; it overwrites public/og-thali.jpg every time, so it is
safe to re-run after the thali pipeline re-renders its stills:

    ./.venv/bin/python scripts/gen_og_thali.py

The card follows the home page's card (public/og-card.jpg) exactly: type on the
left, dish on the right, an orange rule between the logotype and the lines. Only
the dish and the logotype's face change, because the two cards are read side by
side in a feed.

FONTS. The page sets the logotype in Yellowtail and its headings in Anton, both
served by next/font. Neither is installed on macOS and this card is a raster
baked once, so it uses the closest system stand-ins and accepts the difference:

  logotype  Yellowtail  ->  Snell Roundhand Black (Apple Chancery as fallback)
  headings  Anton       ->  DIN Condensed Bold

Yellowtail is a brush script with an even, marker-like stroke; Snell is an
engraver's roundhand with high thick/thin contrast. They are not the same face
and this card is not a colour-accurate proof of the page — it is a thumbnail.

The logotype is set "Chaisto", not "CHAISTO": a roundhand's capitals are swash
forms and seven of them in a row do not read at thumbnail size. That is also how
the signboard sets it (see the --font-script note in app/layout.tsx); the Anton
wordmark in components/brand/Wordmark.tsx is the all-caps one.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC = 'public/thali/still-assembled.webp'
OUT = 'public/og-thali.jpg'
W, H = 1200, 630                 # the OG spec's 1.91:1
MAX_BYTES = 200_000

# Mirrors of styles/globals.css. Kept as named constants for the same reason the
# app uses tokens: if a token moves, there is one line here to move with it.
INK = (0x0B, 0x0B, 0x0C)         # --color-ink
BONE = (0xF5, 0xF3, 0xEE)        # --color-bone
ORANGE = (0xF0, 0x75, 0x1F)      # --color-orange
BONE_72 = tuple(round(b * 0.72 + i * 0.28) for b, i in zip(BONE, INK))  # --bone-72

# ── fonts ─────────────────────────────────────────────────────────────────────
# Each entry is a ladder: the first face that loads wins, so a Mac missing one of
# the supplemental faces still renders a card instead of raising.
SCRIPT_FACES = [
    ('/System/Library/Fonts/Supplemental/SnellRoundhand.ttc', 2),   # Black
    ('/System/Library/Fonts/Supplemental/SnellRoundhand.ttc', 1),   # Bold
    ('/System/Library/Fonts/Supplemental/Apple Chancery.ttf', 0),
]
DISPLAY_FACES = [
    ('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', 0),
    ('/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf', 0),
    ('/System/Library/Fonts/Supplemental/Impact.ttf', 0),
]


def face(ladder, size):
    for path, index in ladder:
        try:
            f = ImageFont.truetype(path, size, index=index)
            return f, f'{os.path.basename(path)}#{index} {f.getname()[1]}'
        except (OSError, ValueError):
            continue
    raise SystemExit(f'no usable face in {ladder}')


script, script_name = face(SCRIPT_FACES, 118)
line1, display_name = face(DISPLAY_FACES, 62)
line2, _ = face(DISPLAY_FACES, 62)
print(f'logotype {script_name}\nheadings {display_name}')

# ── ground: ink, plus one warm key behind the dish ────────────────────────────
# The glow is structural, not decoration. The platter is a dark teal and the
# ground is --color-ink; without a warm field behind it the plate's lower half
# disappears into the background and the dishes read as floating debris.
GX, GY = 880, 300                # centred on the dish, not on the canvas
yy, xx = np.mgrid[0:H, 0:W]

def lobe(rx, ry, falloff):
    d = np.hypot((xx - GX) / rx, (yy - GY) / ry)
    return np.clip(1.0 - d, 0.0, 1.0) ** falloff

key = lobe(360, 360, 2.0) * 1.00 + lobe(700, 620, 2.6) * 0.42
WARM = np.array([104.0, 44.0, 12.0])          # an ember, well short of --color-orange
bg = np.array(INK, np.float32) + WARM * key[..., None]

# a shallow vignette, so the type block sits on a flat field instead of a gradient
edge = np.clip(np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)), 0, 1)
bg *= (1 - 0.16 * edge ** 2.4)[..., None]
card = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8), 'RGB')

# ── the dish ──────────────────────────────────────────────────────────────────
# Cropped to its own alpha first. The still's frame is the union box across the
# whole turntable take, so it is sized for the EXPLODED pose: assembled, the
# thali fills 0.58 of that width and 0.66 of its height (the same numbers
# lib/thali.ts publishes as THALI_ASSEMBLED_RECT). Laying out against the frame
# would render the dish two-thirds the intended size inside a transparent border.
dish = Image.open(SRC).convert('RGBA')
dish = dish.crop(dish.getchannel('A').getbbox())
DISH_H = 540
dish = dish.resize((round(DISH_H * dish.width / dish.height), DISH_H), Image.LANCZOS)
card.paste(dish, (GX - dish.width // 2, GY + 15 - dish.height // 2), dish)

# ── type ──────────────────────────────────────────────────────────────────────
d = ImageDraw.Draw(card)
X = 88
RULE_W, RULE_H, GAP = 208, 4, 30      # 4px is the one radius/rule weight the guide allows

def draw(text, font, fill, top):
    """Place by the glyphs' own ink box, so a roundhand's swashes cannot clip."""
    l, t, r, b = d.textbbox((0, 0), text, font=font)
    d.text((X - l, top - t), text, font=font, fill=fill)
    return b - t

# Measured first, then centred as one block: the script's descender makes the
# logotype's ink box taller than its cap height, and eyeballing it leaves the
# whole column sitting low.
logo_h = d.textbbox((0, 0), 'Chaisto', font=script)[3] - d.textbbox((0, 0), 'Chaisto', font=script)[1]
l1_h = d.textbbox((0, 0), 'RAJASTHAN ON A PLATE', font=line1)[3] - d.textbbox((0, 0), 'RAJASTHAN ON A PLATE', font=line1)[1]
l2_h = d.textbbox((0, 0), 'BEJAD ROTI THALI', font=line2)[3] - d.textbbox((0, 0), 'BEJAD ROTI THALI', font=line2)[1]
block = logo_h + GAP + RULE_H + GAP + l1_h + 22 + l2_h
y = (H - block) / 2

y += draw('Chaisto', script, BONE, y) + GAP
d.rectangle([X, y, X + RULE_W, y + RULE_H - 1], fill=ORANGE)
y += RULE_H + GAP
y += draw('RAJASTHAN ON A PLATE', line1, BONE, y) + 22
draw('BEJAD ROTI THALI', line2, BONE_72, y)

# ── emit ──────────────────────────────────────────────────────────────────────
# Step the quality down rather than pick one: the payload is a hard budget and
# the dish's size changes whenever the pipeline re-renders its stills.
# No chroma subsampling: the budget affords it, and the two things this card
# cannot afford to smear are both chroma-only — the orange rule's edge and the
# warm glow's gradient.
for q in range(92, 39, -4):
    card.save(OUT, 'JPEG', quality=q, optimize=True, progressive=True, subsampling=0)
    if os.path.getsize(OUT) <= MAX_BYTES:
        break
else:
    raise SystemExit(f'{OUT} will not fit {MAX_BYTES} bytes')
print(f'wrote {OUT} {card.size} q={q} {os.path.getsize(OUT) / 1024:.0f} KB')
