import type { ElementType, FunctionComponent, HTMLAttributes } from 'react'

type Props = {
  as?: ElementType
  /** each entry becomes its own masked line */
  lines: string[]
  size?: 'mega' | 'display' | 'section'
  className?: string
  lineClassName?: string
}

/**
 * Headline set in the display face and split into per-line mask elements.
 * GSAP animates `clip-path: inset(100% 0 0 0)` → `inset(0)` on [data-mask-line].
 * Without JS the lines are simply visible — the markup is the fallback.
 */
export default function DisplayHeading({
  as = 'h2',
  lines,
  size = 'display',
  className = '',
  lineClassName = '',
}: Props) {
  // `as` is always an intrinsic tag; this cast lets TS check the props we pass.
  const Tag = as as unknown as FunctionComponent<HTMLAttributes<HTMLElement>>
  const fs = size === 'mega' ? 'var(--t-mega)' : size === 'section' ? 'var(--t-section)' : 'var(--t-display)'
  const lh = size === 'mega' ? 0.86 : size === 'section' ? 0.92 : 0.88
  return (
    <Tag className={className} style={{ fontSize: fs, lineHeight: lh }}>
      {lines.map((line) => (
        <span key={line} className="block overflow-hidden">
          <span data-mask-line className={`mask-line ${lineClassName}`}>
            {line}
          </span>
        </span>
      ))}
    </Tag>
  )
}
