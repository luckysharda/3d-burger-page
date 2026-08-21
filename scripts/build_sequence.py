"""
build_sequence.py — turn the reference turntable film into the scrub sequence.

Input: the client's exploded-chicken-burger film (1440x1440, 24fps). Frames
0-124 are clean; the film bakes annotation labels in from ~frame 126, so the
selection stops before them.

Outputs (public/sequence):
  seq_000.webp .. seq_NNN.webp   registered alpha cutouts, ONE shared crop box
  still-exploded.webp            last clean frame, for The Stack
  still-assembled.webp           frame 0, packed into the combo box
  manifest.json                  frame count, aspect, callout coordinates

Registration is everything: every frame is cropped to the same union bbox
computed across the whole selection. Per-frame cropping would re-centre each
frame on its own content and the scrub would jitter.

Run: ASB_SEQ_SRC=<dir of f_%03d.jpg> .venv/bin/python scripts/build_sequence.py
"""
import glob, io, json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from rembg import remove, new_session

SRC = os.environ.get("ASB_SEQ_SRC", "")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "sequence")
os.makedirs(OUT, exist_ok=True)

FIRST, LAST, STEP = 0, 124, 2
TARGET_W = 760          # output width of the shared crop
QUALITY = 80
BUDGET = 2_400_000      # brief 6.3: <= 2.4MB for the whole sequence
# the source film carries a small watermark bottom-right; alpha there must be 0
WM = (1150, 1360, 1440, 1440)

sess = new_session("isnet-general-use")

def cut(path):
    im = Image.open(path).convert("RGB")
    out = remove(im, session=sess, post_process_mask=True)
    rgba = np.asarray(out.convert("RGBA")).astype(np.float32)
    al = rgba[..., 3:4] / 255.0
    bg = np.median(np.asarray(im).astype(np.float32).reshape(-1, 3)[
        np.asarray(out.convert("RGBA"))[..., 3].reshape(-1) < 8], axis=0)
    safe = np.maximum(al, 0.05)
    fg = np.clip((rgba[..., :3] - (1 - al) * bg) / safe, 0, 255)
    rgba[..., :3] = np.where(al > 0.985, rgba[..., :3], fg)
    res = Image.fromarray(rgba.astype(np.uint8), "RGBA")
    a = res.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    res.putalpha(a)
    # belt and braces: the watermark region is never part of the sandwich
    px = np.asarray(res).copy()
    px[WM[1]:WM[3], WM[0]:WM[2], 3] = 0
    return Image.fromarray(px, "RGBA")

def main():
    files = sorted(glob.glob(os.path.join(SRC, "f_*.jpg")))
    if not files:
        sys.exit(f"no frames in {SRC}")
    picks = files[FIRST:LAST + 1:STEP]
    print(f"cutting {len(picks)} frames…")
    cuts = [cut(p) for p in picks]

    # ---- one union bbox for the whole run --------------------------------
    l = min(c.getchannel("A").getbbox()[0] for c in cuts)
    t = min(c.getchannel("A").getbbox()[1] for c in cuts)
    r = max(c.getchannel("A").getbbox()[2] for c in cuts)
    b = max(c.getchannel("A").getbbox()[3] for c in cuts)
    pad = 10
    box = (max(0, l - pad), max(0, t - pad),
           min(cuts[0].width, r + pad), min(cuts[0].height, b + pad))
    bw, bh = box[2] - box[0], box[3] - box[1]
    print("union box", box, f"{bw}x{bh}")

    def encode(q):
        total, blobs = 0, []
        for c in cuts:
            f = c.crop(box)
            f = f.resize((TARGET_W, round(TARGET_W * bh / bw)), Image.LANCZOS)
            buf = io.BytesIO()
            f.save(buf, "WEBP", quality=q, method=6)
            blobs.append(buf.getvalue()); total += buf.tell()
        return total, blobs

    q = QUALITY
    total, blobs = encode(q)
    while total > BUDGET and q > 62:
        q -= 4
        total, blobs = encode(q)
    print(f"sequence: {len(blobs)} frames @ q{q} = {total/1e6:.2f}MB")

    for old in glob.glob(os.path.join(OUT, "seq_*.webp")):
        os.remove(old)
    for i, blob in enumerate(blobs):
        with open(os.path.join(OUT, f"seq_{i:03d}.webp"), "wb") as f:
            f.write(blob)

    # ---- stills ----------------------------------------------------------
    exploded = cuts[-1].crop(cuts[-1].getchannel("A").getbbox())
    exploded.thumbnail((900, 1400), Image.LANCZOS)
    exploded.save(os.path.join(OUT, "still-exploded.webp"), quality=88, method=6)

    assembled = cuts[0].crop(cuts[0].getchannel("A").getbbox())
    assembled.thumbnail((820, 820), Image.LANCZOS)
    assembled.save(os.path.join(OUT, "still-assembled.webp"), quality=86, method=6)

    # ---- callout coordinates off the exploded still ----------------------
    a = np.asarray(exploded.getchannel("A"))
    H, W = a.shape
    rows = (a > 24).sum(axis=1)
    bands, start = [], None
    for y, v in enumerate(rows):
        if v > 8 and start is None: start = y
        elif v <= 8 and start is not None:
            if y - start > 14: bands.append((start, y))
            start = None
    if start is not None: bands.append((start, H))
    callouts = []
    for s, e in bands:
        cols = (a[s:e] > 24).sum(axis=0)
        xs = np.nonzero(cols > 4)[0]
        callouts.append({
            "ny": round((s + e) / 2 / H, 4),
            "nxRight": round(xs.max() / W, 4),
        })
    manifest = {
        "frames": len(blobs),
        "aspect": round(TARGET_W / (TARGET_W * bh / bw), 4),
        "explodedAspect": round(exploded.width / exploded.height, 4),
        "assembledAspect": round(assembled.width / assembled.height, 4),
        "bands": callouts,
    }
    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(json.dumps(manifest, indent=2))

if __name__ == "__main__":
    main()
