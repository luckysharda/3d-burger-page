/**
 * Annotation callout for a radial figure — the thali's answer to Callout.tsx.
 *
 * The burger is a vertical stack, so its six labels share one right-hand rail.
 * The thali explodes onto spokes, so each dish hangs off its OWN side: a leader
 * runs from that dish's outer edge away from the platter, and no line ever
 * crosses the food.
 *
 * Coordinates are fractions of the figure box the caller draws the dish in, and
 * `reach` is a CSS length, not a number: the section sizes every line so that
 * all the labels on one side *end* on the same vertical rail. That is what turns
 * five annotations into two clean columns instead of a ragged fringe. Both live
 * in components/sections/thali/ThaliSpread.tsx, which owns the frame geometry.
 *
 * The line is a 1px element scaled on X rather than an SVG stroke: it draws the
 * same way, stays exactly 1px at every zoom and DPR, and needs no viewBox maths
 * to stay glued to a fluid box.
 */
export default function RadialCallout({
  label,
  sub,
  side,
  edge,
  ny,
  reach,
}: {
  label: string
  sub: string
  /** which way the leader runs — the half of the platter the dish sits on */
  side: 'left' | 'right'
  /** the dish's outer edge as a 0–1 fraction of the figure box's width */
  edge: number
  /** the dish's centre as a 0–1 fraction of the figure box's height */
  ny: number
  /** CSS length: how far past that edge the line runs before its dot */
  reach: string
}) {
  const out = side === 'left'
  return (
    <li
      // The row is anchored ON the dish's edge and laid out away from it, so it
      // deliberately overflows the figure box; the section holds a --label-rail
      // track open on each side to receive it.
      className={`absolute flex items-center ${out ? 'flex-row-reverse text-right' : ''}`}
      style={{
        top: `${ny * 100}%`,
        left: `${edge * 100}%`,
        transform: out ? 'translate(-100%, -50%)' : 'translateY(-50%)',
      }}
    >
      {/* shrink-0 is load-bearing, not decoration: an absolutely positioned box
          is shrink-to-fit, and on a short landscape window the space left beside
          the figure is narrower than this row. Unshrinkable children keep the
          row at its min-content width — it overflows the box, which is the
          intent, instead of wrapping the label. */}
      <span
        data-leader
        className={`block h-px shrink-0 bg-[var(--rule)] ${out ? 'origin-right' : 'origin-left'}`}
        style={{ width: reach }}
      />
      <span
        data-leader-dot
        className="block size-[3px] shrink-0 bg-[var(--ink-40)]"
        aria-hidden="true"
      />
      <span
        data-leader-label
        className={`block shrink-0 ${out ? 'mr-3' : 'ml-3'}`}
        style={{ width: 'var(--label-w)' }}
      >
        <span className="label block whitespace-nowrap text-[var(--ink-60)]">{label}</span>
        {/* a phone on its side has no room for a second tier */}
        <span className="micro mt-1 block text-[var(--ink-40)] short-land:hidden">{sub}</span>
      </span>
    </li>
  )
}
