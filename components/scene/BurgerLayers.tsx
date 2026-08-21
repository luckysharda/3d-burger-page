'use client'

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
  DOLLY,
  EXPLODE_PULLBACK,
  LAYER_STAGGER,
  MOBILE_QUERY,
  SPIN,
  type SceneId,
} from '@/lib/scroll-map'
import { beat, clamp01, damp, easeOut, easeSeparate, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { preloadTextures, useTextures } from './useTextures'
import { useViewportUnits } from './useDomSync'

const SPAN = 1 - (LAYERS.length - 1) * LAYER_STAGGER

/**
 * A cheap radial falloff, drawn once, used as the contact shadow under the stack.
 * Plain black at varying alpha — a shadow is an absence of light, not a palette
 * colour, and a 2D canvas cannot read `var()` anyway.
 */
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
  const textures = useTextures(urls)
  const shadowTex = useShadowTexture()
  const units = useViewportUnits()
  const invalidate = useThree((st) => st.invalidate)

  const group = useRef<THREE.Group>(null)
  const meshes = useRef<THREE.Mesh[]>([])
  const shadow = useRef<THREE.Mesh>(null)
  /** eased state we damp towards the scroll target, so a stopped scrub still lands */
  const eased = useRef({ y: LAYERS.map((l) => l.restY), scale: 1, spin: 0 })

  // demand frameloop: textures resolving is not a scroll event, so ask for one frame
  useEffect(() => {
    invalidate()
  }, [invalidate, textures])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30)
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

    let scaleTarget = 1
    let explodeT = 1
    let spinTarget = 0
    let dollyDrift = 0

    if (scene === 'smash') {
      const d = easeOut(beat(p, BEATS.smash.dolly))
      explodeT = beat(p, BEATS.smash.explode)
      const sep = easeSeparate(explodeT)

      // Two motions compose, exactly as they do in the reference film: the
      // camera pushes in on the assembled sandwich, then retreats while the
      // layers part. On screen the stack only grows ~1.3x even though the
      // layers separate to ~2.3x — the retreat is what makes room for them.
      const dolly = lerp(DOLLY.scaleFrom, isMobile ? DOLLY.scaleToMobile : DOLLY.scaleTo, d)
      scaleTarget = dolly * lerp(EXPLODE_PULLBACK.from, EXPLODE_PULLBACK.to, sep)

      // A slow turn that runs through the whole separation and keeps going as
      // the copy lands. Never a snap, never a wobble.
      spinTarget = SPIN.radians * easeOut(clamp01(p * 1.1))

      group.current.position.x = world.x
      dollyDrift = fit * DOLLY.driftY * d
    } else {
      // The Stack: a technical drawing. Already exploded, square to camera.
      group.current.position.set(world.x, world.y, 0)
    }

    eased.current.scale = damp(eased.current.scale, scaleTarget, 6, dt)
    eased.current.spin = damp(eased.current.spin, spinTarget, 5, dt)

    // the stack view fits its *exploded* extent to the slot instead
    const base = scene === 'stack' ? fit / EXPLODED_HEIGHT : fit * eased.current.scale
    group.current.scale.setScalar(base)
    group.current.rotation.y = eased.current.spin
    // the exploded box is not centred on y = 0, so re-centre it inside the slot
    group.current.position.y =
      scene === 'stack'
        ? world.y - EXPLODED_CENTER * base
        : world.y + dollyDrift - clamp01(explodeT) * EXPLODED_CENTER * base

    let settled = true
    const sinSpin = Math.sin(eased.current.spin)

    for (let i = 0; i < LAYERS.length; i++) {
      const l = LAYERS[i]
      const mesh = meshes.current[i]
      if (!mesh) continue

      // per-layer stagger: the crown leaves first, the heel last
      const t = easeSeparate(clamp01((explodeT - i * LAYER_STAGGER) / SPAN))
      const targetY = lerp(l.restY, l.explodeY, t)

      const ny = damp(eased.current.y[i], targetY, 5.5, dt)
      if (Math.abs(ny - targetY) > 1e-4) settled = false
      eased.current.y[i] = ny

      // The z offsets exist for render order and dolly parallax. Left alone they
      // would shear the column sideways once the group turns, so each layer is
      // counter-translated along x by exactly what the rotation would displace
      // it — the stack stays on one vertical axis at every angle. "Maintaining
      // alignment" is the whole point of an exploded view.
      mesh.position.set(-l.z * sinSpin, ny, l.z)
      mesh.rotation.z = 0
    }

    // contact shadow softens and spreads as the stack lifts apart
    if (shadow.current) {
      const t = easeSeparate(clamp01(explodeT))
      shadow.current.position.y = LAYERS[LAYERS.length - 1].restY - 0.14
      shadow.current.scale.set(lerp(1, 1.45, t), lerp(1, 1.3, t), 1)
      const mat = shadow.current.material as THREE.MeshBasicMaterial
      mat.opacity = lerp(scene === 'stack' ? 0.28 : 0.62, 0.1, t)
    }

    if (Math.abs(eased.current.scale - scaleTarget) > 1e-4) settled = false
    if (Math.abs(eased.current.spin - spinTarget) > 1e-4) settled = false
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

preloadTextures(LAYERS.map((l) => LAYER_SRC(l)))
