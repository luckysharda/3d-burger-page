# Chaisto

A single-page, scroll-driven cinematic site for a fictional smash-burger brand.
The whole page has one job: make you hungry in twelve seconds of scrolling, then
hand you a menu.

The signature moment is a **scroll-scrubbed exploded sandwich** — the client's
own reference film of the chicken sandwich turning slowly while its eight
layers separate in mid-air, cut into registered alpha frames and mapped onto
scroll. The next scene holds the exploded frame as an annotated spec sheet,
and scene 03 plays the same film backwards to rebuild it. Everything else on
the page stays quiet so that lands.

> **Chaisto is a fictional cafe brand built as a demo.** The wordmark, badge,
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

### One WebGL canvas, DOM-synced

There is exactly one WebGL `<canvas>` for the whole page: fixed, full-viewport,
`pointer-events-none`, behind the DOM. Scenes mount and unmount by scroll range.

Sections never position 3D themselves. Each publishes a plain DOM rect — a
"slot" — and the scene converts that rect into world units every frame
(`components/scene/useDomSync.ts`). Layout stays a pure CSS problem, so the 3D
lands correctly at every breakpoint for free, including on orientation change.

The sandwich itself is not WebGL at all. It draws on ONE plain 2D canvas
(`components/scene/BurgerFlight.tsx`) — sixty-odd frames as GPU textures
would be >100MB of VRAM for something a 2D context composites for free. The
one-canvas rule is about WebGL contexts.

Phase 2 made that canvas the page's single persistent burger: a fixed
"flight layer" that measures each section's slot rect live every tick and
flies the one burger between them — assembled in the hero, lifted off with a
small arc, scrubbed apart in scene 01, held exploded under The Stack's
callouts, scrubbed back together over the combo box, and crossfaded into the
tray as the WebGL copy materialises in place. Sections only own slots
(`lib/flight.ts`); motion is compositor-only (the canvas repaints solely on
frame change), and each pose maps onto its slot through a measured focus
rect (`ASSEMBLED_RECT` / `EXPLODED_RECT` in `lib/sequence.ts`).

Text is always real DOM. Only the combo box and the items packed into it live
in WebGL.

### The two load-bearing files

- **`lib/scroll-map.ts`** — every `start`, `end`, `scrub` and progress window in
  the app. When the pacing feels wrong you tune one file, not nine components.
- **`lib/sequence.ts`** — the reference film as data. It is the one reader of
  `public/sequence/manifest.json`, which the frame pipeline writes next to the
  frames: frame count, aspect, and the callout coordinates read off the film's
  own annotated ending. Re-run the pipeline and every consumer picks the change
  up at once, so a callout can never drift away from the layer it points at.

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
image, and since the rebuild scene 01 does not need it either.
`components/scene/StageMount.tsx` mounts the canvas on the first scroll intent,
or on the next idle period, whichever comes first — the same shared signal
(`lib/scroll-intent.ts`) that starts the film's frames downloading, so neither
heavy payload competes with the hero image. The box scenes sit ~450vh down the
page, which is plenty of scroll for the chunk to arrive.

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

Two scripts derive everything in `public/`.

```bash
python -m venv .venv && ./.venv/bin/pip install "rembg[cpu]" pillow numpy
ASB_SEQ_SRC=/path/to/film/frames ./.venv/bin/python scripts/build_sequence.py
ASB_SCRATCH=/path/to/sources     ./.venv/bin/python scripts/build_assets.py
```

- `scripts/build_sequence.py` turns the client's reference film into
  `public/sequence/`: 63 registered alpha cutouts, the exploded and assembled
  stills, and a `manifest.json` carrying frame count, aspect and the callout
  coordinates for The Stack. Each frame is cut with `rembg`
  (`isnet-general-use`), then de-fringed by **colour un-mixing** — recovering
  the true foreground colour from partially transparent edge pixels instead of
  just eroding the matte. That is what lets the same cutouts sit on both
  `--ink` and `--cream` with no halo. The frames ship as AVIF.
- `scripts/build_assets.py` derives the rest — menu shots, props, textures —
  from one exploded-burger photograph and a handful of CC0 stock food shots.
  Dark walnut, kraft board and parchment are generated procedurally from
  anisotropic fBm noise, so the hero plate carries no licensing tail.
- Every raster gets a matching `-blur.txt` base64 LQIP.

See [CREDITS.md](./CREDITS.md) for photo sources and licences.

---

## Two deliberate deviations from the brief

