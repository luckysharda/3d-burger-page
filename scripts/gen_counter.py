"""
gen_counter.py — brushed stainless counter plate for the near-black page sections.

Builds public/textures/steel.jpg (1920x1080) procedurally:
  * a value ramp keyed from the upper left (hot spot ~24% across, ~10% down)
    that falls off steeply into near-black at the edges
  * anisotropic brushed grain: small noise arrays resized WIDE, so every feature
    is 1-3px tall and 40-300px long (isotropic noise would read as fabric)
  * a few long specular streaks riding the lit side of the plate
  * a darker band across the bottom third, as if the counter turns away

Stays deliberately dark: peak ~120/255, most of the frame under 45/255, warm
neutral rather than blue. Run: <venv>/bin/python scripts/gen_counter.py
"""
import os, random
import numpy as np
from PIL import Image

random.seed(7); np.random.seed(7)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public")

W, H = 1920, 1080
PEAK, AMB = 0.395, 0.072       # base ramp ceiling / ambient floor, 0..1
KNEE, CEIL = 0.30, 0.470       # soft highlight knee -> hard ceiling (~120/255)


def out(*p):
    q = os.path.join(PUB, *p)
    os.makedirs(os.path.dirname(q), exist_ok=True)
    return q


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def streak_noise(rows, cols, w=W, h=H, resample=Image.BICUBIC):
    """A tiny noise array resized WIDE — features end up long in x, thin in y."""
    g = np.random.rand(rows, cols).astype(np.float32)
    im = Image.fromarray((g * 255.0).astype(np.uint8)).resize((w, h), resample)
    return np.asarray(im, np.float32) / 255.0


def vsoft(a, k=0.22, passes=2):
    """Smooth along y only — keeps the brush lines long while killing aliasing."""
    for _ in range(passes):
        p = np.pad(a, ((1, 1), (0, 0)), mode="edge")
        a = (1.0 - 2.0 * k) * a + k * p[:-2] + k * p[2:]
    return a


def brushed(w=W, h=H):
    """Three scales of pure 1D streaking: long ribbons, brush lines, belt chatter."""
    ribbon = streak_noise(h // 3, 6, w, h)                   # ~3px x ~320px
    fine = streak_noise(h, 48, w, h)                         # ~1px x ~40px
    micro = streak_noise(h, 300, w, h, Image.BILINEAR)       # ~1px x ~6px

    g = 0.18 * ribbon + 0.50 * fine + 0.32 * micro
    g = vsoft(g, 0.24, 2)
    return (g - g.mean()) / (g.std() + 1e-6)


def soft_knee(v):
    """Linear below KNEE, exponentially approaching CEIL above it."""
    head = CEIL - KNEE
    hi = KNEE + head * (1.0 - np.exp(-np.maximum(v - KNEE, 0.0) / head))
    return np.where(v > KNEE, hi, v)


def counter(w=W, h=H):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = xx / w, yy / h

    # ---- base ramp: hard key from the upper left, steep falloff -------------
    dx = (u - 0.24) * 1.18
    dy = (v - 0.115) * 1.12
    r = np.sqrt(dx * dx + dy * dy)
    light = AMB + (PEAK - AMB) * np.exp(-1.65 * np.power(r / 0.50, 1.45))

    # a slow warp so the falloff is not a perfect ellipse
    light *= 0.96 + 0.08 * vsoft(streak_noise(7, 4, w, h), 0.25, 1)

    # ---- brushed grain, multiplied in so the shadows stay clean -------------
    g = brushed(w, h)
    val = light * (1.0 + 0.31 * g) + 0.014 * g * np.clip(light / PEAK, 0, 1)

    # ---- a few long specular streaks ---------------------------------------
    # (y centre, half-height px, x centre, x width, strength)
    for cy, sig, cx, ex, amp in [
        (0.132, 6.0, 0.26, 0.58, 0.150),
        (0.163, 1.6, 0.30, 0.70, 0.175),
        (0.244, 2.4, 0.34, 0.66, 0.135),
        (0.331, 9.0, 0.24, 0.46, 0.070),
        (0.386, 1.8, 0.33, 0.64, 0.115),
        (0.523, 2.6, 0.29, 0.54, 0.070),
    ]:
        prof = np.exp(-0.5 * ((yy - cy * h) / sig) ** 2)
        env = np.exp(-np.power(np.abs(u - cx) / ex, 2.4))
        val += amp * prof * env * (0.90 + 0.18 * (g * 0.5 + 0.5))

    # ---- the counter turns away across the bottom third ---------------------
    val *= 1.0 - 0.50 * smoothstep(0.648, 0.735, v)
    val += 0.062 * np.exp(-0.5 * ((v - 0.646) / 0.0055) ** 2) * (0.35 + 0.65 * np.clip(light / PEAK, 0, 1))

    # a whisper of wipe blotching, itself streaked along the brush direction
    val *= 0.975 + 0.05 * vsoft(streak_noise(14, 7, w, h), 0.25, 1)

    val = np.clip(soft_knee(val), 0.0, 1.0)

    # ---- warm-neutral steel, not blue --------------------------------------
    tint = np.array([1.000, 0.952, 0.878], np.float32)
    img = val[..., None] * 255.0 * tint
    img += np.random.uniform(-0.9, 0.9, img.shape).astype(np.float32)   # de-band
    return np.clip(img, 0, 255)


def main():
    arr = counter()
    lum = arr[..., 0] * 0.299 + arr[..., 1] * 0.587 + arr[..., 2] * 0.114
    print(f"max {lum.max():6.1f}  mean {lum.mean():6.1f}  p99 {np.percentile(lum,99):6.1f}"
          f"  under45 {(lum < 45).mean():.3f}  under25 {(lum < 25).mean():.3f}")
    p = out("textures", "steel.jpg")
    Image.fromarray(arr.astype(np.uint8), "RGB").save(p, quality=86, optimize=True)
    print(p, os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
