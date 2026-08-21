'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BEATS, COMBO_PUSH, MOBILE_QUERY, type SceneId } from '@/lib/scroll-map'
import { beat, clamp01, damp, easeOut, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { preloadTextures, useTexture, useTextures } from './useTextures'
import { useViewportUnits } from './useDomSync'

/**
 * The All Star combo box — a printed clamshell tray with a hinged lid.
 *
 * The brief calls for a 72-frame image sequence here. With no way to shoot or
 * render one, this is real geometry instead — safe precisely because the box is
 * rigid printed board, not food. Nothing is lit: every face carries a baked tint
 * faking a key from the upper left, the same "already lit" rule the food follows.
 *
 * The contents stay photographic. They sit in the tray's local space, so the
 * box's own walls occlude them correctly, but they counter-rotate to face the
 * camera and rise clear of the rim as the lid swings back.
 */

const W = 1.72 // across
const D = 1.16 // front to back
const H = 0.46 // wall height — a burger clamshell is shallow
const LID_OPEN = -2.16
const HINGE_Z = -D / 2

/** baked face tints — hard key from the upper left, deep falloff */
const TINT = {
  lidUnder: 0.5,
  front: 0.78,
  back: 0.4,
  left: 0.92,
  right: 0.52,
  floor: 0.44,
  rim: 0.98,
} as const

const grey = (v: number) => new THREE.Color(v, v, v)

/**
 * Printed board: kraft ground plus the red brand lockup, on a canvas texture.
 *
 * The literals below are the one sanctioned exception to the no-hardcoded-colour
 * rule: CanvasRenderingContext2D cannot parse `var()`, and resolving tokens via
 * getComputedStyle here would run before the stylesheet is applied. `#D91F2C` is
 * `--color-red`; the kraft browns are packaging stock, not part of the palette.
 */
function usePrint(kind: 'lid' | 'front') {
  const tex = useRef<THREE.CanvasTexture | null>(null)

  const canvas = useMemo(() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = kind === 'lid' ? 700 : 200
    return c
  }, [kind])

  const draw = useMemo(
    () => () => {
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width: w, height: h } = canvas
      ctx.fillStyle = '#cda476'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 4000; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,240,210,0.05)' : 'rgba(70,45,25,0.05)'
        ctx.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 7, 1)
      }
      const face = 'Anton, Impact, Haettenschweiler, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#D91F2C'

      if (kind === 'lid') {
        ctx.font = `112px ${face}`
        ctx.fillText('ALL ★ STAR', w / 2, h * 0.33)
        ctx.fillText('BURGERS', w / 2, h * 0.54)
        ctx.strokeStyle = 'rgba(217,31,44,0.5)'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(w * 0.26, h * 0.66)
        ctx.lineTo(w * 0.74, h * 0.66)
        ctx.stroke()
        ctx.fillStyle = 'rgba(58,30,16,0.8)'
        ctx.font = '36px Inter, system-ui, sans-serif'
        ctx.letterSpacing = '12px'
        ctx.fillText('MADE FRESH. MADE BOLD.', w / 2, h * 0.79)
      } else {
        ctx.font = `104px ${face}`
        ctx.fillText('ALL ★ STAR · BURGERS', w / 2, h * 0.7)
      }
      if (tex.current) tex.current.needsUpdate = true
    },
    [canvas, kind],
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
    if (typeof document === 'undefined' || !('fonts' in document)) return
    let alive = true
    // Anton lands after first paint — redraw so the print is not the fallback face
    document.fonts.ready.then(() => {
      if (alive) draw()
    })
    return () => {
      alive = false
    }
  }, [draw])

  return texture
}

