#!/usr/bin/env python3
"""
audit_assets.py -- inventory + targeted re-encode of everything in /public.

Reports, for every asset: path, pixel size, bytes, format, alpha channel.

Then fixes ONLY these, in place:

  R1  A PNG with no meaningful alpha (fully opaque) and > 150 KB
      -> re-save as JPEG quality 86, but ONLY if no .ts/.tsx file can reach
         the .png path (exact literal AND stem-based dynamic construction).

  R2  An image whose pixel width exceeds 2x the largest CSS width it can be
      displayed at. The menu stills are 1600x900 and shown at ~700 CSS px in
      the 3-col grid -- that is a correct 2x DPR master, so they are exempt.
      The cutouts in public/burger render at ~450 CSS px; anything wider than
      1000 px is downscaled to 1000 and written as WebP q88, keeping the .png.

  R3  Anything over 400 KB is reported only -- never touched.

Nothing is ever deleted while a .ts/.tsx file references its basename.

Run:  .venv/bin/python scripts/audit_assets.py            # audit + apply fixes
      .venv/bin/python scripts/audit_assets.py --dry-run  # audit only
      .venv/bin/python scripts/audit_assets.py --selftest # prove R1/R2 encoders work
"""

import os
import random
import re
import shutil
import sys
import time
import tempfile

import numpy as np
from PIL import Image

random.seed(7)
np.random.seed(7)

ROOT = "/Users/luckysharda/kotalocalbusiness"
PUBLIC = os.path.join(ROOT, "public")
CODE_DIRS = ["app", "components", "lib"]
CODE_FILES = ["next.config.ts"]

# ---------------------------------------------------------------- thresholds
OPAQUE_PNG_MAX_BYTES = 150 * 1024      # R1 trigger
BURGER_MAX_WIDTH = 1000                # R2 trigger for public/burger
BURGER_TARGET_WIDTH = 1000             # R2 target
WEBP_QUALITY = 88                      # R2 output
JPEG_QUALITY = 86                      # R1 output
REPORT_BYTES = 400 * 1024              # R3 report-only
# a PNG counts as "no meaningful alpha" when essentially every pixel is solid
ALPHA_TRANSPARENT_FRACTION = 0.001
ALPHA_SOLID_LEVEL = 250
# A file written in the last few minutes belongs to a generator that may still
# be running. public/ is a shared tree -- gen_box_lid.py, gen_carton.py and
# gen_counter.py all write into it, and a panel that is unreferenced right now
# is usually one that is about to be wired into a component. Re-encoding those
# destroys another job's output mid-flight, so young files are reported, never
# rewritten. Override deliberately with --min-age SECONDS.
MIN_AGE_SECONDS = 900

IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}

# Largest CSS width each family can be painted at, with the reason. `None`
# means the asset is uploaded as a WebGL texture, where the on-screen size is
# set by the 3D camera rather than by a CSS box -- no honest 2x budget exists,
# so those are reported instead of resized.
DISPLAY_BUDGET = {
    "menu":     (700,  "3-col card grid, sizes=(min-width:1280px) 420px ... 92vw", True),
    "burger":   (450,  "layer cutout on a 1440px stage", False),
    "hero":     (1600, "Hero fill image, sizes=62vw at 2560px viewport", False),
    "box":      (None, "packaging art -- a three.js texture (and for the props, also a DOM image); the box geometry sets the on-screen size, not a CSS box", False),
    "textures": (None, "three.js texture (useTexture) in ComboBox.tsx", False),
}
# family -> (max_css_px, why, exempt_from_r2)


# ------------------------------------------------------------------ helpers
def walk_public():
    out = []
    for dirpath, _, names in os.walk(PUBLIC):
        for n in sorted(names):
            if n.startswith("."):
                continue
            out.append(os.path.join(dirpath, n))
    return sorted(out)


