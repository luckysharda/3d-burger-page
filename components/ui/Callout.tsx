'use client'

/**
 * Annotation callout for The Stack.
 *
 * A hairline leader line runs from the layer's own edge out to a 3px dot, then
 * the label. Coordinates come from lib/burger-layers.ts — the same numbers the
 * WebGL scene positions the layer with — so the pointer can never drift.
 *
 * The line is a 1px element scaled on X rather than an SVG stroke: it draws the
 * same way, stays exactly 1px at every zoom and DPR, and needs no viewBox maths
 * to stay glued to a fluid box.
 */
export default function Callout({
  label,
  sub,
  ny,
  nxRight,
  reach,
}: {
  label: string
  sub: string
  /** layer centre as a 0–1 fraction of the exploded box height */
  ny: number
  /** layer's right edge as a 0–1 fraction of the exploded box width */
  nxRight: number
  /** how far past the box the line runs, in px */
  reach: number
}) {
  return (
    <li
      className="absolute flex items-center"
      style={{ top: `${ny * 100}%`, left: `${nxRight * 100}%`, transform: 'translateY(-50%)' }}
    >
      <span
        data-leader
        className="block h-px origin-left bg-[var(--rule)]"
        style={{ width: reach }}
      />
      <span
        data-leader-dot
        className="block size-[3px] shrink-0 bg-[var(--ink-40)]"
        aria-hidden="true"
      />
      <span data-leader-label className="ml-3 block whitespace-nowrap">
        <span className="label block text-[var(--ink-60)]">{label}</span>
        <span className="micro mt-1 block text-[var(--ink-40)]">{sub}</span>
      </span>
    </li>
  )
}
