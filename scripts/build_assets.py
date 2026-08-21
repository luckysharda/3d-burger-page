"""
build_assets.py — derives every image in /public from two inputs:
  1. one exploded-burger photograph (cut into eight alpha layers)
  2. a handful of CC0 stock food shots (see CREDITS.md)

Wood and parchment are generated procedurally rather than sourced, so the
hero plate has no licensing tail. Run: python scripts/build_assets.py
"""
import os, math, json, base64, io, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageChops

random.seed(7); np.random.seed(7)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRATCH = os.environ.get("ASB_SCRATCH", "")
PUB = os.path.join(ROOT, "public")
def out(*p): 
    q = os.path.join(PUB, *p); os.makedirs(os.path.dirname(q), exist_ok=True); return q

LAYER_NAMES = ["layer-01-top-bun","layer-02-cheese-a","layer-03-bacon","layer-04-onions",
               "layer-05-cheese-b","layer-06-patty-a","layer-07-patty-b","layer-08-bottom-bun"]
# rest steps must match lib/burger-layers.ts
REST_STEP = [168,74,104,128,52,138,100,0]

def fbm(w, h, octaves=6, base=4.0, persistence=0.55):
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0; f = base
    for _ in range(octaves):
        gh, gw = max(2, int(f)), max(2, int(f * w / h))
        g = np.random.rand(gh, gw).astype(np.float32)
        layer = np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((w,h), Image.BICUBIC), np.float32)/255.0
        acc += layer * amp; tot += amp; amp *= persistence; f *= 2.0
    return acc / tot

def anis_fbm(w, h, octaves=6, base=4.0, stretch=9.0, persistence=0.55):
    """fBm whose features are stretched along x — reads as grain, not fabric."""
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0; f = base
    for _ in range(octaves):
        gh = max(2, int(f * 2.0)); gw = max(2, int(f * 2.0 * (w / h) / stretch))
        g = np.random.rand(gh, gw).astype(np.float32)
        layer = np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((w,h), Image.BICUBIC), np.float32)/255.0
        acc += layer * amp; tot += amp; amp *= persistence; f *= 2.0
    return acc / tot