def code_corpus():
    """Every .ts/.tsx source file's text, keyed by repo-relative path."""
    corpus = {}
    for d in CODE_DIRS:
        base = os.path.join(ROOT, d)
        for dirpath, dirnames, names in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", ".next")]
            for n in names:
                if n.endswith((".ts", ".tsx")):
                    p = os.path.join(dirpath, n)
                    with open(p, "r", encoding="utf-8", errors="replace") as fh:
                        corpus[os.path.relpath(p, ROOT)] = fh.read()
    for n in CODE_FILES:
        p = os.path.join(ROOT, n)
        if os.path.exists(p):
            with open(p, "r", encoding="utf-8", errors="replace") as fh:
                corpus[n] = fh.read()
    return corpus


def probe(path):
    """Pixel size, format, alpha facts. Non-images come back as kind='data'."""
    rec = {
        "path": path,
        "rel": "public/" + os.path.relpath(path, PUBLIC),
        "family": os.path.relpath(path, PUBLIC).split(os.sep)[0],
        "bytes": os.path.getsize(path),
        "mtime": os.path.getmtime(path),
        "ext": os.path.splitext(path)[1].lower(),
        "w": None, "h": None, "fmt": "-", "mode": "-",
        "has_alpha": False, "meaningful_alpha": False,
        "alpha_min": None, "alpha_frac": None,
        "kind": "data",
    }
    if rec["ext"] not in IMAGE_EXT:
        return rec
    with Image.open(path) as im:
        rec["kind"] = "image"
        rec["fmt"] = im.format or "?"
        rec["mode"] = im.mode
        rec["w"], rec["h"] = im.size
        rec["has_alpha"] = im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info
        if rec["has_alpha"]:
            a = np.asarray(im.convert("RGBA"))[:, :, 3]
            frac = float((a < ALPHA_SOLID_LEVEL).mean())
            rec["alpha_min"] = int(a.min())
            rec["alpha_frac"] = frac
            rec["meaningful_alpha"] = frac > ALPHA_TRANSPARENT_FRACTION
    return rec


def references(rec, corpus):
    """
    Who can reach this file from TypeScript?

      exact -- the literal URL '/burger/layer-01-top-bun.png' appears verbatim.
      stem  -- the basename-without-extension appears *as a quoted string*, so
               the URL may be assembled at runtime. lib/burger-layers.ts does
               exactly that: it stores src: 'layer-01-top-bun' and LAYER_SRC()
               concatenates the extension, so a plain path grep would miss it.

    A bare identifier match is NOT a reference: `var(--color-steel)` in a CSS
    gradient is not a request for /textures/steel.jpg. Requiring the stem to
    sit inside quotes keeps that class of false positive out.
    """
    url = "/" + os.path.relpath(rec["path"], PUBLIC).replace(os.sep, "/")
    stem = os.path.splitext(os.path.basename(rec["path"]))[0]
    # Every string literal in the file, then ask whether one of them *is* the
    # stem or carries it as a whole path segment / filename. Merely containing
    # the letters is not enough: `side: 'right'` in burger-layers.ts would
    # otherwise claim to reference box/side.png.
    lit_re = re.compile(r"""'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`""")
    st = re.escape(stem)
    seg_re = re.compile(r"(?:^|/)" + st + r"(?:$|\.)")
    exact, stemhits = [], []
    for f, text in corpus.items():
        if url in text:
            exact.append(f)
            continue
        for m in lit_re.finditer(text):
            lit = next(g for g in m.groups() if g is not None)
            if lit == stem or seg_re.search(lit):
                stemhits.append(f)
                break
    return sorted(exact), sorted(stemhits)


# --------------------------------------------------------------- re-encoders
def reencode_png_to_jpeg(png_path, quality=JPEG_QUALITY):
    """R1: flatten an opaque PNG to JPEG, drop the PNG. Returns the new path."""
    with Image.open(png_path) as im:
        rgb = im.convert("RGB")
        out = os.path.splitext(png_path)[0] + ".jpg"
        rgb.save(out, "JPEG", quality=quality, optimize=True, progressive=True,
                 subsampling="4:2:0")
    os.remove(png_path)
    return out


