"""
gen_drink.py — two procedural product cutouts for the ALL STAR BURGERS props:

  public/box/iced-coffee.png   620 x 1100  clear cold-cup, layered iced coffee
  public/box/sauce-cup.png     420 x  300  near-black dipping cup, red sauce

Everything is drawn with PIL primitives + numpy gradients at 3x and resolved
down with a premultiplied Lanczos pass, so the alpha edge stays clean (no halo).
Run: <venv>/bin/python scripts/gen_drink.py
"""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

random.seed(11); np.random.seed(11)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT  = os.path.join(ROOT, "public", "box")
os.makedirs(OUT, exist_ok=True)

S = 3  # supersample

# ------------------------------------------------------------------ palette
INK    = (0x0B, 0x0B, 0x0C)
CHAR   = (0x1F, 0x1F, 0x22)
RED    = (0xD9, 0x1F, 0x2C)
BONE   = (0xF5, 0xF3, 0xEE)
KRAFT  = (0xCD, 0xA4, 0x76)

def c(rgb):
    return np.array(rgb, np.float32) / 255.0

# ------------------------------------------------------------------ helpers
def mask_img(w, h):
    return Image.new("L", (w, h), 0)

def arr(m):
    return np.asarray(m, np.float32) / 255.0

def blur(m, r):
    return m.filter(ImageFilter.GaussianBlur(r * S))

def _box(a, r, axis):
    a = np.moveaxis(a, axis, 0)
    k = 2 * r + 1
    pad = np.pad(a, ((r, r),) + ((0, 0),) * (a.ndim - 1), mode="edge")
    cs = np.cumsum(pad, axis=0, dtype=np.float32)
    cs = np.concatenate([np.zeros((1,) + a.shape[1:], np.float32), cs], 0)
    return np.moveaxis((cs[k:] - cs[:-k]) / k, 0, axis)

def nblur(a, sigma):
    """gaussian-ish blur on a float array (three box passes)."""
    r = max(1, int(round(sigma * 1.13)))
    for _ in range(3):
        a = _box(a, r, 0); a = _box(a, r, 1)
    return a

def over(dst, rgb, a):
    """premultiplied source-over. dst (H,W,4) premultiplied, rgb (…,3), a (H,W)."""
    a3 = a[..., None]
    dst[..., :3] = rgb * a3 + dst[..., :3] * (1.0 - a3)
    dst[..., 3]  = a + dst[..., 3] * (1.0 - a)

def resolve(prem, size):
    """float premultiplied canvas -> clean RGBA at `size` (float Lanczos)."""
    chans = []
    for i in range(4):
        f = Image.fromarray(prem[..., i].astype(np.float32), mode="F")
        chans.append(np.asarray(f.resize(size, Image.LANCZOS), np.float32))
    p = np.stack(chans, -1)
    a = np.clip(p[..., 3:4], 0.0, 1.0)
    rgb = np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0.0)
    out = np.concatenate([np.clip(rgb, 0, 1), a], -1)
    q = (out * 255.0 + 0.5).astype(np.uint8)
    q[..., :3][q[..., 3] == 0] = 0          # keep fully clear pixels colourless
    return Image.fromarray(q, "RGBA")

def ramp(x, a, b):
    """smoothstep from 0 at a to 1 at b."""
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)

def band(x, lo, hi, feather):
    return ramp(x, lo - feather, lo) * (1.0 - ramp(x, hi, hi + feather))

def gradient(t, stops):
    """t (H,W) 0..1 -> rgb (H,W,3). stops = [(pos, (r,g,b)), ...] 0-255."""
    pos = np.array([s[0] for s in stops], np.float32)
    col = np.array([s[1] for s in stops], np.float32) / 255.0
    out = np.empty(t.shape + (3,), np.float32)
    for k in range(3):
        out[..., k] = np.interp(t, pos, col[:, k])
    return out

