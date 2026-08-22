"""
build_thali_sequence.py — stage 3: the turntable, rendered to a frame sequence.

The site scrubs image sequences, not live 3D (see components/scene/SequenceFlight),
so the thali's spin is baked here the same way the burger's was: registered alpha
frames on one shared crop, scrubbed by scroll.

The rig is a lazy susan seen from above. Because the plate was rectified to a
true top-down circle, a turntable is a rigid rotation: each dish keeps its own
orientation relative to the tray, so it both orbits the centre AND turns about
itself. The plate itself is left static — it is radially symmetric, so no one
can tell, and rotating it would drag its baked highlight around with it.

Separation is radial: every dish eases from where it sits to a common ring just
outside the rim, lifting slightly as it goes, with its cast shadow spreading and
fading underneath. A shared ring (rather than "push each one out by X") is what
makes the exploded pose read as a diagram instead of a scatter.

Frames are cropped to ONE union bounding box computed across the whole take.
Per-frame cropping would re-centre every frame on its own content and the scrub
would jitter — registration is the whole game.
"""
import json, math, os, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WORK, PUB = 'work', 'public/thali'
FRAMES = 60
SPIN_DEG = 72.0          # total turntable rotation across the take
K_CAM = 0.96             # vertical squash: a hint of camera tilt, not a full 3/4
RING = 0.92              # exploded radius, in plate radii
LIFT = 0.085             # rise toward camera at full separation, in plate radii
GROW = 0.10              # and the scale that rise implies
SS = 2                   # supersample factor

os.makedirs(PUB, exist_ok=True)
g = json.load(open(f'{WORK}/geometry.json'))
R = g['plate']['r']
PC = g['plate']['cx'], g['plate']['cy']
sprites = g['sprites']

# canvas: the ring plus the widest dish, with room to breathe
CAN = int(R * 3.3) * SS
C = CAN / 2
plate_img = Image.open(f'{WORK}/sprites/plate.png').convert('RGBA')
items = {}
for k, s in sprites.items():
    im = Image.open(f"{WORK}/sprites/{s['file']}").convert('RGBA')
    items[k] = {'img': im, 'r': s['r'], 'th': math.radians(s['theta'])}

# The two small chutney bowls sit on the rim already; the big dishes have
# further to travel. Staggering by start radius keeps the ring arriving as one.
ORDER = sorted(items, key=lambda k: items[k]['r'])
STAG = 0.14

# Exploded, the dishes land on evenly spaced spokes. They are already nearly
# evenly spread on the plate, so this costs each one at most ~17 degrees of
# travel, and it buys a ring a label can be hung off every time.
BY_ANGLE = sorted(items, key=lambda k: items[k]['th'])
STEP = 2 * math.pi / len(BY_ANGLE)
TH0 = items[BY_ANGLE[0]]['th']
for j, k in enumerate(BY_ANGLE):
    items[k]['th_end'] = TH0 + j * STEP

def ease(t):
    return t * t * (3 - 2 * t)

def sep_of(k, s):
    i = ORDER.index(k)
    t0 = i / max(1, len(ORDER) - 1) * STAG
    return ease(min(1.0, max(0.0, (s - t0) / (1 - STAG))))

