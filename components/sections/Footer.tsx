import BadgeMark from '@/components/brand/BadgeMark'
import { SECTION_ID } from '@/lib/scroll-map'

/**
 * 07 — FOOTER
 *
 * Server component. No animation, no client boundary: this is the last thing
 * on the page and it should be readable the instant the HTML lands, with or
 * without JS. Square corners everywhere, 1px --rule-dk hairlines, and one
 * orange block that does the only job the footer really has — take the order.
 */

type Venue = {
  name: string
  street: string
  hours: string[]
}

const LOCATIONS: Venue[] = [
  {
    name: 'Courtside',
    street: '118 Baseline Ave, Unit 4',
    hours: ['Mon–Thu 11am–2am', 'Fri–Sun 11am–3am'],
  },
  {
    name: 'The Annex',
    street: '2201 Fieldhouse Rd',
    hours: ['Daily 11am–2am'],
  },
]

type FooterLink = {
  label: string
  href: string
}

const LINKS: FooterLink[] = [
  { label: 'Instagram', href: '#' },
  { label: 'TikTok', href: '#' },
  { label: 'YouTube', href: '#' },
  { label: '(555) 018-2244', href: 'tel:+15550182244' },
  { label: 'orders@allstarburgers.example', href: 'mailto:orders@allstarburgers.example' },
]

/** Column heading: eyebrow scale, body face (base h2 would otherwise pull Anton). */
const COL_HEAD = 'eyebrow font-body text-[var(--bone-40)]'

export default function Footer() {
  return (
    <footer
      id={SECTION_ID.footer}
      className="relative bg-ink text-bone"
      style={{ paddingBlock: 'clamp(64px,10vh,128px)' }}
    >
      <div className="shell">
        {/* ---- badge lockup ------------------------------------------------ */}
        <div
          className="flex items-center gap-4 border-b border-[var(--rule-dk)] sm:gap-6"
          style={{ paddingBottom: 'clamp(28px,4vw,48px)', marginBottom: 'clamp(36px,5vw,64px)' }}
        >
          <div
            className="shrink-0 [&_svg]:h-auto [&_svg]:w-full"
            style={{ width: 'clamp(64px,9vw,112px)' }}
          >
            <BadgeMark />
          </div>
          <span className="label text-[var(--bone-72)]">All Star Burgers · Est. 2026</span>
        </div>

        {/* ---- three columns ---------------------------------------------- */}
        <div className="grid grid-cols-1 gap-y-12 lg:grid-cols-[1.2fr_0.9fr_1fr] lg:gap-y-0">
          {/* 1 — locations + hours */}
          <div className="lg:pr-[clamp(24px,3vw,56px)]">
            <h2 className={COL_HEAD}>Locations + hours</h2>

            <div className="mt-7 flex flex-col gap-8">
              {LOCATIONS.map((loc) => (
                <div key={loc.name}>
                  <h3
                    className="text-bone"
                    style={{ fontSize: 'clamp(1.25rem, 2vw, 1.75rem)', lineHeight: 0.92 }}
                  >
                    {loc.name}
                  </h3>
                  <address className="body-copy mt-3 not-italic text-[var(--bone-72)]">
                    {loc.street}
                  </address>
                  <ul className="mt-3 flex flex-col gap-1">
                    {loc.hours.map((h) => (
                      <li key={h} className="label text-[var(--bone-72)]">
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <p className="label mt-9 text-orange">Open till 2am. Every night.</p>
          </div>

          {/* 2 — socials + contact */}
          <div className="border-t border-[var(--rule-dk)] pt-10 lg:border-t-0 lg:border-l lg:px-[clamp(24px,3vw,56px)] lg:pt-0">
            <h2 className={COL_HEAD}>Socials + contact</h2>

            <nav aria-label="Social and contact">
              <ul className="mt-4 flex flex-col">
                {LINKS.map((link) => (
                  <li key={link.label} className="border-b border-[var(--rule-dk)] last:border-b-0">
                    <a
                      href={link.href}
                      className="label block py-4 break-words text-[var(--bone-72)] transition-colors duration-[var(--d-fast)] ease-[var(--ease-out)] hover:text-orange"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          {/* 3 — the order block. Full width on mobile, full column height on desktop. */}
          <div className="flex lg:border-l lg:border-[var(--rule-dk)] lg:pl-[clamp(24px,3vw,56px)]">
            <a
              href={`#${SECTION_ID.lineup}`}
              className="flex w-full flex-col justify-between gap-10 bg-orange text-bone transition-colors duration-[var(--d-fast)] ease-[var(--ease-out)] hover:bg-orange-deep"
              style={{ padding: 'clamp(24px,4vw,40px)', minHeight: 'clamp(200px,34vw,280px)' }}
            >
              <span
                className="display block"
                style={{ fontSize: 'var(--t-section)', lineHeight: 0.9 }}
              >
                Order now
              </span>
              <span className="flex items-end justify-between gap-4">
                <span className="label">Pickup or delivery · 6 minutes on the pass</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 leading-none"
                  style={{ fontSize: '1.25rem' }}
                >
                  →
                </span>
              </span>
            </a>
          </div>
        </div>

        {/* ---- legal ------------------------------------------------------- */}
        <div
          className="flex flex-col gap-3 border-t border-[var(--rule-dk)] pt-8 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8"
          style={{ marginTop: 'clamp(48px,7vw,88px)' }}
        >
          <p className="micro text-[var(--bone-40)]">
            © 2026 All Star Burgers · All rights reserved · Privacy · Accessibility
          </p>
          <p className="text-[length:var(--t-micro)] leading-[1.4] tracking-[0.02em] text-[var(--bone-40)] sm:shrink-0 sm:text-right">
            A fictional brand, built as a demo.
          </p>
        </div>
      </div>
    </footer>
  )
}