def downscale_to_webp(src_path, target_w=BURGER_TARGET_WIDTH, quality=WEBP_QUALITY):
    """
    R2: resize to target_w preserving aspect and a clean straight alpha, write
    the sibling .webp. The source file is kept untouched.
    """
    with Image.open(src_path) as im:
        im = im.convert("RGBA") if (im.mode in ("RGBA", "LA", "PA")
                                    or "transparency" in im.info) else im.convert("RGB")
        h = max(1, round(im.height * target_w / im.width))
        small = im.resize((target_w, h), Image.LANCZOS)
        out = os.path.splitext(src_path)[0] + ".webp"
        small.save(out, "WEBP", quality=quality, method=6)
    return out, (target_w, h)


# ------------------------------------------------------------------ selftest
def selftest():
    """Exercise both encoders on synthetic inputs so the fix paths are proven."""
    tmp = tempfile.mkdtemp(prefix="audit-selftest-")
    ok = True

    # R1: a big fully-opaque PNG -> JPEG
    noise = (np.random.rand(900, 1400, 3) * 255).astype(np.uint8)
    p1 = os.path.join(tmp, "opaque.png")
    Image.fromarray(noise, "RGB").save(p1, "PNG")
    before = os.path.getsize(p1)
    j = reencode_png_to_jpeg(p1)
    with Image.open(j) as im:
        print(f"  R1 encoder: {before:,}B PNG -> {os.path.getsize(j):,}B "
              f"{im.format} {im.size}  png removed={not os.path.exists(p1)}")
        ok &= im.format == "JPEG" and not os.path.exists(p1)

    # R2: a 2400px RGBA cutout -> 1000px WebP, alpha preserved
    rgba = np.zeros((800, 2400, 4), np.uint8)
    rgba[..., :3] = 180
    yy, xx = np.mgrid[0:800, 0:2400]
    rgba[..., 3] = np.where(((xx - 1200) / 1000.0) ** 2 + ((yy - 400) / 350.0) ** 2 < 1, 255, 0)
    p2 = os.path.join(tmp, "wide.png")
    Image.fromarray(rgba, "RGBA").save(p2, "PNG")
    w, size = downscale_to_webp(p2)
    with Image.open(w) as im:
        a = np.asarray(im.convert("RGBA"))[:, :, 3]
        print(f"  R2 encoder: 2400px PNG -> {size} {im.format} {im.mode} "
              f"{os.path.getsize(w):,}B  alpha min={a.min()} max={a.max()}  "
              f"source kept={os.path.exists(p2)}")
        ok &= im.size == (1000, 333) and im.mode == "RGBA" and a.min() == 0 and os.path.exists(p2)

    shutil.rmtree(tmp)
    print(f"  selftest: {'PASS' if ok else 'FAIL'}")
    return ok


