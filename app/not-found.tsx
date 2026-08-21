import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ink px-6 text-center">
      <h1 style={{ fontSize: 'var(--t-section)' }}>Off the board.</h1>
      <p className="body-copy text-[var(--bone-72)]">That page isn&apos;t on the menu.</p>
      <Link href="/" className="label text-orange">
        Back to the counter
      </Link>
    </div>
  )
}