def erode_ring(m_arr, px):
    """soft ring hugging the inside of a mask (mask - eroded)."""
    img = Image.fromarray((m_arr * 255).astype(np.uint8), "L")
    b = arr(img.filter(ImageFilter.GaussianBlur(px * S)))
    inner = ramp(b, 0.62, 0.96)
    return np.clip(m_arr - inner, 0, 1)


# ==================================================================== CUP 1
def iced_coffee():
    W, H = 620, 1100
    WS, HS = W * S, H * S
    cx = 310.0

    # ---- geometry (final-pixel units) --------------------------------
    Y_DOME  = 152.0          # dome apex
    Y_FLTOP = 300.0          # lid flange top
    Y_FLBOT = 348.0
    HW_DOME = 254.0          # dome half-width where it meets the flange
    Y_TOP, Y_BOT = 348.0, 1014.0
    HW_TOP, HW_BOT = 250.0, 176.0
    RY_TOP, RY_BOT = 20.0, 24.0
    BULGE = 3.0
    WALL = 11.0              # wall thickness
    Y_LIQ = 458.0            # liquid surface

    def hw_of(y):
        t = np.clip((y - Y_TOP) / (Y_BOT - Y_TOP), 0.0, 1.0)
        return HW_TOP + (HW_BOT - HW_TOP) * t + BULGE * np.sin(np.pi * t)

    def P(x, y):
        return (x * S, y * S)

    # ---- masks --------------------------------------------------------
    def body_mask(inset=0.0, y0=Y_TOP, y1=Y_BOT, cap_top=True, cap_bot=True):
        m = mask_img(WS, HS); d = ImageDraw.Draw(m)
        L, R, N = [], [], 240
        for i in range(N + 1):
            y = y0 + (y1 - y0) * i / N
            w = hw_of(y) - inset
            L.append(P(cx - w, y)); R.append(P(cx + w, y))
        d.polygon(R + L[::-1], fill=255)
        if cap_top:
            w = hw_of(y0) - inset
            d.ellipse([P(cx - w, y0 - RY_TOP), P(cx + w, y0 + RY_TOP)], fill=255)
        if cap_bot:
            w = hw_of(y1) - inset
            ry = RY_BOT - inset * 0.25
            d.ellipse([P(cx - w, y1 - ry), P(cx + w, y1 + ry)], fill=255)
        return m

    body_m  = arr(body_mask())
    inner_m = arr(body_mask(inset=WALL))

    # dome
    dm = mask_img(WS, HS); d = ImageDraw.Draw(dm)
    dpts = []
    for i in range(161):
        t = i / 160.0
        ang = t * math.pi
        x = cx - HW_DOME * math.cos(ang)
        y = Y_FLTOP - (Y_FLTOP - Y_DOME) * math.sin(ang) ** 0.80
        dpts.append(P(x, y))
    d.polygon(dpts + [P(cx + HW_DOME, Y_FLTOP + 6), P(cx - HW_DOME, Y_FLTOP + 6)], fill=255)
    dome_m = arr(dm)

    # lid flange
    fm = mask_img(WS, HS); d = ImageDraw.Draw(fm)
    prof = [(300, 254), (305, 265), (318, 268), (330, 263), (340, 256), (348, 251)]
    right = [P(cx + w, y) for y, w in prof]
    left  = [P(cx - w, y) for y, w in prof]
    d.polygon(right + left[::-1], fill=255)
    flange_m = arr(fm)

    # ---- coordinate fields -------------------------------------------
    yy, xx = np.mgrid[0:HS, 0:WS].astype(np.float32)
    xf = xx / S; yf = yy / S
    hw  = hw_of(yf)
    u   = np.clip((xf - cx) / np.maximum(hw, 1.0), -1.4, 1.4)
    del xx, yy

    # cylinder lambert (light from upper-left-front)
    uc = np.clip(u, -1.0, 1.0)
    nz = np.sqrt(np.maximum(0.0, 1.0 - uc * uc))
    ndl = np.clip(-0.50 * uc + 0.866 * nz, 0.0, 1.0)

    canvas = np.zeros((HS, WS, 4), np.float32)

    # ---- 1. empty wall (above the liquid) ------------------------------
    over(canvas, np.broadcast_to(c(BONE), (HS, WS, 3)).copy(), body_m * (0.055 + 0.10 * ndl))

    # ---- 2. the drink ---------------------------------------------------
    liq_m = mask_img(WS, HS); d = ImageDraw.Draw(liq_m)
    d.rectangle([0, int(Y_LIQ * S), WS, HS], fill=255)
    wl = hw_of(Y_LIQ) - WALL
    d.ellipse([P(cx - wl, Y_LIQ - 13), P(cx + wl, Y_LIQ + 13)], fill=255)
    liquid = inner_m * arr(liq_m)

    t = np.clip((yf - Y_LIQ) / (Y_BOT - Y_LIQ), 0.0, 1.0)
    drink = gradient(t, [
        (0.000, (250, 240, 221)),   # milk foam directly under the cream
        (0.055, (243, 226, 197)),
        (0.085, (231, 200, 158)),
        (0.200, (216, 168, 112)),
        (0.340, (198, 137,  78)),
        (0.460, (170, 108,  56)),
        (0.540, (130,  74,  36)),
        (0.575, ( 72,  37,  17)),   # caramel -> espresso, kept tight
        (0.700, ( 50,  25,  11)),
        (0.880, ( 38,  19,   8)),
        (1.000, ( 30,  15,   7)),
    ])
    # milky marbling so the middle band is not a flat ramp
    swirl = (np.sin(yf * 0.048 + u * 1.7) * 0.5 + 0.5) * band(t, 0.03, 0.50, 0.13)
    swirl += (np.sin(yf * 0.021 - u * 2.4 + 1.3) * 0.5 + 0.5) * band(t, 0.06, 0.44, 0.10)
    drink = drink * (1.0 + 0.055 * swirl[..., None])

    shade = 0.44 + 0.72 * ndl
    shade += 0.34 * np.exp(-((np.abs(u) - 0.93) / 0.05) ** 2)           # rim light
    shade += 0.16 * np.exp(-((t - 0.566) / 0.010) ** 2)                 # layer interface catches light
    shade *= 1.0 - 0.14 * ramp(t, 0.88, 1.0)
    shade += 0.22 * ramp(t, 0.965, 1.0) * (1 - np.abs(u) ** 2)          # light through the base
    drink = np.clip(drink * shade[..., None], 0, 1)
    over(canvas, drink, liquid)

    # the liquid surface catches light
    surf = mask_img(WS, HS); d = ImageDraw.Draw(surf)
    d.ellipse([P(cx - wl, Y_LIQ - 12), P(cx + wl, Y_LIQ + 12)], fill=255)
    over(canvas, np.broadcast_to(c((255, 242, 219)), (HS, WS, 3)).copy(),
         arr(blur(surf, 2)) * inner_m * 0.5)

    # ---- 3. syrup drizzle down the inside of the wall --------------------
    dz = mask_img(WS, HS); d = ImageDraw.Draw(dz)
    for u0, y0, ln, wd in [(-0.90, 494, 320, 13), (-0.72, 506, 190, 10),
                           ( 0.70, 498, 240, 11), ( 0.90, 488, 350, 14),
                           ( 0.52, 512, 120,  8)]:
        pts, ph = [], random.uniform(0, 6.28)
        n = 34
        for i in range(n + 1):
            yv = y0 + ln * i / n
            wob = math.sin(ph + i * 0.5) * 0.035 + math.sin(ph * 2 + i * 0.19) * 0.022
            hwv = HW_TOP + (HW_BOT - HW_TOP) * (yv - Y_TOP) / (Y_BOT - Y_TOP) - WALL
            pts.append(P(cx + (u0 + wob) * hwv, yv))
        d.line(pts, fill=255, width=int(wd * S), joint="curve")
        d.ellipse([pts[-1][0] - wd * 0.62 * S, pts[-1][1] - wd * 0.4 * S,
                   pts[-1][0] + wd * 0.62 * S, pts[-1][1] + wd * 0.85 * S], fill=255)
    dz_a = arr(blur(dz, 3.4)) * liquid * (0.24 + 0.26 * (1.0 - ramp(t, 0.10, 0.60)))
    over(canvas, np.broadcast_to(c((58, 28, 11)), (HS, WS, 3)).copy(), dz_a)

    # ---- 4. straw (built now, composited around the lid) -----------------
    SP0 = np.array([294.0, 430.0]); SP1 = np.array([458.0, 42.0])
    sd = SP1 - SP0; slen = float(np.hypot(*sd)); sdir = sd / slen
    sper = np.array([-sdir[1], sdir[0]])
    SR = 15.0

    sm = mask_img(WS, HS); d = ImageDraw.Draw(sm)
    quad = [SP0 + sper * SR, SP1 + sper * SR, SP1 - sper * SR, SP0 - sper * SR]
    d.polygon([P(*q) for q in quad], fill=255)
    d.ellipse([P(SP1[0] - SR, SP1[1] - SR), P(SP1[0] + SR, SP1[1] + SR)], fill=255)
    straw_m = arr(sm)

    stm = mask_img(WS, HS); d = ImageDraw.Draw(stm)
    s = 14.0
    while s < slen:
        a0 = SP0 + sdir * s; a1 = SP0 + sdir * (s + 22.0)
        q = [a0 + sper * SR * 1.2, a1 + sper * SR * 1.2,
             a1 - sper * SR * 1.2, a0 - sper * SR * 1.2]
        d.polygon([P(*p) for p in q], fill=255)
        s += 48.0
    stripe = arr(stm) * straw_m

    v = np.clip(((xf - SP0[0]) * sper[0] + (yf - SP0[1]) * sper[1]) / SR, -1, 1)
    vnz = np.sqrt(np.maximum(0.0, 1.0 - v * v))
    vnd = np.clip(-0.55 * v + 0.83 * vnz, 0.0, 1.0)
    sshade = (0.38 + 0.84 * vnd)[..., None]
    straw_rgb = np.clip((c(RED) * (1 - stripe[..., None]) + c(BONE) * stripe[..., None]) * sshade, 0, 1)
    tip = np.exp(-(((xf - SP1[0] + 1) ** 2 + (yf - SP1[1] + 2) ** 2) / (2 * 7.0 ** 2)))
    straw_rgb = np.clip(straw_rgb * (1 - 0.75 * tip[..., None]), 0, 1)

    split = ramp(yf, 178.0, 198.0)                  # 1 = below the lid skin
    over(canvas, straw_rgb, straw_m * split * 0.92)

    # ---- 5. whipped cream: blobs walked up a shrinking helix -------------
    BX0, BX1, BY0, BY1 = 55, 565, 145, 500
    bw, bh = (BX1 - BX0) * S, (BY1 - BY0) * S
    by, bx = np.mgrid[0:bh, 0:bw].astype(np.float32)
    bx = bx / S + BX0; by = by / S + BY0

    VOID = -1.0e6
    hgt = np.full((bh, bw), VOID, np.float32)

    def lobe(bxc, byc, r, squash, z):
        dd = ((bx - bxc) / r) ** 2 + ((by - byc) / (r * squash)) ** 2
        inside = dd <= 1.0
        bump = np.sqrt(np.maximum(0.0, 1.0 - dd)) * r * 0.92 + z
        return np.where(inside, bump, VOID)

    # solid core: a half-ellipsoid mound so the pile never reads as hollow
    CA, CB, CYB = 172.0, 274.0, 466.0

    def core_at(px, py):
        return (16.0 + 50.0 * np.sqrt(np.clip(1.0 - ((px - cx) / CA) ** 2, 0, 1))
                + 24.0 * np.clip((CYB - py) / CB, 0, 1))

    cyw = CYB + 11.0 * np.sin(bx * 0.049) + 6.0 * np.sin(bx * 0.019 + 1.1)
    q = ((bx - cx) / CA) ** 2 + np.clip((by - CYB) / CB, -1.0, 0.0) ** 2
    hgt = np.maximum(hgt, np.where((q <= 1.0) & (by <= cyw), core_at(bx, by), VOID))

    # two out-of-phase helices of lobes scalloping the surface
    for N, phase, ringk, rk, rise in ((64, 0.9, 158.0, 52.0, 282.0),
                                     (40, 3.3, 112.0, 40.0, 268.0),
                                     (26, 1.9,  62.0, 31.0, 246.0)):
        for k in range(N):
            tk = k / (N - 1.0)
            ang = phase - tk * 2 * math.pi * 2.7
            ring = ringk * (1.0 - tk) ** 0.55 + 7.0
            bxc = cx + math.cos(ang) * ring + random.uniform(-5, 5)
            byc = 456.0 - rise * tk ** 0.95 + math.sin(ang) * 10.0 + random.uniform(-4, 4)
            r   = (rk - rk * 0.44 * tk) * random.uniform(0.88, 1.12)
            z = float(core_at(np.float32(bxc), np.float32(byc))) \
                - r * 0.56 + 10.0 * math.sin(ang) + 16.0 * tk
            hgt = np.maximum(hgt, lobe(bxc, byc, r, 0.86, z))
    # front lobes settling over the drink
    for bxc, byc, r in [(cx - 178, 452, 44), (cx + 178, 458, 42), (cx - 120, 472, 42),
                        (cx + 116, 476, 40), (cx + 2, 486, 44), (cx - 58, 480, 38),
                        (cx + 60, 482, 38), (cx - 152, 470, 34), (cx + 148, 468, 34)]:
        r = r * random.uniform(0.9, 1.1)
        z = float(core_at(np.float32(bxc), np.float32(CYB))) - r * 0.60 - 8.0
        hgt = np.maximum(hgt, lobe(bxc + random.uniform(-4, 4), byc + random.uniform(-3, 3),
                                   r, 0.84, z))

    cream_a_local = (hgt > VOID * 0.5).astype(np.float32)
    hgt = np.maximum(hgt, 0.0) * cream_a_local
    hs = nblur(hgt, 2.7 * S)
    gy, gx = np.gradient(hs, 1.0 / S)
    nx, ny, nz2 = -gx, -gy, np.ones_like(gx) * 3.1
    nl = np.sqrt(nx * nx + ny * ny + nz2 * nz2)
    nx, ny, nz2 = nx / nl, ny / nl, nz2 / nl
    L = np.array([-0.42, -0.56, 0.71], np.float32); L /= np.linalg.norm(L)
    dif = np.clip(nx * L[0] + ny * L[1] + nz2 * L[2], 0, 1)
    Hv = np.array([-0.22, -0.34, 0.91], np.float32); Hv /= np.linalg.norm(Hv)
    spc = np.clip(nx * Hv[0] + ny * Hv[1] + nz2 * Hv[2], 0, 1) ** 30

    ao = 0.58 + 0.42 * np.clip((hs - 4.0) / 52.0, 0, 1)
    ao *= 0.80 + 0.20 * np.clip((by - 200.0) / 260.0, 0, 1)
    sh = np.clip((0.10 + 1.02 * dif) * ao, 0, 1.25)
    cream_rgb = (c((176, 160, 134)) + (c((254, 252, 248)) - c((176, 160, 134))) * sh[..., None])
    cream_rgb = np.clip(cream_rgb + spc[..., None] * 0.26, 0, 1)

    cl = np.zeros((HS, WS, 3), np.float32)
    ca = np.zeros((HS, WS), np.float32)
    cl[BY0 * S:BY1 * S, BX0 * S:BX1 * S] = cream_rgb
    ca[BY0 * S:BY1 * S, BX0 * S:BX1 * S] = cream_a_local
    ca *= np.clip(np.maximum(inner_m, np.where(yf < Y_FLBOT, dome_m, 0.0)), 0, 1)
    csh = arr(blur(Image.fromarray((ca * 255).astype(np.uint8), "L"), 7.0))
    csh = np.clip(csh - ca, 0, 1) * liquid * 0.55
    over(canvas, np.broadcast_to(c((74, 44, 22)), (HS, WS, 3)).copy(), csh)
    over(canvas, cl, ca)
    del cl, hgt, hs, gx, gy, nx, ny, nz2, cream_rgb, bx, by, csh

    # ---- 6. clear wall: film, refraction edge, specular streaks ----------
    wa = np.zeros((HS, WS), np.float32)
    wa += 0.075
    wa += 0.60 * np.exp(-((np.abs(u) - 0.945) / 0.040) ** 2)            # thick-edge refraction
    fy = band(yf, 366.0, 996.0, 26.0)
    wa += (0.34 * np.exp(-((u + 0.56) / 0.120) ** 2)
           + 0.17 * np.exp(-((u + 0.31) / 0.042) ** 2)
           + 0.24 * np.exp(-((u - 0.79) / 0.052) ** 2)) * fy
    for yr, aa in ((372, 0.18), (388, 0.14), (958, 0.16)):
        wa += aa * np.exp(-((yf - yr) / 2.6) ** 2)
    wa += 0.40 * np.exp(-((yf - 1006) / 6.0) ** 2) * (1 - np.abs(u) ** 3)   # base bead
    over(canvas, np.broadcast_to(c(BONE), (HS, WS, 3)).copy(), np.clip(wa * body_m, 0, 0.95))

    dk = body_m * (0.30 * np.exp(-((np.abs(u) - 1.0) / 0.022) ** 2))
    dk += body_m * 0.30 * np.exp(-((yf - 986) / 6.0) ** 2)
    over(canvas, np.broadcast_to(c((24, 24, 28)), (HS, WS, 3)).copy(), np.clip(dk, 0, 0.6))

    # ---- 7. lid flange ---------------------------------------------------
    fa = flange_m * (0.34 + 0.32 * ndl)
    fa += flange_m * 0.60 * np.exp(-((yf - 304) / 2.4) ** 2)
    fa += flange_m * 0.32 * np.exp(-((yf - 336) / 3.0) ** 2)
    over(canvas, np.broadcast_to(c(BONE), (HS, WS, 3)).copy(), np.clip(fa, 0, 0.95))
    over(canvas, np.broadcast_to(c((30, 28, 32)), (HS, WS, 3)).copy(),
         flange_m * 0.42 * np.exp(-((yf - 345) / 2.6) ** 2))

    # ---- 8. dome ---------------------------------------------------------
    dx_ = xf - cx; dy_ = yf - Y_FLTOP
    dl = np.maximum(np.hypot(dx_, dy_), 1.0)
    ul = np.clip(-(0.55 * dx_ / dl + 0.83 * dy_ / dl), 0, 1)
    ring = erode_ring(dome_m, 5.0)
    ring = arr(Image.fromarray((ring * 255).astype(np.uint8), "L")
               .filter(ImageFilter.GaussianBlur(1.5 * S)))
    da = dome_m * 0.085
    da += ring * (0.26 + 0.62 * ul)
    da += dome_m * 0.26 * np.exp(-(((xf - 214) / 24.0) ** 2 + ((yf - 232) / 42.0) ** 2))
    da += dome_m * 0.16 * np.exp(-(((xf - 248) / 10.0) ** 2 + ((yf - 248) / 36.0) ** 2))
    da += dome_m * 0.12 * np.exp(-(((xf - 396) / 13.0) ** 2 + ((yf - 240) / 30.0) ** 2))
    over(canvas, np.broadcast_to(c(BONE), (HS, WS, 3)).copy(), np.clip(da, 0, 0.9))
    edge = arr(Image.fromarray((erode_ring(dome_m, 1.7) * 255).astype(np.uint8), "L")
               .filter(ImageFilter.GaussianBlur(0.7 * S)))
    over(canvas, np.broadcast_to(c((36, 36, 40)), (HS, WS, 3)).copy(), edge * 0.24 * dome_m)

    # ---- 9. straw, outside the lid ---------------------------------------
    over(canvas, straw_rgb, straw_m * (1.0 - split))

    img = resolve(canvas, (W, H))
    p = os.path.join(OUT, "iced-coffee.png")
    img.save(p, "PNG", optimize=True)
    return p, img.size