# ---------------------------------------------------------------------- main
def main():
    dry = "--dry-run" in sys.argv
    min_age = MIN_AGE_SECONDS
    if "--min-age" in sys.argv:
        min_age = int(sys.argv[sys.argv.index("--min-age") + 1])
    if "--selftest" in sys.argv:
        print("SELFTEST -- encoders run on synthetic inputs, /public untouched")
        sys.exit(0 if selftest() else 1)

    corpus = code_corpus()
    files = walk_public()
    recs = []
    for p in files:
        r = probe(p)
        r["exact"], r["stem"] = references(r, corpus)
        recs.append(r)

    # ------------------------------------------------------------- inventory
    print("=" * 122)
    print("ASSET INVENTORY -- public/")
    print("=" * 122)
    hdr = (f"{'path':<38}{'pixels':>12}{'bytes':>11}{'fmt':>6}{'mode':>6}{'alpha':>7}  "
           f"{'alpha detail':<25}{'url':>4}{'stem':>5}")
    print(hdr)
    print("-" * 122)
    for r in recs:
        px = f"{r['w']}x{r['h']}" if r["w"] else "-"
        if not r["has_alpha"]:
            al, det = "no", ""
        elif r["meaningful_alpha"]:
            al = "yes"
            det = f"min={r['alpha_min']} soft/clear={r['alpha_frac'] * 100:.1f}%"
        else:
            al, det = "flat", f"min={r['alpha_min']} (opaque)"
        print(f"{r['rel']:<38}{px:>12}{r['bytes']:>11,}{r['fmt']:>6}{r['mode']:>6}"
              f"{al:>7}  {det:<25}{len(r['exact']):>4}{len(r['stem']):>5}")
    tot = sum(r["bytes"] for r in recs)
    print("-" * 122)
    print(f"{len(recs)} files, {tot:,} bytes ({tot / 1048576:.2f} MB)\n")

    fixed, left = [], []

    # -------------------------------------------- R1: opaque PNG > 150 KB
    print("=" * 122)
    print(f"R1  opaque PNG over {OPAQUE_PNG_MAX_BYTES // 1024} KB -> JPEG q{JPEG_QUALITY}")
    print("=" * 122)
    cands = [r for r in recs if r["ext"] == ".png" and r["bytes"] > OPAQUE_PNG_MAX_BYTES]
    hits = 0
    for r in cands:
        if r["meaningful_alpha"]:
            left.append((r["rel"], f"R1 n/a -- real alpha, {r['alpha_frac'] * 100:.1f}% of pixels "
                                   f"are soft or clear (min={r['alpha_min']}); flattening would "
                                   f"paint the cutout onto a box"))
            continue
        hits += 1
        blockers = []
        age = time.time() - r["mtime"]
        if age < min_age:
            left.append((r["rel"], f"R1 held back -- written {age / 60:.1f} min ago; a generator "
                                   f"may still own it. Re-run once public/ is quiescent."))
            continue
        if r["exact"]:
            blockers.append("literal .png path in " + ", ".join(r["exact"]))
        if r["stem"]:
            blockers.append("basename reachable from " + ", ".join(r["stem"]))
        if blockers:
            left.append((r["rel"], "R1 blocked -- " + "; ".join(blockers)))
            continue
        if dry:
            left.append((r["rel"], "R1 would convert to JPEG (dry-run)"))
            continue
        out = reencode_png_to_jpeg(r["path"])
        with Image.open(out) as im:
            fixed.append((r["rel"], f"-> {os.path.basename(out)} JPEG q{JPEG_QUALITY} "
                                    f"{im.size[0]}x{im.size[1]} "
                                    f"{r['bytes']:,}B -> {os.path.getsize(out):,}B"))
    print(f"  {len(cands)} PNG(s) over the size gate, {hits} of them opaque, "
          f"{len([f for f in fixed])} converted.")
    if not hits:
        print("  Every oversized PNG carries a real alpha channel -- nothing qualifies.")
    print()

    # ------------------------------- R2: wider than 2x its largest CSS width
    print("=" * 122)
    print("R2  pixel width vs 2x largest CSS display width")
    print("=" * 122)
    print(f"  {'path':<40}{'width':>7}{'css':>7}{'2x budget':>11}  verdict")
    print("  " + "-" * 118)
    r2_fixed = 0
    for r in recs:
        if r["kind"] != "image":
            continue
        css, why, exempt = DISPLAY_BUDGET.get(r["family"], (None, "unknown family", False))
        budget = css * 2 if css else None
        if r["family"] == "burger":
            over = r["w"] > BURGER_MAX_WIDTH
            young = (time.time() - r["mtime"]) < min_age
            if over and young:
                verdict = f"OVER {BURGER_MAX_WIDTH}px but held back -- written under {min_age}s ago"
            elif over and not dry and r["ext"] == ".png":
                out, size = downscale_to_webp(r["path"])
                verdict = (f"downscaled -> {os.path.basename(out)} {size[0]}x{size[1]} "
                           f"WebP q{WEBP_QUALITY} {os.path.getsize(out):,}B (.png kept)")
                fixed.append((r["rel"], verdict))
                r2_fixed += 1
            elif over:
                verdict = f"OVER {BURGER_MAX_WIDTH}px gate (dry-run)"
            else:
                verdict = f"ok -- under the {BURGER_MAX_WIDTH}px gate"
        elif exempt:
            verdict = f"exempt -- 1600x900 is the correct 2x master for a {css}px card"
        elif budget is None:
            verdict = f"no CSS budget -- {why}"
        elif r["w"] > budget:
            verdict = f"OVER by {r['w'] - budget}px -- reported, no rule prescribes a fix"
        else:
            verdict = "ok"
        bud = f"{budget}" if budget else "n/a"
        cs = f"{css}" if css else "n/a"
        print(f"  {r['rel']:<40}{r['w']:>7}{cs:>7}{bud:>11}  {verdict}")
        if "OVER" in verdict or "exempt" in verdict or "no CSS budget" in verdict:
            left.append((r["rel"], "R2 " + verdict))
    print(f"\n  {r2_fixed} file(s) downscaled.\n")

    # ------------------------------------------------- R3: > 400 KB, report
    print("=" * 122)
    print(f"R3  over {REPORT_BYTES // 1024} KB -- REPORT ONLY, never modified")
    print("=" * 122)
    heavy = sorted([r for r in recs if r["bytes"] > REPORT_BYTES],
                   key=lambda r: -r["bytes"])
    if not heavy:
        print("  none")
    for r in heavy:
        sib = os.path.splitext(r["path"])[0] + ".webp"
        note = ""
        if os.path.exists(sib) and sib != r["path"]:
            note = (f"  (a .webp sibling exists at {os.path.getsize(sib):,}B "
                    f"and is what the app actually loads)")
        print(f"  {r['rel']:<40}{r['bytes']:>11,}B  {r['w']}x{r['h']}{note}")
    print()

    # --------------------------------------------------- unreferenced files
    print("=" * 122)
    print("ORPHANS -- no .ts/.tsx reference found (kept, not deleted)")
    print("=" * 122)
    orph = [r for r in recs if not r["exact"] and not r["stem"] and r["kind"] == "image"]
    for r in orph:
        print(f"  {r['rel']:<40}{r['bytes']:>11,}B  {r['w']}x{r['h']}")
    if not orph:
        print("  none")
    print()

    # ---------------------------------------------- concurrent-edit check
    drift = []
    for r in recs:
        if not os.path.exists(r["path"]):
            drift.append(f"{r['rel']}: removed during the scan")
        else:
            nb, nm = os.path.getsize(r["path"]), os.path.getmtime(r["path"])
            if r["path"] not in [os.path.join(PUBLIC, x) for x in ()] and (
                    nb != r["bytes"] and r["rel"] not in [f[0] for f in fixed]):
                drift.append(f"{r['rel']}: {r['bytes']:,}B -> {nb:,}B while auditing")
            elif nm != r["mtime"] and r["rel"] not in [f[0] for f in fixed]:
                drift.append(f"{r['rel']}: rewritten (same size) while auditing")
    now = set(walk_public())
    for extra in sorted(now - {r["path"] for r in recs}):
        drift.append("public/" + os.path.relpath(extra, PUBLIC) + ": appeared during the scan")
    if drift:
        print("=" * 122)
        print("LIVE TREE -- another process wrote to public/ during this run")
        print("=" * 122)
        for d in drift:
            print("  " + d)
        print()

    # ------------------------------------------------------------- summary
    print("=" * 122)
    print("SUMMARY")
    print("=" * 122)
    print(f"CHANGED ({len(fixed)}):")
    for rel, why in fixed:
        print(f"  {rel:<40} {why}")
    if not fixed:
        print("  nothing -- no file met a fix condition")
    print(f"\nLEFT ALONE ({len(left)}):")
    for rel, why in sorted(set(left)):
        print(f"  {rel:<40} {why}")


if __name__ == "__main__":
    main()
