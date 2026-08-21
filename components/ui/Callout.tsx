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
 *
 * `reach` is a CSS length, not a number: the caller sizes each line so that all
 * of them *end* on one vertical rail, which is what turns six annotations into
 * a single column of labels. See components/sections/Stack.tsx.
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
  /** CSS length: how far past this layer's own edge the line runs */
  reach: string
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
