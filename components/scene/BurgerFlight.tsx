'use client'

import SequenceFlight, {
  easeInOutCubic,
  lerpFocus,
  lerpRect,
  type FlightCtx,
  type FlightState,
} from './SequenceFlight'
import {
  ASSEMBLED_RECT,
  EXPLODED_RECT,
  FULL_RECT,
  SEQ,
  seqSrc,
} from '@/lib/sequence'
import { BEATS, FLIGHT, SECTION_ID } from '@/lib/scroll-map'
import { beat, clamp01, invLerp } from '@/lib/gsap'
import { sceneProgress } from './useSceneStore'

/**
 * The home page's one burger: assembled in the hero, flown to scene 01 with a
 * pre-spin arc, scrubbed apart, held exploded under The Stack's callouts,
 * flown on and scrubbed back together over the combo box, then handed to the
 * WebGL tray.
 *
 * Only the ladder below is the burger's; the canvas, loader, painter and
 * transform live in SequenceFlight, shared with the thali on /special.
 */
const LAST = SEQ.frames - 1

function burgerLadder({ vh, topOf, rectOf, approach }: FlightCtx): FlightState | null {
  const t1 = approach(topOf(SECTION_ID.smash))
  const t2 = approach(topOf(SECTION_ID.stack))
  const t3 = approach(topOf(SECTION_ID.combo))
  const p1 = sceneProgress('smash').current
  const p3 = sceneProgress('combo').current

  // walk from the latest scene backwards
  if (t3 >= 1) {
    // COMBO PIN — the film in reverse: exploded → assembled
    const st = beat(p3, BEATS.combo.stow)
    return {
      rect: rectOf('combo'),
      focus: FULL_RECT,
      film: 1 - beat(p3, BEATS.combo.assemble),
      // below zero the WebGL tray owns the burger — including every later
      // section, and a deep link to the footer where p3 rests at 1
      opacity:
        1 - clamp01((st - FLIGHT.stowFade[0]) / (FLIGHT.stowFade[1] - FLIGHT.stowFade[0])),
    }
  }
  if (t3 > 0) {
    const e = easeInOutCubic(t3)
    const a = rectOf('stack')
    const b = rectOf('combo')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(EXPLODED_RECT, FULL_RECT, e),
      film: 1,
      needFrame: LAST,
    }
  }
  if (t2 >= 1) {
    // STACK PIN — holds the named pose under the callouts
    return { rect: rectOf('stack'), focus: EXPLODED_RECT, film: 1, needFrame: LAST }
  }
  if (t2 > 0) {
    const e = easeInOutCubic(t2)
    const a = rectOf('smash')
    const b = rectOf('stack')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(FULL_RECT, EXPLODED_RECT, e),
      film: 1,
      needFrame: LAST,
    }
  }
  if (t1 >= 1) {
    // SMASH PIN — the scrub proper picks up where the pre-spin left off
    return {
      rect: rectOf('smash'),
      focus: FULL_RECT,
      film:
        FLIGHT.preSpin +
        (1 - FLIGHT.preSpin) *
          clamp01(invLerp(BEATS.smash.dolly[0], BEATS.smash.explode[1], p1)),
    }
  }
  if (t1 > 0) {
    // HERO → SCENE 01 — the burger lifts off and starts to turn in the air
    const e = easeInOutCubic(t1)
    const a = rectOf('hero')
    const b = rectOf('smash')
    return {
      rect: a && b ? lerpRect(a, b, e) : null,
      focus: lerpFocus(ASSEMBLED_RECT, FULL_RECT, e),
      film: FLIGHT.preSpin * e,
      arc: FLIGHT.arcVh * vh * Math.sin(Math.PI * e),
    }
  }
  return { rect: rectOf('hero'), focus: ASSEMBLED_RECT, film: 0, needFrame: 0 }
}

const FALLBACKS = [
  { id: 'hero', frame: 0 },
  { id: 'stack', frame: LAST },
]

export default function BurgerFlight() {
  return (
    <SequenceFlight
      storeKey="burger"
      frames={SEQ.frames}
      src={seqSrc}
      canvasAspect={SEQ.aspect}
      prime={[0, LAST]}
      fallbacks={FALLBACKS}
      resolve={burgerLadder}
    />
  )
}
