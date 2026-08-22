/**
 * pack.ts — what goes in the box, and when.
 *
 * The Chaisto box is one piece of geometry (components/scene/ComboBox.tsx) used
 * by two stories: the burger combo on the home page and the thali on /special.
 * Only the contents differ, so the contents are data.
 *
 * `drop` is how far above the tray an item starts. It is small for whatever the
 * flight layer just carried down by hand — that item must materialise where the
 * DOM canvas faded, not fall in from somewhere else, or the viewer sees two of
 * the same dish in one frame. `ramp` is the progress window over which it fades
 * in, timed to meet the flight's own stow fade.
 */

export type PackItem = {
  id: string
  /** resting position in tray units (x right, y up, z toward camera) */
  x: number
  y: number
  z: number
  /** starting height above the resting position */
  drop: number
  /** slot in the pack window, 0-1 */
  delay: number
  /** texture path */
  tex: string
  /** plane width in tray units; height follows the texture's own aspect */
  width: number
  /** food photography faces camera; flat things lie in the tray */
  billboard?: boolean
  /** fade-in window, for the item the flight hands over */
  ramp?: readonly [number, number]
}

export type PackId = 'combo' | 'thali'

/** The tray is W 1.78 x D 1.2 x H 0.5 — see ComboBox. */
export const PACKS: Record<PackId, readonly PackItem[]> = {
  combo: [
    { id: 'burger', x: -0.5, y: 0.3, z: -0.02, drop: 0.32, delay: 0.0,
      tex: '/sequence/still-assembled.webp', width: 0.66, billboard: true,
      ramp: [0.075, 0.25] },
    { id: 'fries', x: 0.06, y: 0.12, z: 0.14, drop: 1.35, delay: 0.16,
      tex: '/box/prop-fries.webp', width: 0.42, billboard: true },
    { id: 'coffee', x: 0.6, y: 0.36, z: -0.08, drop: 1.6, delay: 0.32,
      tex: '/box/iced-coffee.png', width: 0.34, billboard: true },
  ],
  thali: [
    // The platter is wide and lands flat, so it reads as filling the tray.
    { id: 'thali', x: -0.22, y: 0.2, z: 0.0, drop: 0.3, delay: 0.0,
      tex: '/thali/still-assembled.webp', width: 1.16, billboard: true,
      ramp: [0.075, 0.25] },
    // A genuinely slim highball: 0.32 wide for its height, so width sets the
    // height. 0.17 lands it at ~0.53 tray units — a glass beside the platter,
    // not a column standing over it.
    { id: 'chaas', x: 0.62, y: 0.16, z: -0.04, drop: 1.5, delay: 0.3,
      tex: '/thali/prop-chaas.webp', width: 0.17, billboard: true },
  ],
}