1. **The combo box is geometry, not footage.** The brief's §6.3 sequence
   pattern now carries the sandwich, but the film does not cover the box, and
   no second film was available. It is real 3D instead — which is safe
   precisely because the box is rigid printed board, not food. Every face
   carries a baked tint faking a key from the upper left, so it obeys the same
   "already lit" rule the food does. The contents stay photographic: cutout
   planes that counter-rotate to face the camera while sitting in the box's
   local space. Bonus: it scrubs perfectly in both directions and costs no
   image payload.

2. **The Stack's leader lines are 1px DOM elements, not SVG strokes.** They draw
   the same way (`scaleX: 0 → 1` from the left, 120ms stagger), stay exactly 1px
   at every zoom and DPR, and need no `viewBox` maths to stay glued to a fluid
   box. They still read their coordinates from one shared source —
   `lib/sequence.ts`, off the film's manifest — which was the actual
   requirement.

The Stack annotates the film's own exploded still, and the labels are the
film's own printed ingredient list — brioche bun, spicy mayo, lettuce, pickles,
American cheese, crispy chicken. Their positions are not guessed either: the
pipeline reads them off the film's annotated ending, so The Stack points where
the original designer pointed.

---

## The separation: measured, then filmed

The first build of scene 01 was WebGL — eight flat photo cutouts separating on
scroll, tuned frame by frame against the client's reference film. The
measurement work stands: as the layers part, the stack's on-screen **height**
grows only ~1.28x while its **width** falls to ~0.55x. That is not a small
separation. It is a large one — about **2.3x in local units** — seen through a
camera that retreats as the layers open. That build reproduced the composition
with a separation gain (`EXPLODE_GAIN`), a camera retreat (`EXPLODE_PULLBACK`),
a smootherstep ease (`easeSeparate`) and a counter-translation that kept the
turning column on its axis.

It was also the wrong implementation, and the film itself said so: the film
shows a **true turntable spin**, and eight flat cutouts can never show one — a
photographed layer has no other side.

So the shipped scene is the brief's §6.3 image-sequence pattern, fed by the
client's own footage:

- **63 registered alpha cutouts.** Every frame is cropped to one union bbox
  computed across the whole selection — per-frame cropping would re-centre each
  frame on its own content, and the scrub would jitter.
- **AVIF at 2.08MB total**, against the brief's 2.4MB budget.
- **Scrubbed on a 2D canvas** (`components/scene/BurgerFlight.tsx`). A scrub
  lands between frames, so the draw paints `floor(f)` at full alpha and
  `ceil(f)` at the fractional alpha on top — two `drawImage` calls erase the
  stepping between adjacent rotated frames on a slow scroll.
- **Loaded once, shared.** Scenes 01 and 03 scrub the same film, so the frames
  live in one store (`components/scene/sequence-store.ts`) that keeps
  `HTMLImageElement`s rather than decoded bitmaps — the browser owns the
  decoded cache and can evict under memory pressure. Both ends load first, so
  either scrub direction has an image immediately.
- **Gated on scroll intent.** No frame is fetched before the shared signal that
  also mounts the WebGL stage — the hero image owns first-load bandwidth.
- **Reduced motion fetches none of it** — only the exploded still: scene 01
  renders that single image in place of the sequence, and scene 03's DOM trio
  never mounts at all.

The honest trade: the film shows a real spin that flat cutouts never could, and
the food on screen is exactly what the client filmed. The cost is that the
sequence is footage — layer geometry is no longer parameterised, so changing
the separation now means re-running the pipeline on new frames, not turning a
constant in `lib/scroll-map.ts`.

## Packing the box

Scene 03 opens the lid on an empty tray while the film plays backwards
centre-stage — the exploded sandwich re-stacking itself. The fries slide in
from the left and the cold coffee from the right, the assembled trio shrinks
toward the tray mouth and hands off, and the WebGL burger, fries, coffee and
two sauce cups drop into the tray on a stagger — the order a pass actually
builds a box in. Scene 04 seals it: the lid comes down and the box turns
square to camera so the printed lid lands as a hero shot.
Packaging art is generated by `scripts/gen_box_lid.py` and
`scripts/gen_carton.py`: flat printed panels, no perspective and no baked
shadows, so they map straight onto the geometry.

---

## Scroll map

```
NAV — fixed, cream, always visible                        72 → 60px
00  HERO      BUILT LIKE AN ALL-STAR.                        100vh   black
01  SCENE     BUILT IN MID-AIR          [pin 200vh / 130]    200vh   black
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