/** Soft elliptical falloff so the box sits on the counter instead of floating. */
function useGroundTexture() {
  return useMemo(() => {
    if (typeof document === 'undefined') return null
    const s = 256
    const c = document.createElement('canvas')
    c.width = c.height = s
    const ctx = c.getContext('2d')
    if (!ctx) return null
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(0,0,0,0.8)')
    g.addColorStop(0.5, 'rgba(0,0,0,0.3)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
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
  map?: THREE.Texture | null
  tint: number
  order?: number
}) {
  const color = useMemo(() => grey(tint), [tint])
  return (
    <mesh position={position} rotation={rotation} renderOrder={order}>
      <planeGeometry args={size} />
      <meshBasicMaterial
        map={map ?? null}
        color={color}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/**
 * Plane size for a photo cutout: the width is a design decision, the height
 * comes from the image itself. Hard-coding the ratio means it silently goes
 * wrong the moment an asset is re-exported at a different size.
 */
function planeSize(tex: THREE.Texture | undefined, width: number): [number, number] {
  const img = tex?.image as { width?: number; height?: number } | undefined
  const ratio = img?.width && img?.height ? img.height / img.width : 1
  return [width, width * ratio]
}

type Props = { scene: Extract<SceneId, 'combo' | 'shakes'> }

export default function ComboBox({ scene }: Props) {
  const kraft = useTexture('/textures/kraft.jpg')
  const food = useTextures([
    '/hero/burger-stack.webp',
    '/box/prop-fries.webp',
    '/box/prop-shake.webp',
  ])
  const lidPrint = usePrint('lid')
  const frontPrint = usePrint('front')
  const ground = useGroundTexture()
  const units = useViewportUnits()
  const invalidate = useThree((st) => st.invalidate)

  const group = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const contents = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const eased = useRef({ open: 0, yaw: -0.34, pitch: 0.46, push: 1 })
  const billboardQ = useRef(new THREE.Quaternion())

  useMemo(() => {
    if (!kraft) return
    kraft.wrapS = kraft.wrapT = THREE.RepeatWrapping
    kraft.repeat.set(1.6, 1.6)
  }, [kraft])

  useEffect(() => {
    invalidate()
  }, [invalidate, food, lidPrint])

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
      yaw = -0.34
      pitch = 0.46
      push = lerp(COMBO_PUSH.from, COMBO_PUSH.to, p)
    } else {
      // scene 04 is the same box in reverse: it closes and settles straight-on,
      // so the printed lid lands as a hero shot on the final frame.
      const closeT = easeOut(beat(p, BEATS.shakes.close))
      openT = 1 - closeT
      yaw = lerp(-0.34, 0, closeT)
      pitch = lerp(0.46, 0.3, closeT)
      push = lerp(0.98, 1.14, p)
    }

    eased.current.open = damp(eased.current.open, openT, 7, dt)
    eased.current.yaw = damp(eased.current.yaw, yaw, 6, dt)
    eased.current.pitch = damp(eased.current.pitch, pitch, 6, dt)
    eased.current.push = damp(eased.current.push, push, 6, dt)

    // fit the tray plus its swung-open lid inside the published slot
    const fit = Math.min(world.w / (W * (isMobile ? 1.3 : 1.12)), world.h / (isMobile ? 1.7 : 1.8))
    group.current.position.set(world.x, world.y - fit * 0.08, 0)
    group.current.rotation.set(eased.current.pitch, eased.current.yaw, 0)
    group.current.scale.setScalar(fit * eased.current.push)

    lid.current.rotation.x = LID_OPEN * eased.current.open

    if (contents.current) {
      contents.current.quaternion.copy(
        billboardQ.current.copy(group.current.quaternion).invert(),
      )
      const rise = eased.current.open
      contents.current.position.y = lerp(-H * 0.5, H * 0.78, rise)
      contents.current.position.z = lerp(0, 0.12, rise)
      contents.current.scale.setScalar(lerp(0.86, 1, rise))
      contents.current.children.forEach((child, i) => {
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
        mat.opacity = clamp01((rise - i * 0.05) * 3.2)
      })
    }

    if (shadow.current) {
      const mat = shadow.current.material as THREE.MeshBasicMaterial
      mat.opacity = lerp(0.62, 0.44, eased.current.open)
    }

    const settled =
      Math.abs(eased.current.open - openT) < 1e-4 &&
      Math.abs(eased.current.yaw - yaw) < 1e-4 &&
      Math.abs(eased.current.push - push) < 1e-4
    markBusy(`box:${scene}`, !settled)
  })

  return (
    <group ref={group}>
      {/* counter contact shadow */}
      <mesh
        ref={shadow}
        position={[0, -H / 2 - 0.012, 0.06]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={-2}
      >
        <planeGeometry args={[W * 1.5, D * 2.1]} />
        <meshBasicMaterial
          map={ground}
          transparent
          toneMapped={false}
          depthWrite={false}
          opacity={0.6}
        />
      </mesh>

      {/* --- tray ---------------------------------------------------------- */}
      <Face
        size={[W, D]}
        position={[0, -H / 2, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        map={kraft}
        tint={TINT.floor}
      />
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

      {/* front wall, carrying the printed strap */}
      <Face size={[W, H]} position={[0, 0, D / 2]} map={kraft} tint={TINT.front} order={7} />
      <mesh position={[0, -H * 0.06, D / 2 + 0.004]} renderOrder={8}>
        <planeGeometry args={[W * 0.9, H * 0.4]} />
        <meshBasicMaterial
          map={frontPrint}
          transparent
          toneMapped={false}
          color={grey(TINT.front)}
        />
      </mesh>

      {/* rim highlights so the open edges catch the key */}
      <Face
        size={[W, 0.03]}
        position={[0, H / 2, D / 2 + 0.002]}
        rotation={[-Math.PI / 2, 0, 0]}
        map={kraft}
        tint={TINT.rim}
        order={9}
      />
      <Face
        size={[W, 0.03]}
        position={[0, H / 2, -D / 2 - 0.002]}
        rotation={[-Math.PI / 2, 0, 0]}
        map={kraft}
        tint={0.66}
        order={-1}
      />

      {/* --- contents: photographic, camera-facing -------------------------- */}
      <group ref={contents}>
        <mesh position={[-0.46, 0.06, -0.04]} renderOrder={3}>
          <planeGeometry args={planeSize(food[0], 0.72)} />
          <meshBasicMaterial map={food[0]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[0.63, 0.16, -0.12]} renderOrder={2}>
          <planeGeometry args={planeSize(food[2], 0.38)} />
          <meshBasicMaterial map={food[2]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[0.17, -0.12, 0.08]} renderOrder={4}>
          <planeGeometry args={planeSize(food[1], 0.58)} />
          <meshBasicMaterial map={food[1]} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      </group>

      {/* --- hinged lid ------------------------------------------------------ */}
      <group ref={lid} position={[0, H / 2, HINGE_Z]}>
        {/* printed outer face */}
        <mesh position={[0, 0.004, D / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
          <planeGeometry args={[W, D]} />
          <meshBasicMaterial map={lidPrint} toneMapped={false} side={THREE.FrontSide} />
        </mesh>
        {/* plain board underside */}
        <mesh position={[0, -0.004, D / 2]} rotation={[Math.PI / 2, 0, 0]} renderOrder={6}>
          <planeGeometry args={[W, D]} />
          <meshBasicMaterial
            map={kraft}
            color={grey(TINT.lidUnder)}
            toneMapped={false}
            side={THREE.FrontSide}
          />
        </mesh>
        {/* front lip gives the closed box real thickness */}
        <mesh position={[0, -0.028, D]} renderOrder={7}>
          <planeGeometry args={[W, 0.056]} />
          <meshBasicMaterial
            map={kraft}
            color={grey(TINT.front * 1.05)}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  )
}

// Deliberately NOT preloaded. Scene 03 is ~450vh down the page; fetching its
// textures alongside the burger layers only competes with the hero image for
// bandwidth. Suspense loads them when the scene first mounts.
