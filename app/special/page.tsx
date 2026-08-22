import type { Metadata } from 'next'

import ThaliHero from '@/components/sections/thali/ThaliHero'
import ThaliSpin from '@/components/sections/thali/ThaliSpin'
import ThaliSpread from '@/components/sections/thali/ThaliSpread'
import ThaliPack from '@/components/sections/thali/ThaliPack'
import ThaliSeal from '@/components/sections/thali/ThaliSeal'
import Marquee from '@/components/sections/Marquee'
import Footer from '@/components/sections/Footer'
import ThaliFlight from '@/components/scene/ThaliFlight'

const TITLE = 'Chaisto Special — Rajasthan on a Plate'
const DESCRIPTION =
  'The Chaisto Special: a Rajasthani bejad roti thali. Millet-and-wheat roti off the griddle with gatte ki sabzi, lehsun ki chutney, hari chutney and set dahi — boxed, sealed and out the window.'

/**
 * Metadata is declared here rather than in a route layout: this page has no
 * chrome of its own, so a layout would exist only to carry these fields.
 *
 * `openGraph` is written out in full. Next merges metadata per key, not per
 * field, so a partial object here would drop the root layout's og title and
 * type — and omitting it entirely would leave the burger's /og-card.jpg on a
 * page about the thali. The image path stays relative; the root layout's
 * `metadataBase` resolves it.
 */
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    images: ['/og-thali.jpg'],
    type: 'website',
  },
}

/**
 * /special — the Chaisto Special.
 *
 * Same machine as the home page, new dish: one persistent thali on a fixed
 * canvas, flown between the slots these sections mark. ThaliFlight mounts last
 * for the same reason BurgerFlight does on `/` — it portals its canvas to the
 * body, so its position in this tree is about mount order, not layout, and the
 * sections must have registered their slots before it takes its first tick.
 *
 * Marquee and Footer are the home page's, unchanged: the band and the counter
 * are the site's, not one dish's.
 */
export default function SpecialPage() {
  return (
    <>
      <ThaliHero />
      <ThaliSpin />
      <ThaliSpread />
      <ThaliPack />
      <ThaliSeal />
      <Marquee />
      <Footer />
      <ThaliFlight />
    </>
  )
}