def wood(w, h, planks=5):
    """Dark walnut boards running left-to-right, keyed from the upper left."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    warp = anis_fbm(w, h, 4, 3.0, 6.0) * 34.0
    # long grain streaks along the board
    grain = anis_fbm(w, h, 7, 8.0, 5.0)
    fine  = anis_fbm(w, h, 6, 26.0, 4.0)
    rings = np.sin((yy + warp) * (planks * 6.0 * np.pi / h) * 2.0)
    rings = (rings * 0.5 + 0.5) ** 2.2
    v = 0.26 * rings + 0.52 * grain + 0.22 * fine

    dark  = np.array([26, 16, 11], np.float32)
    light = np.array([122, 80, 51], np.float32)
    img = dark + (light - dark) * v[..., None]

    # per-board tone variation + a dark seam between boards
    board = np.floor(yy / (h / planks))
    tone = 0.86 + 0.18 * ((board * 37 % 7) / 7.0)
    img *= tone[..., None]
    seam = np.abs(((yy % (h / planks)) / (h / planks)) - 0.0)
    img *= np.clip(0.42 + 3.4 * np.minimum(seam, 1 - seam), 0.42, 1.0)[..., None]

    # key from upper-left, deep falloff into the corners
    fall = 1.0 - 0.62 * np.sqrt(((xx/w - 0.26)**2) * 1.05 + ((yy/h - 0.0)**2) * 0.9)
    img *= np.clip(fall, 0.22, 1.06)[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def parchment(w, h):
    fib = fbm(w, h, 7, 26.0)
    blot = fbm(w, h, 4, 5.0)
    v = 0.80 + 0.13 * fib + 0.07 * blot
    base = np.array([252, 249, 243], np.float32)
    img = base * v[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def kraft(w, h):
    fib = fbm(w, h, 7, 30.0); blot = fbm(w, h, 4, 6.0)
    v = 0.74 + 0.18 * fib + 0.10 * blot
    img = np.array([206, 166, 116], np.float32) * v[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def find_coeffs(dest, src):
    """Coefficients for Image.transform(PERSPECTIVE) mapping src quad -> dest quad."""
    m = []
    for (dx, dy), (sx, sy) in zip(dest, src):
        m.append([dx, dy, 1, 0, 0, 0, -sx*dx, -sx*dy])
        m.append([0, 0, 0, dx, dy, 1, -sy*dx, -sy*dy])
    A = np.array(m, dtype=np.float64)
    B = np.array(src, dtype=np.float64).reshape(8)
    return np.linalg.lstsq(A, B, rcond=None)[0]

def warp_to_quad(img, dest_size, quad):
    """Warp the whole of `img` onto `quad` (tl, tr, br, bl) inside a dest canvas."""
    w, h = img.size
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    c = find_coeffs(quad, src)
    return img.transform(dest_size, Image.PERSPECTIVE, c, Image.BICUBIC)

def drop_shadow(rgba, blur=42, spread=1.12, squash=0.30, alpha=0.66):
    a = rgba.getchannel("A")
    w, h = a.size
    sh = a.resize((int(w*spread), max(2,int(h*squash))), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
    canvas = Image.new("L", (int(w*spread)+blur*4, sh.height+blur*4), 0)
    canvas.paste(sh, (blur*2, blur*2))
    canvas = canvas.filter(ImageFilter.GaussianBlur(blur*0.5))
    col = Image.new("RGBA", canvas.size, (0,0,0,0))
    col.putalpha(canvas.point(lambda v: int(v*alpha)))
    return col

# ---------------------------------------------------------------- burger stack
def assemble(layers, gap=0):
    """Stack the eight cut layers exactly as lib/burger-layers.ts describes."""
    W = max(l.width for l in layers) + 60
    total = sum(REST_STEP) + layers[-1].height + gap*7
    canvas = Image.new("RGBA", (W, total), (0,0,0,0))
    y = 0
    for i, l in enumerate(layers):
        canvas.alpha_composite(l, ((W - l.width)//2, y))
        y += REST_STEP[i] + gap
    return canvas.crop(canvas.getchannel("A").getbbox())

def save_pair(img, rel, quality=88):
    p = out(rel)
    if img.mode == "RGBA":
        img.save(p + ".png")
    img.save(p + ".webp", quality=quality, method=6)
    return p

def lqip(img, rel):
    t = img.convert("RGB").resize((20, max(1, int(20*img.height/img.width))), Image.LANCZOS)
    b = io.BytesIO(); t.save(b, "JPEG", quality=40)
    data = "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
    with open(out(rel) + "-blur.txt", "w") as f: f.write(data)
    return data

def cover(img, w, h):
    ar_src, ar_dst = img.width/img.height, w/h
    if ar_src > ar_dst:
        nw = int(img.height*ar_dst); img = img.crop(((img.width-nw)//2, 0, (img.width+nw)//2, img.height))
    else:
        nh = int(img.width/ar_dst); img = img.crop((0, int((img.height-nh)*0.42), img.width, int((img.height-nh)*0.42)+nh))
    return img.resize((w, h), Image.LANCZOS)

def main():
    src_layers = os.path.join(SCRATCH, "layers")
    layers = [Image.open(os.path.join(src_layers, f"{n}.png")).convert("RGBA") for n in LAYER_NAMES]

    # 1. layer cutouts ------------------------------------------------------
    for n, im in zip(LAYER_NAMES, layers):
        im.save(out("burger", n + ".png"))
        im.save(out("burger", n + ".webp"), quality=92, method=6)

    # 2. contact shadow -----------------------------------------------------
    s = 512; sh = Image.new("L", (s, s), 0); d = ImageDraw.Draw(sh)
    for r in range(s//2, 0, -1):
        v = int(255 * (1 - r/(s/2))**1.7)
        d.ellipse([s//2-r, s//2-r*0.55, s//2+r, s//2+r*0.55], fill=v)
    rgba = Image.new("RGBA", (s, s), (0,0,0,0)); rgba.putalpha(sh.filter(ImageFilter.GaussianBlur(14)))
    rgba.save(out("burger", "shadow-contact.png"))

    # 3. assembled stack ----------------------------------------------------
    stack = assemble(layers)
    stack.save(out("hero", "burger-stack.png"))
    stack.save(out("hero", "burger-stack.webp"), quality=92, method=6)

    # 4. hero plate: dark room, walnut table in perspective, parchment, sandwich
    HW, HH = 1800, 1500
    HORIZON = 615
    plate = Image.new("RGB", (HW, HH), (11, 11, 12))

    # back wall — near-black with a warm key bleeding in from the upper left
    yy, xx = np.mgrid[0:HORIZON, 0:HW].astype(np.float32)
    glow = np.clip(1.0 - np.sqrt(((xx/HW - 0.22)**2)*1.5 + ((yy/HORIZON - 0.0)**2)*1.1), 0, 1) ** 2.4
    wall = np.array([11, 11, 12], np.float32) + np.array([54, 34, 20], np.float32) * glow[..., None]
    wall += anis_fbm(HW, HORIZON, 5, 6.0, 3.0)[..., None] * 7.0
    plate.paste(Image.fromarray(np.clip(wall, 0, 255).astype(np.uint8)), (0, 0))

    # table — the wood is sampled from a wider swath at the far edge, so the grain
    # compresses towards the horizon and the surface reads as receding
    TH = HH - HORIZON
    board = wood(1800, 1000, planks=4)
    table = warp_to_quad(board, (HW, TH),
                         [(-0.42*HW, 0), (1.42*HW, 0), (HW, TH), (0, TH)])
    ta = np.asarray(table).astype(np.float32)
    depth = np.linspace(0.34, 1.0, TH, dtype=np.float32)[:, None, None] ** 0.8
    plate.paste(Image.fromarray(np.clip(ta * depth, 0, 255).astype(np.uint8)), (0, HORIZON))

    # parchment sheet lying on the table
    par = parchment(1500, 900).convert("RGBA")
    QUAD = [(392, 1074), (1454, 1074), (1656, 1436), (176, 1436)]
    sheet = warp_to_quad(par, (HW, HH), QUAD)
    # crinkle the sheet's outline a little so it is not a machined trapezoid
    edge = Image.new("L", par.size, 0)
    ed = ImageDraw.Draw(edge)
    pw, ph = par.size
    pts = []
    for i in range(80):
        t = i / 79.0
        pts.append((t * pw, 6 + math.sin(t * 11.0) * 5 + random.uniform(-3, 3)))
    for i in range(40):
        t = i / 39.0
        pts.append((pw - 6 + math.sin(t * 9.0) * 5, t * ph))
    for i in range(80):
        t = 1 - i / 79.0
        pts.append((t * pw, ph - 6 + math.sin(t * 13.0) * 5 + random.uniform(-3, 3)))
    for i in range(40):
        t = 1 - i / 39.0
        pts.append((6 + math.sin(t * 8.0) * 5, t * ph))
    ed.polygon(pts, fill=255)
    m = warp_to_quad(edge, (HW, HH), QUAD)
    sheet.putalpha(m.filter(ImageFilter.GaussianBlur(1.1)))
    sh_par = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    sh_par.putalpha(m.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v*0.62)))
    plate.paste(sh_par, (10, 22), sh_par)
    plate.paste(sheet, (0, 0), sheet)

    # the sandwich, sitting on the sheet
    stack_h = 1040
    bs = stack.resize((int(stack.width*stack_h/stack.height), stack_h), Image.LANCZOS)
    bx, by = (HW - bs.width)//2, 1302 - stack_h

    # tight contact shadow where the heel meets the paper
    cs = Image.new("L", (HW, HH), 0)
    ImageDraw.Draw(cs).ellipse(
        [bx + int(bs.width*0.03), 1246, bx + int(bs.width*0.97), 1352], fill=205)
    cs = cs.filter(ImageFilter.GaussianBlur(26))
    csr = Image.new("RGBA", (HW, HH), (14, 9, 6, 0)); csr.putalpha(cs)
    plate.paste(csr, (0, 0), csr)

    # broader ambient occlusion so the stack does not look pasted on
    ao = Image.new("L", (HW, HH), 0)
    ImageDraw.Draw(ao).ellipse(
        [bx - 150, 1208, bx + bs.width + 150, 1462], fill=132)
    ao = ao.filter(ImageFilter.GaussianBlur(70))
    aor = Image.new("RGBA", (HW, HH), (0, 0, 0, 0)); aor.putalpha(ao)
    plate.paste(aor, (0, 0), aor)

    plate.paste(bs, (bx, by), bs)

    plate = plate.convert("RGB")
    plate.save(out("hero", "hero-burger.jpg"), quality=88, optimize=True)
    plate.save(out("hero", "hero-burger.webp"), quality=86, method=6)
    lqip(plate, os.path.join("hero", "hero-burger"))

    # 5. textures for the combo box ----------------------------------------
    kraft(1024, 1024).save(out("textures", "kraft.jpg"), quality=86)
    wood(1600, 900).convert("RGB").save(out("textures", "wood.jpg"), quality=84)

    # 6. menu photography ---------------------------------------------------
    MENU = [("free-throw","burger-b"),("layup","burger-d"),("hook-shot","burger-a"),
            ("timeout-fries","fries-b"),("loaded-fries","fries-a"),("shakes","shake-a")]
    for slug, srcname in MENU:
        im = Image.open(os.path.join(SCRATCH, "stock", srcname + ".jpg")).convert("RGB")
        c = cover(im, 1600, 900)
        c.save(out("menu", slug + ".jpg"), quality=86, optimize=True)
        c.save(out("menu", slug + ".webp"), quality=82, method=6)
        lqip(c, os.path.join("menu", slug))
    print("assets built")

if __name__ == "__main__":
    main()
