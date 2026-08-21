/**
 * scroll-map.ts — the single source of truth for pacing.
 *
 * Every `start`, `end`, `scrub` and progress window in the app comes from here.
 * When the pacing feels wrong you tune this file, not nine components.
 *
 * Scene ids double as WebGL scene keys (see components/scene/useSceneStore.ts).
 */

export type SceneId = 'smash' | 'stack' | 'combo' | 'shakes'

/** GSAP scrub value. The ~1s lag is what gives the layers weight. Never `true`. */
export const SCRUB = 1 as const

/** Lenis config — style guide §6. */
export const LENIS = {
  lerp: 0.09,
  wheelMultiplier: 0.9,
  smoothWheel: true,
  touchMultiplier: 1.6,
} as const

/**
 * Pin lengths, expressed in viewport heights.
 * Mobile pins are shorter — the same beats over less scroll so a phone
 * doesn't spend 200vh of thumb-work on one image.
 */
export const PIN = {
  smash: { desktop: 200, mobile: 130 },
  stack: { desktop: 150, mobile: 110 },
  combo: { desktop: 180, mobile: 120 },
  shakes: { desktop: 160, mobile: 110 },
} as const satisfies Record<SceneId, { desktop: number; mobile: number }>

export const MOBILE_QUERY = '(max-width: 767px)'

export function pinHeight(id: SceneId, isMobile: boolean): number {
  return isMobile ? PIN[id].mobile : PIN[id].desktop
}

/**
 * Progress windows inside each pinned scene, in normalized 0–1 timeline space.
 * These are read by both the DOM copy timelines and the WebGL scenes so the
 * two can never drift apart.
 */
export const BEATS = {
  smash: {
    /** camera dollies in, hero copy clears out */
    dolly: [0.0, 0.3],
    /** the eight layers separate */
    explode: [0.3, 0.72],
    /** right-side copy block lands, layers hold and breathe */
    copy: [0.72, 1.0],
  },
  stack: {
    /** exploded stack settles into its orthographic spec-sheet pose */
    settle: [0.0, 0.28],
    /** leader lines draw, labels fade in behind them */
    annotate: [0.22, 0.72],
    /** hold */
    hold: [0.72, 1.0],
  },
  combo: {
    /** lid rotates up and back, contents rise */
    open: [0.05, 0.72],
    /** copy enters from x:+60 */
    copy: [0.35, 0.6],
    /** next scene's media scales in over this one */
    handoff: [0.82, 1.0],
  },
  shakes: {
    /** the same box, played in reverse — it closes */
    close: [0.08, 0.7],
    /** copy enters from the left this time */
    copy: [0.32, 0.58],
    hold: [0.7, 1.0],
  },
} as const

/** Per-layer stagger inside the explode window (fraction of the window each layer lags). */
export const LAYER_STAGGER = 0.03

/** Camera dolly for scene 01: burger scale 1 → 1.85, drifts up 6%. */
export const DOLLY = {
  scaleFrom: 1,
  scaleTo: 1.85,
  scaleToMobile: 1.42,
  driftY: 0.06,
  tableBlurPx: 3,
} as const

/** Camera push for scene 03. */
export const COMBO_PUSH = { from: 1, to: 1.25 } as const

/** Idle breathing applied to layers once they've landed. */
export const BREATH = { amplitude: 0.04, periodSec: 3 } as const

/** Menu-card batch reveal — style guide §6 "stagger everything that's a set". */
export const REVEAL = {
  cardsStagger: 0.07,
  calloutStagger: 0.12,
  layerStagger: 0.03,
  headlineStagger: 0.09,
} as const

/** Marquee — base 18s/loop, velocity multiplier clamped, direction flips with scroll. */
export const MARQUEE = {
  baseDurationSec: 18,
  velocityClamp: [0.6, 3.2] as const,
}

/** Nav: shrink past 100vh, hide on fast scroll-down, reveal on scroll-up. */
export const NAV = {
  shrinkAfterVh: 1,
  heightTall: 72,
  heightShort: 60,
  hideVelocity: 420,
  transitionMs: 240,
} as const

/** DOM ids the scroll rig binds to. Sections declare these; triggers look them up. */
export const SECTION_ID = {
  hero: 'hero',
  smash: 'scene-smash',
  stack: 'the-stack',
  combo: 'scene-combo',
  shakes: 'scene-shakes',
  lineup: 'the-lineup',
  marquee: 'marquee',
  footer: 'footer',
} as const
