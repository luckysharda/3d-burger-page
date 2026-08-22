type Props = {
  className?: string
  /**
   * Default box height when the caller sets none. Any height utility on
   * `className` outranks it (utilities layer beats components layer), so the
   * nav keeps whatever it asks for.
   *
   * The script reads best from about 20px of box height up; below that the
   * x-height drops under 8px.
   */
  size?: 'nav' | 'brand'
  /** Write-on. Off for a second lockup on the same screen, or a footer mark. */
  animate?: boolean
  /** The hover swash. Pointer and keyboard only — never fires on touch. */
  swash?: boolean
}

/** Box height when the caller passes no height utility. */
const HEIGHT = {
  nav: '1.375rem',
  brand: 'clamp(3.25rem, 8vw, 6.5rem)',
} as const

/**
 * Geometry, measured off Yellowtail's own woff2 (upm 2048) rather than eyeballed.
 *
 *   "Chaisto" advance sum 5161 -> 252.00 at font-size 100
 *   C left side bearing  164  ->   8.01   (text sits at x = -4.01, ink starts at 4)
 *   ink right edge      5245  -> 256.10   (the o overhangs its advance by 4.1)
 *   ascender (h)        1513  ->  73.88 above baseline
 *   deepest ink (i)       41  ->   2.00 below baseline
 *
 * The viewBox is the word's optical band, not its ink bounds: baseline at 57 in
 * a 70-tall box, so the C/h/t flourishes rise 16.9 units clear of the top edge
 * the way brush strokes overhang a signboard's panel. That keeps the lockup near
 * the old block mark's width at the same height instead of collapsing to a third
 * of it, and leaves the 11 units under the baseline that the swash needs. Every
 * layer is `overflow: visible` for exactly this reason.
 */
const VIEW_BOX = '0 0 256 70'

/**
 * No-reflow contract. The layout box is the root span: a height (utility or
 * `--cw-h`) times a fixed `aspect-ratio`. It contains no text and no intrinsic
 * content — every glyph layer is absolutely positioned out of flow — so no font
 * state can move it. Inside, `textLength` + `lengthAdjust="spacingAndGlyphs"`
 * pins the run to 252 units, which is Yellowtail's own advance (a no-op when the
 * real face is up, a 1.8% squeeze on the size-adjusted Arial fallback). Box and
 * drawing are therefore both invariant across missing, swapping and loaded font.
 */
