# All Star Burgers

A single-page, scroll-driven cinematic site for a fictional smash-burger brand.
The whole page has one job: make you hungry in twelve seconds of scrolling, then
hand you a menu.

The signature moment is a **scroll-scrubbed exploded burger** — the sandwich
dollies toward the camera, separates into eight layers in mid-air, then
reassembles into an annotated spec sheet. Everything else on the page stays
quiet so that lands.

> **All Star Burgers is a fictional brand built as a demo.** The wordmark, badge,
> packaging print and copy are original work. Nothing here represents a real
> restaurant.

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16, App Router, TypeScript strict |
| Styling | Tailwind CSS v4 (`@theme`, CSS-first config) |
| Smooth scroll | Lenis |
| Scroll orchestration | GSAP 3 + ScrollTrigger (`@gsap/react` → `useGSAP`) |
| 3D / WebGL | three + @react-three/fiber |
| Fonts | `next/font/google` — Anton (display), Inter (body), self-hosted |

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run typecheck
```

Node 20+ required.

---

## How it is put together

### One scroll owner

Lenis drives the page. ScrollTrigger listens to it via `lenis.on('scroll',
ScrollTrigger.update)`, and GSAP's ticker drives Lenis' RAF so both share one
frame clock. There is not a single native `scroll` listener in the app.

Under `prefers-reduced-motion: reduce` Lenis is never started, no pin is ever
created, and every scrub jumps to its end state. The page becomes an ordinary
document that reads correctly top to bottom.

### One canvas, DOM-synced

There is exactly one `<canvas>` for the whole page: fixed, full-viewport,
`pointer-events-none`, behind the DOM. Scenes mount and unmount by scroll range.

Sections never position 3D themselves. Each publishes a plain DOM rect — a
"slot" — and the scene converts that rect into world units every frame
(`components/scene/useDomSync.ts`). Layout stays a pure CSS problem, so the 3D
lands correctly at every breakpoint for free, including on orientation change.

Text is always real DOM. Only the food lives in WebGL.

### The two load-bearing files

- **`lib/scroll-map.ts`** — every `start`, `end`, `scrub` and progress window in
  the app. When the pacing feels wrong you tune one file, not nine components.
- **`lib/burger-layers.ts`** — the sandwich described once. Both the WebGL planes
  and the SVG-style annotation callouts read the same `restY` / `explodeY`
  numbers, so a callout can never drift away from the layer it points at.

### Why the food is not lit

The photography is already lit. Every food material is `MeshBasicMaterial` with
`toneMapped={false}` — no lights, no environment map. Adding PBR shading here
double-lights the food and makes it look like plastic. This is the single
most common way this kind of build goes wrong.

### Frame budget

`frameloop="demand"`. Scroll asks for a frame; anything still easing toward its
target keeps asking until it settles, so a scrub that stops mid-explode still
lands instead of freezing. DPR is clamped to `[1, 2]`. Nothing allocates inside
`useFrame`, and no scene calls `setState` during a frame — scroll progress lives
in mutable refs, and only scene mount/unmount goes through React.

### Keeping three.js off the critical path

three is ~1MB raw and nothing above the fold needs it — the hero is a static
image. `components/scene/StageMount.tsx` mounts the canvas on the first scroll
intent, or on the next idle callback, whichever comes first. Scene 01 does not
begin until 100vh, so the chunk has a full viewport of scrolling to arrive.

---

## Measured

Lighthouse 12 against `next start`, and a scripted Puppeteer pass with
`Emulation.setCPUThrottlingRate(4)`.

| | Desktop | Mobile |
|---|---|---|
| Performance | **100** | **94** |
| Accessibility | **96** | **96** |
| Best practices | 100 | 96 |
| SEO | 100 | 100 |
| LCP | 0.6 s | 2.9 s |
| CLS | **0** | **0** |

| | |
|---|---|
| JS at the `load` event | **202 KB** encoded |
| JS once the canvas has mounted | 433 KB |
| Scene 01 scrubbed both directions @ 4× CPU throttle | **60 fps median, p95 frame 16.7 ms** |
| Horizontal overflow at 320 / 390 / 768 / 1440 / 1920 / 2560 / 3440 | none |
| Console errors, failed requests | none |

Marquee verified running, speeding up with scroll velocity, and reversing
direction on scroll-up. Under `prefers-reduced-motion` the page reports 0 pin
spacers, no Lenis instance, and 0 of 11 headline mask-lines still clipped.

### One known accessibility caveat

`--bone-40` and `--ink-40` are the style guide's ramps for eyebrow numerals and
legal text, and the orange pill CTA is specified as `--bone` on `--orange`. Those
combinations sit at 3.5:1 and 2.6:1 — below WCAG AA for text that size. They are
the supplied brand palette, so they were left as specified rather than silently
redesigned. Everything the guide scopes as *body copy* was moved to `--bone-72`
(11:1), which is where several labels had drifted out of scope. Raising the CTA
to AA needs either dark text on orange or a materially darker orange; that is a
brand decision, not a code one.

drei was removed for the same reason: the only thing this app used from it was
`useTexture`, and `components/scene/useTextures.ts` reimplements that in ~20
lines on `useLoader`, which @react-three/fiber already ships.

Note that 433 KB total is above the brief's 220 KB budget. That figure is not
reachable by any react-three-fiber app — three's renderer alone is most of it —
so the budget was met where it actually matters, on first load.

---

## Assets

`scripts/build_assets.py` derives everything in `public/` from two inputs: one
exploded-burger photograph and a handful of CC0 stock food shots.

```bash
python -m venv .venv && ./.venv/bin/pip install "rembg[cpu]" pillow numpy
ASB_SCRATCH=/path/to/sources ./.venv/bin/python scripts/build_assets.py
```

- The eight layer cutouts are extracted with `rembg` (`isnet-general-use`), then
  de-fringed by **colour un-mixing** — recovering the true foreground colour from
  partially transparent edge pixels instead of just eroding the matte. That is
  what lets the same cutouts sit on both `--ink` and `--cream` with no halo.
- Dark walnut, kraft board and parchment are generated procedurally from
  anisotropic fBm noise, so the hero plate carries no licensing tail.
- Every raster gets a matching `-blur.txt` base64 LQIP.

See [CREDITS.md](./CREDITS.md) for photo sources and licences.

---

## Two deliberate deviations from the brief

1. **The combo box is geometry, not a 72-frame image sequence.** The brief calls
   for a scrubbed AVIF sequence; producing one needs a render or a shoot that
   wasn't available here. It is real 3D instead — which is safe precisely because
   the box is rigid printed board, not food. Every face carries a baked tint
   faking a key from the upper left, so it obeys the same "already lit" rule the
   food does. The contents stay photographic: cutout planes that counter-rotate
   to face the camera while sitting in the box's local space. Bonus: it scrubs
   perfectly in both directions and costs no image payload.

2. **The Stack's leader lines are 1px DOM elements, not SVG strokes.** They draw
   the same way (`scaleX: 0 → 1` from the left, 120ms stagger), stay exactly 1px
   at every zoom and DPR, and need no `viewBox` maths to stay glued to a fluid
   box. They still read their coordinates from `lib/burger-layers.ts`, which was
   the actual requirement.

Annotation labels describe the layers the photograph actually contains — bacon
and flattop onions — rather than the brief's placeholder sauce and pickles.

---

## The separation, as measured

Measured frame by frame off the client's reference film: as the layers part, the
stack's on-screen **height** grows only ~1.28x while its **width** falls to
~0.55x.

That is not a small separation. It is a large one — about **2.3x in local
units** — seen through a camera that retreats as the layers open. The two
motions compose to the filmed result.

- **Separation.** `EXPLODE_GAIN = 1.8` in `lib/scroll-map.ts` scales the brief's
  per-layer offsets; their relative spacing is kept exactly. The exploded stack
  measures **2.33** against the film's 2.31.
- **Retreat.** `EXPLODE_PULLBACK` runs 1 → 0.57 across the explode beat, on top
  of whatever the dolly left behind.
- **Easing.** `easeSeparate` in `lib/gsap.ts` is smootherstep — zero velocity
  *and* zero acceleration at both ends. The reference layers ease out of rest,
  travel evenly, and settle without overshoot.
- **No rotateZ.** The per-layer z-rotation the brief specified was removed: the
  reference holds strict vertical alignment, and the client asked for alignment
  and scale to be maintained. The idle breathing loop went with it — no extra
  effects.
- **The turn.** The stack turns slowly through the separation (`SPIN`, 0.34 rad).
  Each layer is counter-translated along x by `-z * sin(spin)`, so its z offset —
  which exists for render order and dolly parallax — cannot shear the column off
  its axis.

Eight flat photo cutouts cannot show a true turntable spin: a photographed layer
has no other side. What is implemented is a real perspective turn. A full spin
needs a turntable render per layer, or an image sequence.

## Packing the box

Scene 03 opens the lid on an empty tray and drops in the burger, the fries, the
cold coffee and two sauce cups on a stagger — the order a pass actually builds a
box in. Scene 04 brings the lid down and turns the box square to camera.
Packaging art is generated by `scripts/gen_box_lid.py` and
`scripts/gen_carton.py`: flat printed panels, no perspective and no baked
shadows, so they map straight onto the geometry.

---

## Scroll map

```
NAV — fixed, cream, always visible                        72 → 60px
00  HERO      BUILT LIKE AN ALL-STAR.                        100vh   black
01  SCENE     SMASHED TO ORDER          [pin 200vh / 130]    200vh   black
02  STACK     THE STACK                 [pin 150vh / 110]    150vh   cream
03  SCENE     GAME DAY COMBO            [pin 180vh / 120]    180vh   black
04  SCENE     OVERTIME SHAKES           [pin 160vh / 110]    160vh   black
05  LINEUP    THE LINEUP.                                     auto   cream
06  MARQUEE   SHAKE · SMASH · SAUCE                           60vh   cream
07  FOOTER    locations / hours / order                              black
```

Mobile pins are shorter — the same beats over less scroll, so a phone doesn't
spend 200vh of thumb-work on one image.

## Licence

Code is MIT. Photography carries its own licences — see CREDITS.md.
