import Image from 'next/image'
import GhostButton from '@/components/ui/GhostButton'
import PriceRow from '@/components/ui/PriceRow'
import type { MenuItem } from '@/lib/menu'

type Props = {
  item: MenuItem
  /** where ORDER NOW points. The section passes the real anchor. */
  orderHref?: string
  className?: string
}

/**
 * One cell of the menu board. Square corners everywhere — the only curve on the
 * page belongs to the pill CTA, which this is not.
 *
 * Two nested transform layers sit under the photo so the two motions never fight
 * for the same `transform`:
 *   [data-card-img]  — GSAP owns it (scale 1.06 -> 1 on the batch reveal)
 *   the zoom layer   — CSS owns it (scale 1.04 on hover, pointer devices only)
 *
 * `motion-safe:` keeps the hover zoom out of reduced-motion entirely; the title's
 * colour change survives, which is the whole of the hover under that setting.
 * No JS is required for any of this markup to be correct.
 */
export default function MenuCard({ item, orderHref = '#footer', className = '' }: Props) {
  return (
    <article data-menu-card className={`group flex h-full w-full flex-col ${className}`}>
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-blush">
        <div data-card-img className="absolute inset-0">
          <div className="absolute inset-0 transition-transform duration-[400ms] ease-[var(--ease-out)] motion-safe:group-hover:scale-[1.04]">
            <Image
              src={item.src}
              alt={item.alt}
              fill
              sizes="(min-width: 1280px) 420px, (min-width: 1024px) 30vw, (min-width: 640px) 45vw, 92vw"
              placeholder="blur"
              blurDataURL={item.blurDataURL}
              className="object-cover"
            />
          </div>
        </div>
      </div>

      <h3
        className="mt-[clamp(20px,2vw,28px)] transition-colors duration-[200ms] ease-[var(--ease-out)] group-hover:text-orange"
        style={{ fontSize: 'var(--t-card)', lineHeight: 0.92 }}
      >
        {item.name}
      </h3>

      <p
        className="body-copy mt-3 text-[var(--ink-60)]"
        style={{
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: 2,
          overflow: 'hidden',
          minHeight: 'calc(var(--t-body) * 1.55 * 2)',
        }}
      >
        {item.desc}
      </p>

      <dl className="mt-[clamp(20px,2vw,28px)] w-full border-t border-[var(--rule)]">
        {item.prices.map((tier) => (
          <PriceRow key={tier.label} label={tier.label} price={tier.price} />
        ))}
      </dl>

      <div className="mt-auto pt-[clamp(20px,2.4vw,32px)]">
        <GhostButton href={orderHref} className="min-h-[44px] w-full sm:w-auto">
          ORDER NOW
        </GhostButton>
      </div>
    </article>
  )
}
