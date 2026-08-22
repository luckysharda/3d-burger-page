'use client'

import SequenceFlight, {
  easeInOutCubic,
  lerpFocus,
  lerpRect,
  type FlightCtx,
  type FlightState,
} from './SequenceFlight'
import {
  THALI,
  THALI_ASSEMBLED_RECT,
  THALI_EXPLODED_RECT,
  thaliSrc,
} from '@/lib/thali'
import { FULL_RECT } from '@/lib/sequence'
import { BEATS, SECTION_ID, THALI_FLIGHT } from '@/lib/scroll-map'
import { beat, clamp01 } from '@/lib/gsap'
import { sceneProgress } from './useSceneStore'

/**
 * /special's one thali: assembled in the hero, flown onto the turntable where
 * the platter turns and the dishes ease out onto their spokes, held spread
 * under the callouts, flown on and gathered back together over the tray, then
 * handed to the WebGL box.
 *
 * Only the ladder below is the thali's; the canvas, loader, painter and
 * transform live in SequenceFlight, shared with the burger on the home page.
 */
const LAST = THALI.frames - 1

/**
 * Backing-store envelope, not an on-screen size: SequenceFlight lands the focus
 * rect at the slot's own height (s = R.height / (F.h * Ch)), so this only sets
 * how many canvas pixels that landing is sampled from. 86svh keeps s <= 1 for
 * every pose the sections can ask for — a FULL-focus spin slot up to 86svh, a
 * spread up to 81svh, a hero platter up to 54svh (the assembled pose is only
 * 0.63 of the frame height, so the hero costs 1.6x its own height here). The vw
 * clamp engages only below viewport aspect ~0.72, where the near-square frame
 * is width-bound anyway and a full-height canvas would be ~2.5x wasted memory.
 */
const CANVAS_H = 'min(86svh, 120vw)'

function thaliLadder({ vh, topOf, rectOf, approach }: FlightCtx): FlightState | null {
  const t1 = approach(topOf(SECTION_ID.thaliSpin))
  const t2 = approach(topOf(SECTION_ID.thaliSpread))
  const t3 = approach(topOf(SECTION_ID.thaliPack))
  const pSpin = sceneProgress('thaliSpin').current
  const pPack = sceneProgress('thaliPack').current

  // walk from the latest scene backwards
  if (t3 >= 1) {
    // PACK PIN — the film in reverse: the dishes gather back onto the platter
    const st = beat(pPack, BEATS.thaliPack.stow)
    return {
      rect: rectOf('thaliPack'),
      focus: FULL_RECT,
      film: 1 - beat(pPack, BEATS.thaliPack.gather),
      // below zero the WebGL tray owns the thali — including every later
      // section, and a deep link to the footer where pPack rests at 1
      opacity:
        1 -
        clamp01(
          (st - THALI_FLIGHT.stowFade[0]) /
            (THALI_FLIGHT.stowFade[1] - THALI_FLIGHT.stowFade[0]),
        ),
    }
  }
  if (t3 > 0) {
    const e = easeInOutCubic(t3)
    const a = rectOf('thaliSpread')
    const b = rectOf('thaliPack')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(THALI_EXPLODED_RECT, FULL_RECT, e),
      film: 1,
      needFrame: LAST,
    }
  }
  if (t2 >= 1) {
    // SPREAD PIN — the pose the leaders point at, so nothing may move here
    return { rect: rectOf('thaliSpread'), focus: THALI_EXPLODED_RECT, film: 1, needFrame: LAST }
  }
  if (t2 > 0) {
    const e = easeInOutCubic(t2)
    const a = rectOf('thaliSpin')
    const b = rectOf('thaliSpread')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(FULL_RECT, THALI_EXPLODED_RECT, e),
      film: 1,
      needFrame: LAST,
    }
  }
  if (t1 >= 1) {
    // SPIN PIN — the turntable scrubs the turn beat, then holds under the copy
    return {
      rect: rectOf('thaliSpin'),
      focus: FULL_RECT,
      film:
        THALI_FLIGHT.preSpin +
        (1 - THALI_FLIGHT.preSpin) * beat(pSpin, BEATS.thaliSpin.turn),
    }
  }
  if (t1 > 0) {
    // HERO → TURNTABLE — the platter lifts and has begun to turn on arrival
    const e = easeInOutCubic(t1)
    const a = rectOf('thaliHero')
    const b = rectOf('thaliSpin')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(THALI_ASSEMBLED_RECT, FULL_RECT, e),
      film: THALI_FLIGHT.preSpin * e,
      arc: THALI_FLIGHT.arcVh * vh * Math.sin(Math.PI * e),
    }
  }
  return { rect: rectOf('thaliHero'), focus: THALI_ASSEMBLED_RECT, film: 0, needFrame: 0 }
}

const FALLBACKS = [
  { id: 'thaliHero', frame: 0 },
  { id: 'thaliSpread', frame: LAST },
]

export default function ThaliFlight() {
  return (
    <SequenceFlight
      storeKey="thali"
      frames={THALI.frames}
      src={thaliSrc}
      canvasAspect={THALI.aspect}
      canvasHeight={CANVAS_H}
      prime={[0, LAST]}
      fallbacks={FALLBACKS}
      resolve={thaliLadder}
    />
  )
}
