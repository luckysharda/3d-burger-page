type Props = { className?: string }

/**
 * "ALL STAR BURGERS" as a block wordmark.
 *
 * Set live in the display face (Anton) rather than an outlined path so it needs
 * no extra font file and stays crisp at every size. `textLength` +
 * `lengthAdjust="spacingAndGlyphs"` pins the drawing to the viewBox, so the
 * lockup occupies exactly the same box whether Anton has loaded or the system
 * fallback is still standing in — no reflow, no layout jump, no overflow.
 *
 * Fills with `currentColor`, so the parent decides ink or bone.
 * Sized by height: give it `h-3.5` and the width follows the ratio.
 */
export default function Wordmark({ className = '' }: Props) {
  return (
    <svg
      viewBox="0 0 364 32"
      role="img"
      className={className}
      preserveAspectRatio="xMinYMid meet"
      focusable="false"
    >
      <title>All Star Burgers</title>
      <text
        x="0"
        y="30"
        textLength="360"
        lengthAdjust="spacingAndGlyphs"
        fill="currentColor"
        style={{
          fontFamily: 'var(--font-display), ui-sans-serif, sans-serif',
          fontSize: '40px',
          fontWeight: 400,
          letterSpacing: '0.08em',
        }}
      >
        ALL STAR BURGERS
      </text>
    </svg>
  )
}
