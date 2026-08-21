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
REST_STEP = [168,74,104,140,64,172,174,0]

def fbm(w, h, octaves=6, base=4.0, persistence=0.55):
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0; f = base
    for _ in range(octaves):
        gh, gw = max(2, int(f)), max(2, int(f * w / h))
        g = np.random.rand(gh, gw).astype(np.float32)
        layer = np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((w,h), Image.BICUBIC), np.float32)/255.0
        acc += layer * amp; tot += amp; amp *= persistence; f *= 2.0
    return acc / tot

def wood(w, h):
    """Dark walnut, grain running horizontally, lit from upper-left."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    warp = fbm(w, h, 5, 3.0) * 90.0
    rings = np.sin((yy + warp) * 0.10 + np.sin(xx * 0.004) * 3.0)
    rings = (rings * 0.5 + 0.5) ** 2.2
    fine = fbm(w, h, 7, 40.0)
    v = 0.62 * rings + 0.38 * fine
    dark  = np.array([38, 25, 19], np.float32)
    light = np.array([86, 58, 40], np.float32)
    img = dark + (light - dark) * v[..., None]
    # key from upper-left, deep falloff
    fall = 1.0 - 0.55 * np.sqrt(((xx/w - 0.28)**2) * 1.1 + ((yy/h - 0.05)**2) * 1.4)
    img *= np.clip(fall, 0.25, 1.0)[..., None]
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

    # 4. hero plate: dark walnut table + parchment + the sandwich -----------
    HW, HH = 1800, 1500
    plate = wood(HW, HH)
    par = parchment(int(HW*0.74), int(HH*0.42)).convert("RGBA")
    # torn-ish parchment edge: soften the corners a touch
    m = Image.new("L", par.size, 0); ImageDraw.Draw(m).rectangle([0,0,par.width,par.height], fill=255)
    par.putalpha(m.filter(ImageFilter.GaussianBlur(1.2)))
    par = par.rotate(-1.4, resample=Image.BICUBIC, expand=True)
    px, py = (HW-par.width)//2, int(HH*0.44)
    plate.paste(drop_shadow(par, blur=26, spread=1.0, squash=1.0, alpha=0.5),
                (px-52, py-40), drop_shadow(par, blur=26, spread=1.0, squash=1.0, alpha=0.5))
    plate.paste(par, (px, py), par)
    bh = int(HH*0.78); bs = stack.resize((int(stack.width*bh/stack.height), bh), Image.LANCZOS)
    bx, by = (HW-bs.width)//2, int(HH*0.06)
    sh2 = drop_shadow(bs, blur=46, spread=1.05, squash=0.16, alpha=0.62)
    plate.paste(sh2, (bx-(sh2.width-bs.width)//2, by+bs.height-int(sh2.height*0.62)), sh2)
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