def render(p):
    """one frame at scrub progress p in [0,1]"""
    phi = math.radians(SPIN_DEG * p)
    canvas = Image.new('RGBA', (CAN, CAN), (0, 0, 0, 0))

    pw = int(2 * R * SS * 1.01)
    pl = plate_img.resize((pw, max(1, int(pw * K_CAM))), Image.LANCZOS)
    canvas.alpha_composite(pl, (int(C - pl.width / 2), int(C - pl.height / 2)))

    shadows = Image.new('RGBA', (CAN, CAN), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadows)
    placed = []
    for k, it in items.items():
        s = sep_of(k, p)
        rr = (it['r'] + (RING - it['r']) * s) * R * SS
        th = it['th'] + (it['th_end'] - it['th']) * s + phi
        x = C + rr * math.cos(th)
        y = C + rr * math.sin(th) * K_CAM - LIFT * R * SS * s
        sc = 1 + GROW * s
        sp = it['img'].rotate(-math.degrees(phi), resample=Image.BICUBIC, expand=True)
        w = max(1, int(sp.width * sc * SS)); h = max(1, int(sp.height * sc * SS))
        sp = sp.resize((w, h), Image.LANCZOS)
        # contact shadow, spreading and softening as the dish rises
        sw, sh = w * (0.80 + 0.30 * s), h * (0.34 + 0.16 * s)
        sy = y + h * 0.30 + LIFT * R * SS * s * 0.75
        sd.ellipse([x - sw / 2, sy - sh / 2, x + sw / 2, sy + sh / 2],
                   fill=(0, 0, 0, int(120 * (1 - 0.55 * s))))
        placed.append((y, sp, int(x - w / 2), int(y - h / 2)))

    canvas.alpha_composite(shadows.filter(ImageFilter.GaussianBlur(9 * SS)))
    for _, sp, px, py in sorted(placed, key=lambda t: t[0]):   # painter's algorithm
        canvas.alpha_composite(sp, (px, py))
    return canvas

print(f'rendering {FRAMES} frames at {CAN}px (SS={SS})...')
raw = [render(i / (FRAMES - 1)) for i in range(FRAMES)]

# one shared crop for every frame
box = None
for im in raw:
    b = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]),
                                 max(box[2], b[2]), max(box[3], b[3]))
pad = 6 * SS
box = (max(0, box[0] - pad), max(0, box[1] - pad),
       min(CAN, box[2] + pad), min(CAN, box[3] + pad))
bw, bh = box[2] - box[0], box[3] - box[1]
TARGET_W = 860
out_h = max(1, round(TARGET_W * bh / bw))
print(f'union bbox {box} -> {bw}x{bh}, emitting {TARGET_W}x{out_h}')

total = 0
for i, im in enumerate(raw):
    f = im.crop(box).resize((TARGET_W, out_h), Image.LANCZOS)
    p = f'{PUB}/seq_{i:03d}.avif'
    f.save(p, quality=46)
    total += os.path.getsize(p)
print(f'sequence {total/1e6:.2f} MB')

raw[0].crop(box).resize((TARGET_W, out_h), Image.LANCZOS).save(f'{PUB}/still-assembled.webp', quality=88)
raw[-1].crop(box).resize((TARGET_W, out_h), Image.LANCZOS).save(f'{PUB}/still-exploded.webp', quality=88)

# ── where every dish ends up, read off the rendered exploded frame ────────────
# Callouts are measured, never guessed: the leader lines must point at the pixels
# the scrub actually paints.
anchors = {}
phi = math.radians(SPIN_DEG)
for k, it in items.items():
    rr = RING * R * SS
    th = it['th_end'] + phi
    x = C + rr * math.cos(th)
    y = C + rr * math.sin(th) * K_CAM - LIFT * R * SS
    sp = it['img'].rotate(-math.degrees(phi), expand=True)
    hw = sp.width * (1 + GROW) * SS / 2
    anchors[k] = {
        'nx': round((x - box[0]) / bw, 4),
        'ny': round((y - box[1]) / bh, 4),
        'nxRight': round((x + hw - box[0]) / bw, 4),
        'nxLeft': round((x - hw - box[0]) / bw, 4),
    }
    print(f"  {k:7s} anchor nx={anchors[k]['nx']:.3f} ny={anchors[k]['ny']:.3f}")

json.dump({'frames': FRAMES, 'aspect': round(bw / bh, 4),
           'spinDeg': SPIN_DEG, 'anchors': anchors},
          open(f'{PUB}/manifest.json', 'w'), indent=2)

sheet = Image.new('RGB', (6 * 210, 210), (12, 12, 14))
for j, i in enumerate([0, 12, 24, 36, 48, 59]):
    t = raw[i].crop(box).resize((200, max(1, round(200 * bh / bw))), Image.LANCZOS)
    bgc = Image.new('RGB', t.size, (12, 12, 14)); bgc.paste(t, (0, 0), t)
    sheet.paste(bgc, (j * 210 + 5, (210 - t.height) // 2))
sheet.save(f'{WORK}/contact-frames.png')
print('wrote manifest + contact sheet')
