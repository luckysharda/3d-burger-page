import type { Metadata, Viewport } from 'next'
import { Anton, Inter, Yellowtail } from 'next/font/google'
import '@/styles/globals.css'
import SmoothScroll from '@/components/scene/SmoothScroll'
import Nav from '@/components/nav/Nav'
import StageMount from '@/components/scene/StageMount'


const display = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-anton',
  display: 'swap',
})

// The signboard sets "Chaisto" in a brush script, not in the display face. The
// logotype follows the signboard; headlines stay Anton.
const script = Yellowtail({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-script',
  display: 'swap',
})

const body = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://chaisto.example'),
  title: 'Chaisto — Made Fresh. Made Bold.',
  description:
    'Buttermilk-brined chicken, fried crisp and stacked to order — out the window in six minutes. Burgers, loaded fries and overtime shakes. Open till 2am, every night.',
  openGraph: {
    title: 'Chaisto — Made Fresh. Made Bold.',
    description: 'Buttermilk-brined chicken, fried crisp and stacked to order — out the window in six minutes.',
    images: ['/og-card.jpg'],
    type: 'website',
  },
}

export const viewport: Viewport = {
  // The one literal in this file, and unavoidable: a <meta name="theme-color">
  // is read by the browser chrome, which never resolves var(). It is --color-ink's
  // own value — keep the two in step if the token ever moves.
  themeColor: '#0B0B0C',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${script.variable}`}>
      <body>
        <a
          href="#main"
          className="label sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-orange focus:px-4 focus:py-3 focus:text-bone"
        >
          Skip to content
        </a>
        <StageMount />
        <Nav />
        <SmoothScroll>
          <main id="main">{children}</main>
        </SmoothScroll>
      </body>
    </html>
  )
}
