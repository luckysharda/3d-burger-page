'use client'

import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  BURGER,
  EXPLODED_ASPECT,
  EXPLODED_CENTER,
  EXPLODED_HEIGHT,
  LAYERS,
  LAYER_SRC,
} from '@/lib/burger-layers'
import {
  BEATS,
  BREATH,
  DOLLY,
  LAYER_STAGGER,
  MOBILE_QUERY,
  type SceneId,
} from '@/lib/scroll-map'
import { beat, clamp01, damp, easeHeavy, easeOut, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { useViewportUnits } from './useDomSync'

const SPAN = 1 - (LAYERS.length - 1) * LAYER_STAGGER

/** A cheap radial falloff, drawn once, used as the contact shadow under the stack. */
function useShadowTexture() {
  return useMemo(() => {
    const size = 256
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(0,0,0,0.72)')
    g.addColorStop(0.45, 'rgba(0,0,0,0.34)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])
}

type Props = { scene: Extract<SceneId, 'smash' | 'stack'> }

export default function BurgerLayers({ scene }: Props) {
  const urls = useMemo(() => LAYERS.map((l) => LAYER_SRC(l)), [])
  const textures = useTexture(urls) as THREE.Texture[]
  const shadowTex = useShadowTexture()
  const units = useViewportUnits()
  const invalidate = useThree((st) => st.invalidate)

  const group = useRef<THREE.Group>(null)
  const meshes = useRef<THREE.Mesh[]>([])
  const shadow = useRef<THREE.Mesh>(null)
  /** eased state we damp towards the scroll target, so a stopped scrub still lands */
  const eased = useRef({ y: LAYERS.map((l) => l.restY), rot: LAYERS.map(() => 0), dolly: 1 })
  const clock = useRef(0)

  useMemo(() => {
    textures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      t.generateMipmaps = true
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.needsUpdate = true
    })
  }, [textures])

  // demand frameloop: textures resolving is not a scroll event, so ask for one frame
  useEffect(() => {
    invalidate()
  }, [invalidate, textures])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30)
    clock.current += dtRaw
    const slot = sceneSlot(scene).current
    const world = units.toWorld(slot)
    if (!world || !group.current) return

    const isMobile =
      typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
    const p = clamp01(sceneProgress(scene).current)

    // ---- base fit ----------------------------------------------------------
    // smash: the ASSEMBLED sandwich is contained by the slot, then dollied.
    // stack: the EXPLODED bounding box is contained by the slot, so a slot given
    //        aspect EXPLODED_ASPECT is filled exactly and the DOM callouts line up.
    const boxAspect = scene === 'stack' ? EXPLODED_ASPECT : BURGER.aspect
    const fit = Math.min(world.w / boxAspect, world.h)

    let dollyTarget = 1
    let explodeT = 1
    let rotAmount = 1
    let breathe = 0
    let dollyDrift = 0

    if (scene === 'smash') {
      const d = easeOut(beat(p, BEATS.smash.dolly))
      dollyTarget = lerp(DOLLY.scaleFrom, isMobile ? DOLLY.scaleToMobile : DOLLY.scaleTo, d)
      explodeT = beat(p, BEATS.smash.explode)
      // once the copy lands the layers only breathe — one thing moves per beat
      const landed = beat(p, BEATS.smash.copy)
      breathe = landed * BREATH.amplitude
      group.current.position.x = world.x
      // The stack grows asymmetrically as it opens — the top bun travels +46%
      // while the heel only travels -28% — so the exploded box's centre drifts
      // upward. Compensate, or the crown clips off the top of the frame.
      dollyDrift = fit * DOLLY.driftY * d
    } else {
      // The Stack: a technical drawing. Already exploded, no rotation, no dolly.
      dollyTarget = 1
      explodeT = 1
      rotAmount = 0
      group.current.position.set(world.x, world.y, 0)
    }

    eased.current.dolly = damp(eased.current.dolly, dollyTarget, 6, dt)
    // the stack view fits its *exploded* extent to the slot instead
    const base = scene === 'stack' ? fit / EXPLODED_HEIGHT : fit * eased.current.dolly
    group.current.scale.setScalar(base)
    // the exploded box is not centred on y = 0, so re-centre it inside the slot
    group.current.position.y =
      scene === 'stack'
        ? world.y - EXPLODED_CENTER * base
        : world.y + dollyDrift - clamp01(explodeT) * EXPLODED_CENTER * base

    let settled = true

    for (let i = 0; i < LAYERS.length; i++) {
      const l = LAYERS[i]
      const mesh = meshes.current[i]
      if (!mesh) continue

      const t = easeHeavy(clamp01((explodeT - i * LAYER_STAGGER) / SPAN))
      let targetY = lerp(l.restY, l.explodeY, t)
      if (breathe > 0) {
        const phase = (clock.current / BREATH.periodSec) * Math.PI * 2 + i * 0.7
        targetY += Math.sin(phase) * breathe
      }
      const targetRot = l.rotZRad * t * rotAmount

      const ny = damp(eased.current.y[i], targetY, 5.5, dt)
      const nr = damp(eased.current.rot[i], targetRot, 5.5, dt)
      if (Math.abs(ny - targetY) > 1e-4 || Math.abs(nr - targetRot) > 1e-4) settled = false
      eased.current.y[i] = ny
      eased.current.rot[i] = nr

      mesh.position.set(0, ny, l.z)
      mesh.rotation.z = nr
    }

    // contact shadow softens and spreads as the stack lifts apart
    if (shadow.current) {
      const t = clamp01(explodeT)
      shadow.current.position.y = LAYERS[LAYERS.length - 1].restY - 0.14
      shadow.current.scale.set(lerp(1, 1.5, t), lerp(1, 1.35, t), 1)
      const mat = shadow.current.material as THREE.MeshBasicMaterial
      mat.opacity = lerp(scene === 'stack' ? 0.28 : 0.62, 0.14, t)
    }

    if (Math.abs(eased.current.dolly - dollyTarget) > 1e-4) settled = false
    if (breathe > 0) settled = false
    markBusy(`burger:${scene}`, !settled)
  })

  return (
    <group ref={group}>
      <mesh ref={shadow} position={[0, -0.5, -0.5]} renderOrder={-1}>
        <planeGeometry args={[BURGER.width * 1.35, BURGER.width * 0.5]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          depthWrite={false}
          toneMapped={false}
          opacity={0.6}
        />
      </mesh>

      {LAYERS.map((l, i) => (
        <mesh
          key={l.id}
          ref={(m) => {
            if (m) meshes.current[i] = m
          }}
          position={[0, l.restY, l.z]}
          renderOrder={i}
        >
          <planeGeometry args={[l.w, l.h]} />
          <meshBasicMaterial
            map={textures[i]}
            transparent
            toneMapped={false}
            depthWrite={false}
            alphaTest={0.01}
            side={THREE.FrontSide}
          />
        </mesh>
      ))}
    </group>
  )
}

useTexture.preload(LAYERS.map((l) => LAYER_SRC(l)))
