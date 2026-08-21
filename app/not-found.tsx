import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ink px-6 text-center">
      <h1 style={{ fontSize: 'var(--t-section)' }}>Off the board.</h1>
      <p className="body-copy text-[var(--bone-72)]">That page isn&apos;t on the menu.</p>
      {/* min-h-11 = 44px: `.label` (11px / 1.2) is only ~13px tall on its own,
          well under the minimum touch target on a phone. */}
      <Link href="/" className="label inline-flex min-h-11 items-center text-orange">
        Back to the counter
      </Link>
    </div>
  )
}
