'use client'

import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BEATS, COMBO_PUSH, MOBILE_QUERY, type SceneId } from '@/lib/scroll-map'
import { beat, clamp01, damp, easeOut, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { useViewportUnits } from './useDomSync'

/**
 * The All Star combo box.
 *
 * The brief calls for a 72-frame image sequence here. With no way to shoot or
 * render one, this is real geometry instead — which is safe precisely because
 * the box is rigid printed board, not food. Nothing here is lit: every face
 * carries a baked tint that fakes a key from the upper left, matching the
 * "already lit photography" rule the food layers follow.
 *
 * Contents stay photographic — they are cutout planes that counter-rotate to
 * face the camera while sitting in the box's local space.
 */

const W = 1.55
const D = 1.05
const H = 0.62
const LID_OPEN = -2.02

/** baked face tints — key from upper-left, deep falloff */
const TINT = {
  lidTop: 1.0,
  lidUnder: 0.46,
  front: 0.74,
  back: 0.44,
  left: 0.88,
  right: 0.54,
  floor: 0.5,
  inner: 0.58,
} as const

const grey = (v: number) => new THREE.Color(v, v, v)

function usePrintTexture() {
  const tex = useRef<THREE.CanvasTexture | null>(null)
  const canvas = useMemo(() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 700
    return c
  }, [])

  const draw = useMemo(
    () => () => {
      if (!canvas) return
      const ctx = canvas.getContext('2d')!
      const { width: w, height: h } = canvas
      ctx.fillStyle = '#cfa877'
      ctx.fillRect(0, 0, w, h)
      // board fibre
      for (let i = 0; i < 5200; i++) {
        ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 90},${Math.random() > 0.5 ? 235 : 80},${180},0.045)`
        ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 1)
      }
      ctx.textAlign = 'center'
      ctx.fillStyle = '#D91F2C'
      const face = 'var(--font-display), Anton, Impact, sans-serif'
      ctx.font = `128px ${face}`
      ctx.fillText('ALL ★ STAR', w / 2, h * 0.34)
      ctx.font = `128px ${face}`
      ctx.fillText('BURGERS', w / 2, h * 0.53)
      ctx.strokeStyle = 'rgba(217,31,44,0.55)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(w * 0.24, h * 0.63)
      ctx.lineTo(w * 0.76, h * 0.63)
      ctx.stroke()
      ctx.fillStyle = 'rgba(60,32,18,0.78)'
      ctx.font = `34px Inter, system-ui, sans-serif`
      ctx.letterSpacing = '10px'
      ctx.fillText('MADE FRESH. MADE BOLD.', w / 2, h * 0.75)
      if (tex.current) tex.current.needsUpdate = true
    },
    [canvas],
  )

  const texture = useMemo(() => {
    if (!canvas) return null
    draw()
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    tex.current = t
    return t
  }, [canvas, draw])

  useEffect(() => {
    // Anton arrives after first paint — redraw once it's ready so the print is sharp
    if (typeof document === 'undefined' || !('fonts' in document)) return
    let alive = true
    document.fonts.ready.then(() => {
      if (alive) draw()
    })
    return () => {
      alive = false
    }
  }, [draw])

  return texture
}

function Face({
  size,
  position,
  rotation,
  map,
  tint,
  order = 0,
}: {
  size: [number, number]
  position: [number, number, number]
  rotation?: [number, number, number]
  map: THREE.Texture
  tint: number
  order?: number
}) {
  return (
    <mesh position={position} rotation={rotation} renderOrder={order}>
      <planeGeometry args={size} />
      <meshBasicMaterial
        map={map}
        color={grey(tint)}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

type Props = { scene: Extract<SceneId, 'combo' | 'shakes'> }

export default function ComboBox({ scene }: Props) {
  const kraft = useTexture('/textures/kraft.jpg') as THREE.Texture
  const props = useTexture([
    '/hero/burger-stack.webp',
    '/box/prop-fries.png',
    '/box/prop-shake.png',
  ]) as THREE.Texture[]
  const print = usePrintTexture()
  const units = useViewportUnits()

  const group = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const contents = useRef<THREE.Group>(null)
  const eased = useRef({ open: 0, yaw: 0, pitch: 0, push: 1 })

  useMemo(() => {
    ;[kraft, ...props].forEach((t) => {
      if (!t) return
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
    })
    if (kraft) {
      kraft.wrapS = kraft.wrapT = THREE.RepeatWrapping
      kraft.repeat.set(1.4, 1.4)
    }
  }, [kraft, props])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30)
    const world = units.toWorld(sceneSlot(scene).current)
    if (!world || !group.current || !lid.current) return

    const isMobile =
      typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
    const p = clamp01(sceneProgress(scene).current)

    let openT: number
    let yaw: number
    let pitch: number
    let push: number

    if (scene === 'combo') {
      openT = easeOut(beat(p, BEATS.combo.open))
      yaw = -0.52
      pitch = -0.36
      push = lerp(COMBO_PUSH.from, COMBO_PUSH.to, p)
    } else {
      // scene 04 is the same box played in reverse: it closes, and settles
      // straight-on so the printed lid reads as a hero shot.
      const closeT = easeOut(beat(p, BEATS.shakes.close))
      openT = 1 - closeT
      yaw = lerp(-0.52, 0, closeT)
      pitch = lerp(-0.36, -0.07, closeT)
      push = lerp(1, 1.12, p)
    }

    eased.current.open = damp(eased.current.open, openT, 7, dt)
    eased.current.yaw = damp(eased.current.yaw, yaw, 6, dt)
    eased.current.pitch = damp(eased.current.pitch, pitch, 6, dt)
    eased.current.push = damp(eased.current.push, push, 6, dt)

    const fit = Math.min(world.w / (W * 1.45), world.h / (H * 3.1))
    group.current.position.set(world.x, world.y, 0)
    group.current.rotation.set(eased.current.pitch, eased.current.yaw, 0)
    group.current.scale.setScalar(fit * eased.current.push)

    lid.current.rotation.x = LID_OPEN * eased.current.open

    if (contents.current) {
      // billboard the photographic contents against the box's own rotation
      const q = group.current.quaternion.clone().invert()
      contents.current.quaternion.copy(q)
      const rise = eased.current.open
      contents.current.position.y = lerp(-H * 0.32, H * 0.46, rise)
      contents.current.scale.setScalar(lerp(0.92, 1, rise))
      const mats = contents.current.children as THREE.Mesh[]
      mats.forEach((m, i) => {
        const mat = m.material as THREE.MeshBasicMaterial
        mat.opacity = clamp01((rise - i * 0.06) * 3)
      })
    }

    const settled =
      Math.abs(eased.current.open - openT) < 1e-4 &&
      Math.abs(eased.current.yaw - yaw) < 1e-4 &&
      Math.abs(eased.current.push - push) < 1e-4
    markBusy(`box:${scene}`, !settled)
  })

  if (!print) return null

  return (
    <group ref={group}>
      {/* --- base tray ------------------------------------------------- */}
      <Face size={[W, H]} position={[0, 0, D / 2]} map={kraft} tint={TINT.front} />
      <Face size={[W, H]} position={[0, 0, -D / 2]} map={kraft} tint={TINT.back} />
      <Face
        size={[D, H]}
        position={[-W / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        map={kraft}
        tint={TINT.left}
      />
      <Face
        size={[D, H]}
        position={[W / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        map={kraft}
        tint={TINT.right}
      />
      <Face
        size={[W, D]}
        position={[0, -H / 2, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        map={kraft}
        tint={TINT.floor}
      />
      {/* inner back wall, a shade darker, so the open box reads as a cavity */}
      <Face
        size={[W - 0.02, H - 0.02]}
        position={[0, 0, -D / 2 + 0.012]}
        map={kraft}
        tint={TINT.inner}
      />

      {/* --- contents: photographic, camera-facing --------------------- */}
      <group ref={contents}>
        <mesh position={[-0.42, 0, 0.12]} renderOrder={3}>
          <planeGeometry args={[0.62, 0.62 * (1186 / 890)]} />
          <meshBasicMaterial map={props[0]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[0.22, -0.06, 0.2]} renderOrder={4}>
          <planeGeometry args={[0.5, 0.5 * (627 / 861)]} />
          <meshBasicMaterial map={props[1]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[0.6, 0.08, 0.05]} renderOrder={2}>
          <planeGeometry args={[0.34, 0.34 * (959 / 525)]} />
          <meshBasicMaterial map={props[2]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      </group>

      {/* --- hinged lid ------------------------------------------------ */}
      <group ref={lid} position={[0, H / 2, -D / 2]}>
        <mesh position={[0, 0, D / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
          <planeGeometry args={[W, D]} />
          <meshBasicMaterial map={print} toneMapped={false} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -0.006, D / 2]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
          <planeGeometry args={[W, D]} />
          <meshBasicMaterial
            map={kraft}
            color={grey(TINT.lidUnder)}
            toneMapped={false}
            side={THREE.FrontSide}
          />
        </mesh>
        {/* lid lip so the closed box has thickness */}
        <mesh position={[0, -0.03, D]} renderOrder={6}>
          <planeGeometry args={[W, 0.06]} />
          <meshBasicMaterial map={kraft} color={grey(TINT.front)} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

useTexture.preload([
  '/textures/kraft.jpg',
  '/hero/burger-stack.webp',
  '/box/prop-fries.png',
  '/box/prop-shake.png',
])