# ==================================================================== CUP 2
def sauce_cup():
    W, H = 420, 300
    WS, HS = W * S, H * S
    cx = 210.0
    CY, RX, RY = 100.0, 158.0, 50.0        # rim ellipse
    Y_BASE, RX_B, RY_B = 230.0, 133.0, 27.0
    RIMW = 19.0

    def P(x, y):
        return (x * S, y * S)

    def hw_of(y):
        t = np.clip((y - CY) / (Y_BASE - CY), 0.0, 1.0)
        w = RX + (RX_B - RX) * (t ** 1.06)
        return w - 3.0 * ramp(y, CY, CY + 16.0) * (1.0 - ramp(y, CY + 16.0, CY + 34.0))

    bm = mask_img(WS, HS); d = ImageDraw.Draw(bm)
    L, R, N = [], [], 220
    for i in range(N + 1):
        y = CY + (Y_BASE - CY) * i / N
        w = float(hw_of(np.float32(y)))
        L.append(P(cx - w, y)); R.append(P(cx + w, y))
    d.polygon(R + L[::-1], fill=255)
    d.ellipse([P(cx - RX, CY - RY), P(cx + RX, CY + RY)], fill=255)
    d.ellipse([P(cx - RX_B, Y_BASE - RY_B), P(cx + RX_B, Y_BASE + RY_B)], fill=255)
    body_m = arr(bm)

    SCX, SCY, SRX, SRY = cx, CY + 6.0, RX - RIMW, RY - RIMW * 0.62
    sm = mask_img(WS, HS); d = ImageDraw.Draw(sm)
    d.ellipse([P(SCX - SRX, SCY - SRY), P(SCX + SRX, SCY + SRY)], fill=255)
    sauce_m = arr(sm)

    rem = mask_img(WS, HS); d = ImageDraw.Draw(rem)
    d.ellipse([P(cx - RX, CY - RY), P(cx + RX, CY + RY)], fill=255)
    rim_e = arr(rem)

    yy, xx = np.mgrid[0:HS, 0:WS].astype(np.float32)
    xf = xx / S; yf = yy / S
    del xx, yy
    hw = hw_of(yf)
    u = np.clip((xf - cx) / np.maximum(hw, 1.0), -1.0, 1.0)
    nz = np.sqrt(np.maximum(0.0, 1.0 - u * u))
    ndl = np.clip(-0.50 * u + 0.866 * nz, 0.0, 1.0)

    canvas = np.zeros((HS, WS, 4), np.float32)

    # ---- cup body --------------------------------------------------------
    vt = np.clip((yf - CY) / (Y_BASE + RY_B - CY), 0, 1)
    shade = 0.70 + 0.78 * ndl
    shade *= 1.0 - 0.26 * ramp(vt, 0.40, 1.02)
    shade += 0.42 * np.exp(-((u + 0.52) / 0.16) ** 2) * (0.35 + 0.65 * ramp(vt, 0.05, 0.5))
    shade += 0.34 * np.exp(-((u - 0.80) / 0.07) ** 2)
    shade -= 0.30 * np.exp(-((yf - CY - 20.0) / 7.0) ** 2)          # shadow under the lip
    shade += 0.70 * np.exp(-((yf - (Y_BASE + RY_B - 4)) / 4.0) ** 2) * (1 - np.abs(u) ** 2)
    shade += 0.34 * np.exp(-((np.abs(u) - 0.97) / 0.028) ** 2) * ramp(yf, CY + 12, CY + 40)
    flute = 0.085 * np.cos(np.arcsin(np.clip(u, -0.999, 0.999)) * 9.0) * ndl
    base = np.clip(c(CHAR)[None, None, :] * (shade + flute)[..., None], 0, 1)
    over(canvas, base, body_m)

    # rim top face: the annulus reads a step lighter than the outside wall
    ang = np.arctan2((yf - CY) / RY, (xf - cx) / RX)
    ulw = np.clip(-(0.58 * np.cos(ang) + 0.81 * np.sin(ang)), 0, 1) ** 1.25
    annulus = np.clip(rim_e - sauce_m, 0, 1)
    face = np.clip(c(CHAR)[None, None, :] * (1.02 + 0.85 * ulw + 0.25 * ndl)[..., None], 0, 1)
    over(canvas, face, annulus * 0.96)

    # ---- red sauce -------------------------------------------------------
    rd = np.sqrt(((xf - SCX) / SRX) ** 2 + ((yf - SCY) / SRY) ** 2)
    tone = 0.99 - 0.30 * ramp(rd, 0.34, 1.00)
    tone += 0.035 * ((yf - SCY) / SRY)                       # near edge catches more light
    tone += 0.025 * np.cos(rd * 5.0 + xf * 0.02)
    sauce = np.clip(c(RED)[None, None, :] * tone[..., None], 0, 1)
    over(canvas, sauce, sauce_m)

    # occlusion crescent: the near rim shadowing the far edge of the pool
    upper = np.clip(-(yf - SCY) / SRY, 0, 1)
    cres = sauce_m * ramp(rd, 0.34, 1.0) * (upper ** 1.15) * 0.92
    cres += sauce_m * ramp(rd, 0.80, 1.02) * 0.45
    cres = arr(Image.fromarray((np.clip(cres, 0, 1) * 255).astype(np.uint8), "L")
               .filter(ImageFilter.GaussianBlur(2.2 * S)))
    over(canvas, np.broadcast_to(c((62, 9, 15)), (HS, WS, 3)).copy(), cres * sauce_m)

    # specular
    sp = 0.20 * np.exp(-(((xf - (cx - 58)) / 30.0) ** 2 + ((yf - (SCY - 14)) / 8.0) ** 2))
    sp += 0.58 * np.exp(-(((xf - (cx - 64)) / 15.0) ** 2 + ((yf - (SCY - 16)) / 4.0) ** 2))
    sp += 0.14 * np.exp(-(((xf - (cx + 52)) / 20.0) ** 2 + ((yf - (SCY + 15)) / 5.0) ** 2))
    over(canvas, np.broadcast_to(c((255, 226, 218)), (HS, WS, 3)).copy(),
         np.clip(sp, 0, 0.66) * sauce_m)

    # ---- rim highlight, upper-left ---------------------------------------
    rim = np.clip(body_m - sauce_m, 0, 1)
    ring = erode_ring(body_m, 2.4)
    hl = arr(Image.fromarray((np.clip(ring * (0.06 + 0.94 * ulw), 0, 1) * 255).astype(np.uint8), "L")
             .filter(ImageFilter.GaussianBlur(0.9 * S)))
    over(canvas, np.broadcast_to(c((178, 178, 190)), (HS, WS, 3)).copy(), hl * body_m)

    # inner lip: thin light line where the rim turns down into the cup
    lipw = np.clip((0.52 * np.cos(ang) + 0.82 * np.sin(ang)), 0, 1)
    lip = arr(Image.fromarray((np.clip(erode_ring(sauce_m, 2.0) * (0.12 + 0.9 * lipw), 0, 1) * 255)
                              .astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.8 * S)))
    over(canvas, np.broadcast_to(c((104, 104, 112)), (HS, WS, 3)).copy(), lip * 0.8 * rim)

    img = resolve(canvas, (W, H))
    p = os.path.join(OUT, "sauce-cup.png")
    img.save(p, "PNG", optimize=True)
    return p, img.size


if __name__ == "__main__":
    for fn in (iced_coffee, sauce_cup):
        p, size = fn()
        print("%-46s %sx%s  %d bytes" % (p, size[0], size[1], os.path.getsize(p)))
