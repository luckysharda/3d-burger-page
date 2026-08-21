import type { PriceTier } from '@/lib/menu'

type Props = PriceTier & { className?: string }

/**
 * One line of a menu-board price table.
 *
 *   SINGLE ........................ $7.46
 *
 * Lives inside a <dl>: the wrapping <div> is the legal grouping element for a
 * <dt>/<dd> pair. Label sits in the body face at 40% ink, price in the display
 * face at full ink — the number is the loud half.
 */
export default function PriceRow({ label, price, className = '' }: Props) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-b border-[var(--rule)] ${className}`}
      style={{ paddingBlock: '10px' }}
    >
      <dt className="label text-[var(--ink-40)]">{label}</dt>
      <dd
        className="font-display shrink-0 text-ink"
        style={{ fontSize: 'var(--t-price)', lineHeight: 1, letterSpacing: '-0.01em' }}
      >
        {price}
      </dd>
    </div>
  )
}
