'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect } from 'react'
import { isBusy, useActiveScenes } from './useSceneStore'
import { setFrameRequester } from './frame'
import BurgerLayers from './BurgerLayers'
import ComboBox from './ComboBox'

/**
 * frameloop="demand" means nothing renders unless something asks. Scroll asks
 * via invalidateStage(); anything still easing towards its target keeps asking
 * here until it settles, so a scrub that stops mid-explode still finishes.
 */
function RenderPump() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    setFrameRequester(invalidate)
    invalidate()
    return () => setFrameRequester(null)
  }, [invalidate])
  useFrame(() => {
    if (isBusy()) invalidate()
  })
  return null
}

/**
 * Each in-range scene renders itself, rather than one winner being picked from
 * the active set. Two scenes can legitimately overlap at a section boundary,
 * and each draws into its own published slot — the off-screen one simply lands
 * outside the frustum. Picking a winner meant whichever lost went blank.
 */
function Scenes() {
  const active = useActiveScenes()
  return (
    <>
      {active.includes('smash') && <BurgerLayers scene="smash" />}
      {active.includes('stack') && <BurgerLayers scene="stack" />}
      {active.includes('combo') && <ComboBox scene="combo" />}
      {active.includes('shakes') && <ComboBox scene="shakes" />}
    </>
  )
}

export default function Stage() {
  return (
    /* z-[1] is load-bearing: section backgrounds paint below it, section copy
       above it (z-10). A negative z-index would put the canvas under the opaque
       section backgrounds and nothing would ever be visible. */
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1]"
      style={{ contain: 'layout paint style' }}
    >
      <Canvas
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        }}
        camera={{ fov: 35, position: [0, 0, 6], near: 0.1, far: 40 }}
        frameloop="demand"
        style={{ width: '100%', height: '100%' }}
      >
        <RenderPump />
        {/* The photography is already lit. No lights, no environment map —
            any PBR shading here would double-light the food. */}
        <Suspense fallback={null}>
          <Scenes />
        </Suspense>
      </Canvas>
    </div>
  )
}
