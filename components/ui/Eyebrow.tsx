type Props = {
  /** hero variant: an orange dash then the label */
  dash?: boolean
  /** scene variant: a numeral then a hairline rule that draws from the left */
  numeral?: string
  children?: React.ReactNode
  tone?: 'dark' | 'light'
  className?: string
}

/**
 *  ▬▬▬  ALL STAR BURGERS      (dash)
 *  01 ─────────────────       (numeral + drawn rule)
 */
export default function Eyebrow({ dash, numeral, children, tone = 'light', className = '' }: Props) {
  const muted = tone === 'light' ? 'text-[var(--bone-40)]' : 'text-[var(--ink-40)]'
  const rule = tone === 'light' ? 'bg-[var(--rule-dk)]' : 'bg-[var(--rule)]'

  if (numeral) {
    return (
      <div className={`flex items-center gap-4 ${className}`}>
        <span className={`eyebrow ${muted} font-body`}>{numeral}</span>
        <span
          data-eyebrow-rule
          className={`h-px flex-1 origin-left ${rule}`}
          style={{ maxWidth: '11rem' }}
        />
        {children ? <span className={`eyebrow ${muted}`}>{children}</span> : null}
      </div>
    )
  }

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {dash !== false && <span className="h-0.5 w-7 shrink-0 bg-orange" />}
      <span className={`eyebrow ${tone === 'light' ? 'text-bone' : 'text-ink'}`}>{children}</span>
    </div>
  )
}
