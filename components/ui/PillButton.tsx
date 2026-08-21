import Link from 'next/link'
import type { ComponentProps } from 'react'

type Props = { href: string; children: React.ReactNode } & Omit<
  ComponentProps<typeof Link>,
  'href' | 'children'
>

/** Primary CTA. --orange fill, --bone label, radius 4px. The only pill on the page. */
export default function PillButton({ href, children, className = '', ...rest }: Props) {
  return (
    <Link
      href={href}
      {...rest}
      className={`label inline-flex items-center justify-center bg-orange px-6 py-3 text-bone transition-[background-color,transform] duration-[var(--d-fast)] ease-[var(--ease-out)] hover:-translate-y-px hover:bg-orange-deep active:translate-y-0 sm:px-7 ${className}`}
      style={{ borderRadius: 'var(--radius-pill)' }}
    >
      {children}
    </Link>
  )
}
