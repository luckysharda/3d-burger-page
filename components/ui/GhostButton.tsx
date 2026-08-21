import Link from 'next/link'

type Props = {
  href: string
  children: React.ReactNode
  className?: string
  full?: boolean
}

/** Secondary CTA. Transparent, 1px currentColor at 40%, square corners. */
export default function GhostButton({ href, children, className = '', full }: Props) {
  return (
    <Link
      href={href}
      className={`label inline-flex items-center justify-center border border-current/40 px-6 py-3 transition-[background-color,border-color] duration-[var(--d-fast)] ease-[var(--ease-out)] hover:border-current hover:bg-current/6 sm:px-7 ${
        full ? 'w-full' : ''
      } ${className}`}
    >
      {children}
    </Link>
  )
}
