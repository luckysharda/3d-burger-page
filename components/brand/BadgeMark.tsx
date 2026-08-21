type Props = {
  /**
   * Intrinsic box in px. The mark is pure viewBox geometry, so a Tailwind
   * `h-* w-*` pair on `className` overrides this for responsive lockups.
   */
  size?: number
  className?: string
}

/**
 * The decal. A flat red disc, a hairline bone ring set in from the edge, and a
 * five-point bone star. No gradients, no shadow — it reads like it was screen
 * printed onto the wrapper.
 *
 * Purely decorative: the accessible name for the lockup lives in Wordmark.
 */
export default function BadgeMark({ size = 44, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* red is packaging/brand only — never a button */}
      <circle cx="22" cy="22" r="22" fill="var(--color-red)" />
      <circle cx="22" cy="22" r="17.5" fill="none" stroke="var(--color-bone)" strokeWidth="1.25" />
      <path
        d="M22 9.6 L24.79 18.16 L33.79 18.17 L26.52 23.47 L29.29 32.03 L22 26.75 L14.71 32.03 L17.48 23.47 L10.21 18.17 L19.21 18.16 Z"
        fill="var(--color-bone)"
      />
    </svg>
  )
}
