/**
 * scroll-map.ts — the single source of truth for pacing.
 *
 * Every `start`, `end`, `scrub` and progress window in the app comes from here.
 * When the pacing feels wrong you tune this file, not nine components.
 *
 * Scene ids double as WebGL scene keys (see components/scene/useSceneStore.ts).
 */

export type SceneId =
  | 'smash'
  | 'stack'
  | 'combo'
  | 'shakes'
  /* /special — the Chaisto Special thali */
  | 'thaliSpin'
  | 'thaliSpread'
  | 'thaliPack'
  | 'thaliSeal'

/**
 * Every scene id, once. Records keyed by SceneId are built from this list
 * rather than hand-enumerated, so adding a scene cannot leave a store half
 * populated.
 */
export const SCENE_IDS = [
  'smash', 'stack', 'combo', 'shakes',
  'thaliSpin', 'thaliSpread', 'thaliPack', 'thaliSeal',
] as const satisfies readonly SceneId[]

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
  thaliSpin: { desktop: 200, mobile: 130 },
  thaliSpread: { desktop: 150, mobile: 110 },
  thaliPack: { desktop: 180, mobile: 120 },
  thaliSeal: { desktop: 150, mobile: 110 },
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
    /** right-side copy block lands; the layers hold, nothing else moves */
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
    /** the empty box's lid swings up and back */
    open: [0.02, 0.22],
    /** the chicken burger reassembles centre-stage — the film played backwards */
    assemble: [0.03, 0.34],
    /** fries slide in from the left, the cold coffee from the right */
    sides: [0.16, 0.4],
    /** the assembled trio shrinks toward the tray mouth and hands off */
    stow: [0.38, 0.52],
    /** the WebGL items drop into the tray, one after another */
    pack: [0.46, 0.86],
    /** copy enters from x:+60 */
    copy: [0.52, 0.72],
    /** next scene's media scales in over this one */
    handoff: [0.86, 1.0],
  },
  shakes: {
    /** the same packed box, played in reverse — the lid comes down and seals */
    close: [0.1, 0.72],
    /** copy enters from the left this time */
    copy: [0.32, 0.58],
    hold: [0.7, 1.0],
  },

  /* ── /special ─────────────────────────────────────────────────────────── */
  thaliSpin: {
    /** the platter turns while the dishes ease out onto their spokes */
    turn: [0.0, 0.74],
    /** right-hand copy lands; the spread holds */
    copy: [0.74, 1.0],
  },
  thaliSpread: {
    settle: [0.0, 0.24],
    /** leaders draw out to each dish, labels fade in behind them */
    annotate: [0.2, 0.78],
    hold: [0.78, 1.0],
  },
  thaliPack: {
    /** the lid swings back off the empty tray */
    open: [0.02, 0.22],
    /** the film in reverse: the dishes gather back onto the platter */
    gather: [0.03, 0.34],
    /** the chaas comes in from the side */
    sides: [0.16, 0.4],
    /** the platter shrinks toward the tray mouth and hands off */
    stow: [0.38, 0.52],
    /** the WebGL items settle into the tray */
    pack: [0.46, 0.86],
    copy: [0.52, 0.72],
    handoff: [0.86, 1.0],
  },
  thaliSeal: {
    close: [0.1, 0.72],
    copy: [0.32, 0.58],
    hold: [0.7, 1.0],
  },
} as const

/** Per-layer stagger inside the explode window (fraction of the window each layer lags). */
export const LAYER_STAGGER = 0.03

/**
 * Overall separation multiplier applied to the brief's per-layer offsets.
 *
 * Measured off the reference film: the stack's on-screen height only grows to
 * 1.28x while its width falls to ~0.55x. That is not a small separation — it is
 * a large one (~2.3x in local units) seen through a camera that pulls back as
 * the layers part. The brief's relative offsets are kept exactly; this scales
 * the whole set so the two motions compose to the filmed result.
 */
export const EXPLODE_GAIN = 1.8

/**
 * The camera retreat that makes room for it. Applied across the explode beat,
 * multiplying whatever the dolly left behind.
 */
export const EXPLODE_PULLBACK = { from: 1, to: 0.57 } as const

/** Slow turn of the whole stack — "spins gently while the ingredients separate". */
export const SPIN = { radians: 0.34 } as const

/** Camera dolly for scene 01: burger scale 1 → 1.85, drifts up 6%. */
export const DOLLY = {
  scaleFrom: 1,
  scaleTo: 1.85,
  scaleToMobile: 1.42,
  driftY: 0.06,
  tableBlurPx: 3,
} as const

/** Camera push for scene 03. */
export const COMBO_PUSH = { from: 0.98, to: 1.14 } as const

/**
 * The pack order, and where each item comes to rest inside the tray.
 *
 * Read off the reference film: burger left, fries centre, the cold coffee right,
 * two sauce cups tucked at the front. They arrive in that order — the sandwich
 * goes in first and the sauces last, which is how a pass actually builds a box.
 */
export const PACK_ORDER = ['burger', 'fries', 'coffee', 'sauce-a', 'sauce-b'] as const

/**
 * The persistent burger's between-scene flights (phase 2).
 *
 * Segment boundaries are not tuned here — the flight controller measures them
 * off the DOM every tick (a section's top crossing the viewport). This tunes
 * only the feel of the flight itself.
 */
export const FLIGHT = {
  /** film progress reached during the hero→01 flight: the spin starts in the air */
  preSpin: 0.06,
  /** vertical lift at the top of the hero→01 arc, as a fraction of viewport height */
  arcVh: 0.06,
  /** stow fade: opacity 1→0 across this tail of the stow beat (matches the trio) */
  stowFade: [0.55, 1.0] as const,
} as const

/**
 * The thali's flight. Its pre-spin is smaller than the burger's: the platter
 * is wide, so the same fraction of turn reads as much more movement in the
 * hero, and the brief asks for the spin to start gently.
 */
export const THALI_FLIGHT = {
  preSpin: 0.04,
  arcVh: 0.05,
  stowFade: [0.55, 1.0] as const,
} as const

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
  thaliHero: 'thali-hero',
  thaliSpin: 'thali-spin',
  thaliSpread: 'thali-spread',
  thaliPack: 'thali-pack',
  thaliSeal: 'thali-seal',
  lineup: 'the-lineup',
  marquee: 'marquee',
  footer: 'footer',
} as const
