'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { usePathname } from 'next/navigation'
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import type { SceneId } from '@/lib/scroll-map'
import { isBusy, sceneSlot, setSceneActive, useActiveScenes } from './useSceneStore'
import { setFrameRequester } from './frame'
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
 * Which scenes may draw on the route the user is actually on.
 *
 * The scene store is module level and the canvas lives in the root layout, so
 * both survive a client-side navigation between / and /special. The sections do
 * not: their ScrollTriggers are killed on unmount, and killing a trigger fires
 * no onToggle, so a scene can arrive on the next page still believing it is
 * active — drawing into a rect that describes DOM which no longer exists.
 *
 * A route change therefore retires every scene still claiming the canvas at
 * that moment. They can only be the leaving route's: a fresh route lands at the
 * top of the page, and no box section is within range of the top. Each loses
 * its published rect and its claim, and a section that is genuinely still there
 * re-announces itself on its trigger's next toggle or refresh, republishing a
 * live rect with it. Rendering only scenes that own a rect closes the gap in
 * between, and the guard holds even if a section forgets to retire itself.
 */
function useLiveScenes(pathname: string): SceneId[] {
  const active = useActiveScenes()
  const seen = useRef(pathname)

  useLayoutEffect(() => {
    if (seen.current === pathname) return
    seen.current = pathname
    active.forEach((id) => {
      sceneSlot(id).current = null
      setSceneActive(id, false)
    })
  }, [pathname, active])

  return active.filter((id) => sceneSlot(id).current !== null)
}

/**
 * Each in-range scene renders itself, rather than one winner being picked from
 * the active set. Two scenes can legitimately overlap at a section boundary,
 * and each draws into its own published slot — the off-screen one simply lands
 * outside the frustum.
 *
 * Only the box scenes live in WebGL. The dishes are scrubbed image sequences
 * (see components/scene/SequenceFlight.tsx) — the film is photography, and
 * photography beats geometry for food every time. The box is the same box on
 * both routes; only what is packed into it differs.
 */
function Scenes({ pathname }: { pathname: string }) {
  const live = useLiveScenes(pathname)
  return (
    <>
      {live.includes('combo') && <ComboBox scene="combo" />}
      {live.includes('shakes') && <ComboBox scene="shakes" />}
      {live.includes('thaliPack') && <ComboBox scene="thaliPack" pack="thali" />}
      {live.includes('thaliSeal') && <ComboBox scene="thaliSeal" pack="thali" />}
    </>
  )
}

export default function Stage() {
  // read outside the Canvas: the router's context belongs to the DOM tree, and
  // this way a scene toggle re-renders only the scene list, not the canvas
  const pathname = usePathname()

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
          <Scenes pathname={pathname} />
        </Suspense>
      </Canvas>
    </div>
  )
}
