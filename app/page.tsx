import Hero from '@/components/sections/Hero'
import SceneSmash from '@/components/sections/SceneSmash'
import Stack from '@/components/sections/Stack'
import SceneCombo from '@/components/sections/SceneCombo'
import SceneShakes from '@/components/sections/SceneShakes'
import Lineup from '@/components/sections/Lineup'
import Marquee from '@/components/sections/Marquee'
import Footer from '@/components/sections/Footer'
import BurgerFlight from '@/components/scene/BurgerFlight'

export default function Page() {
  return (
    <>
      <Hero />
      <SceneSmash />
      <Stack />
      <SceneCombo />
      <SceneShakes />
      <Lineup />
      <Marquee />
      <Footer />
      <BurgerFlight />
    </>
  )
}