const CSS = `
/* Tailwind first-appearance layer order, restated so this sheet cannot invert
   it when React hoists it ahead of the stylesheet link. Dropping properties
   here would push the Tailwind --tw-* fallbacks past utilities on browsers
   without @property and break utilities site-wide. No-op when Tailwind is
   parsed first. */
@layer properties, theme, base, components, utilities;

@layer components {
  .cw-root {
    position: relative;
    display: inline-block;
    aspect-ratio: 256 / 70;
    line-height: 0;
  }

  /* Zero specificity: any h-3.5 / w-auto from the caller wins. */
  :where(.cw-root) {
    height: var(--cw-h, 1.375rem);
    vertical-align: middle;
  }

  .cw-mask,
  .cw-word,
  .cw-swash,
  .cw-nib {
    position: absolute;
    inset: 0;
  }

  .cw-word,
  .cw-swash {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .cw-word text {
    /* Fallback inside the var(): an undefined --font-script would otherwise
       leave an empty first family and drop the whole declaration. */
    font-family: var(--font-script, Snell Roundhand), Brush Script MT, cursive;
    font-size: 100px;
    font-weight: 400;
    font-style: normal;
    /* Tracking inherits into SVG; a .label ancestor would tear the joins open. */
    letter-spacing: normal;
    fill: currentColor;
  }

  .cw-swash-path {
    fill: none;
    stroke: currentColor;
    stroke-width: 3.8;
    stroke-linecap: round;
    stroke-dasharray: 100 220;
    stroke-dashoffset: 101;
  }

  .cw-nib-tip {
    position: absolute;
    left: -0.8%;
    top: 24%;
    width: 1.6%;
    height: 58%;
    background: currentColor;
    transform: skewX(-16deg);
    opacity: 0;
  }

  /* Restrained and tactile: the swash draws out from under the C. Pointer-only,
     so a tap never leaves it stuck on; keyboard focus gets it unconditionally. */
  @media (hover: hover) and (pointer: fine) {
    a:hover .cw-swash-path,
    button:hover .cw-swash-path,
    .cw-root:hover .cw-swash-path {
      stroke-dashoffset: 0;
    }
  }

  a:focus-visible .cw-swash-path,
  button:focus-visible .cw-swash-path {
    stroke-dashoffset: 0;
  }

  /* Reduced motion keeps every rule above and adds none of the ones below:
     the word is already at its final state, the nib never appears, and the
     swash snaps rather than draws. */
  @media (prefers-reduced-motion: no-preference) {
    /* --ease-heavy, not --ease-out: expo lands the edge inside 250ms of the
       900ms window and reads as a shutter. power4.out is the same out family
       and spreads the travel over about 500ms, which reads as writing. The two
       edge animations share duration, delay and easing — that is what keeps the
       nib welded to the reveal rather than drifting off it. */
    .cw-animate .cw-mask {
      animation: cw-write var(--d-cine, 900ms) var(--ease-heavy, cubic-bezier(0.22, 1, 0.36, 1)) 90ms both;
    }

    .cw-animate .cw-nib {
      animation: cw-nib-travel var(--d-cine, 900ms) var(--ease-heavy, cubic-bezier(0.22, 1, 0.36, 1)) 90ms both;
    }

    .cw-animate .cw-nib-tip {
      animation: cw-nib-ink var(--d-cine, 900ms) linear 90ms both;
    }

    .cw-swash-path {
      transition: stroke-dashoffset var(--d-slow, 600ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
    }
  }
}

/* Leading edge raked 15deg to match the pen slope, so the reveal reads as a nib
   crossing the word rather than a shutter. Both ends are stated explicitly:
   polygon does not interpolate against an absent clip-path. The end position is
   the tightest one that still clears the o at every height of the raked edge —
   any further and the nib parks in open space to the right of the word. */
@keyframes cw-write {
  from {
    clip-path: polygon(-45% -70%, -25% -70%, -43% 170%, -45% 170%);
  }
  to {
    clip-path: polygon(-45% -70%, 114% -70%, 96% 170%, -45% 170%);
  }
}

/* The raked edge where it crosses the nib mid-height, so the tick rides the
   reveal exactly. Same duration, delay and easing as cw-write. */
@keyframes cw-nib-travel {
  from {
    transform: translateX(-34.2%);
  }
  to {
    transform: translateX(104.8%);
  }
}

/* Linear, and held at full until the tick has cleared the last letter. */
@keyframes cw-nib-ink {
  0% {
    opacity: 0;
  }
  4% {
    opacity: 1;
  }
  52% {
    opacity: 1;
  }
  70% {
    opacity: 0;
  }
}
`

/**
 * "Chaisto" as the signboard sets it: brush script, mixed case, never all caps.
 *
 * On mount the word writes itself on left to right under a raked clip edge with
 * an ink nib riding the edge, about 900ms, once. Hovering the lockup draws a
 * swash out from under the C.
 *
 * All of it is CSS on server-rendered markup — no hooks, no ids, no effect — so
 * the mark is complete and correct with JavaScript off and identical whether it
 * mounts in a server or a client tree. `currentColor` throughout: the parent
 * decides ink or bone.
 */
export default function Wordmark({
  className = '',
  size = 'nav',
  animate = true,
  swash = true,
}: Props) {
  return (
    <span
      role="img"
      aria-label="Chaisto"
      className={`cw-root${animate ? ' cw-animate' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--cw-h': HEIGHT[size] } as React.CSSProperties}
    >
      {/* href + precedence: React hoists this to head and emits it once however
          many lockups the page carries. Static string, no interpolation. */}
      <style href="chaisto-wordmark" precedence="default">
        {CSS}
      </style>

      <span className="cw-mask">
        <svg
          className="cw-word"
          viewBox={VIEW_BOX}
          preserveAspectRatio="xMinYMid meet"
          aria-hidden="true"
          focusable="false"
        >
          <text x="-4.01" y="57" textLength="252" lengthAdjust="spacingAndGlyphs">
            Chaisto
          </text>
        </svg>
      </span>

      {swash ? (
        <svg
          className="cw-swash"
          viewBox={VIEW_BOX}
          preserveAspectRatio="xMinYMid meet"
          aria-hidden="true"
          focusable="false"
        >
          {/* pathLength normalises the draw to 100 units, so the dash figures
              hold if the curve is ever redrawn. */}
          <path
            className="cw-swash-path"
            pathLength={100}
            d="M 5 60.8 C 26 67.6, 106 70.0, 174 67.4 C 208 66.0, 234 62.6, 256 54.6"
          />
        </svg>
      ) : null}

      {animate ? (
        <span className="cw-nib" aria-hidden="true">
          <span className="cw-nib-tip" />
        </span>
      ) : null}
    </span>
  )
}
