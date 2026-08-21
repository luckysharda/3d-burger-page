# Credits

## Photography

The scrub sequence in `public/sequence/` — 63 registered alpha frames plus the
exploded and assembled stills — is cut from the reference film supplied by the
project owner: AI-generated turntable footage of the chicken sandwich slowly
rotating while its ingredients separate. Alpha was extracted per frame with
[rembg](https://github.com/danielgatis/rembg) (`isnet-general-use`), de-fringed
by colour un-mixing, and the frames are AVIF-encoded — see
`scripts/build_sequence.py`.

The eight burger layer cutouts in `public/burger/` are cut from a single
AI-generated exploded-burger still supplied by the project owner. Alpha was
extracted with [rembg](https://github.com/danielgatis/rembg) (`isnet-general-use`)
and de-fringed by colour un-mixing — see `scripts/build_assets.py`.

Menu photography is CC0 / Unsplash Licence, free for commercial use:

| File | Source |
|---|---|
| `public/menu/free-throw.*` | https://unsplash.com/photos/1568901346375-23c9450c58cd |
| `public/menu/layup.*` | https://unsplash.com/photos/1607013251379-e6eecfffe234 |
| `public/menu/hook-shot.*` | https://unsplash.com/photos/1594212699903-ec8a3eca50f5 |
| `public/menu/timeout-fries.*` | https://unsplash.com/photos/1630384060421-cb20d0e0649d |
| `public/menu/loaded-fries.*` | https://unsplash.com/photos/1573080496219-bb080dd4f877 |
| `public/menu/shakes.*` | https://unsplash.com/photos/1572490122747-3968b75cc699 |

## Generated, not sourced

Dark walnut, kraft board and parchment textures in `public/textures/` and the
hero table plate are generated procedurally (fBm noise) in
`scripts/build_assets.py`, so they carry no licence obligations.

## Type

- **Anton** (display) — SIL Open Font Licence 1.1
- **Inter** (body/UI) — SIL Open Font Licence 1.1

Both are self-hosted at build time by `next/font/google`.

## Note on the brand

"Chaisto" is a fictional cafe brand built for this demo. The wordmark,
badge and packaging art are original vector work in `components/brand`.
