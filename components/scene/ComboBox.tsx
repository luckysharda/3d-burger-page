'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BEATS, COMBO_PUSH, MOBILE_QUERY, type SceneId } from '@/lib/scroll-map'
import { beat, clamp01, damp, easeOut, easeSeparate, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { preloadTextures, useTextures } from './useTextures'
import { useViewportUnits } from './useDomSync'

/**
 * The Chaisto combo box.
 *
 * Scene 03 packs it: the lid swings back off an empty tray, then the burger,
 * the fries, the cold coffee and two sauce cups drop in one after another —
 * the order a pass actually builds a box in. Scene 04 plays the seal: the lid
 * comes down over the packed tray and the box turns square to camera so the
 * printed lid lands as a hero shot.
 *
 * The board is geometry because it is rigid printed card, which is the one part
 * of this page that models honestly. The food stays photographic — cutout
 * planes that counter-rotate to face the camera while sitting in the tray's own
 * space, so the walls occlude them correctly. Nothing is lit: every face carries
 * a baked tint faking the key from the upper left, the same rule the food
 * layers follow.
 */

const W = 1.78 // across
const D = 1.2 // front to back
const H = 0.5 // wall height — a combo tray is shallow
const LID_OPEN = -2.2
const HINGE_Z = -D / 2

/** baked face tints — hard key from the upper left, deep falloff */
const TINT = {
  lidUnder: 0.74,
  front: 0.88,
  back: 0.66,
  left: 0.86,
  right: 0.5,
  floor: 0.62,
  rim: 0.34,
} as const

const grey = (v: number) => new THREE.Color(v, v, v)

/**
 * Packaging art is generated offline by scripts/gen_box_lid.py and
 * scripts/gen_carton.py — flat, straight-on printed panels, no perspective and
 * no baked shadows, so they map cleanly onto the geometry below.
 */
const ART = {
  lid: '/box/lid.png',
  side: '/box/side.png',
  inner: '/box/lid-inner.png',
  cartonFront: '/box/carton-front.png',
  cartonSide: '/box/carton-side.png',
  coffee: '/box/iced-coffee.png',
  sauce: '/box/sauce-cup.png',
} as const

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
    g.addColorStop(0, 'rgba(0,0,0,0.85)')
    g.addColorStop(0.5, 'rgba(0,0,0,0.32)')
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
 * Where each item lands, and when it arrives. `drop` is how far above the tray
 * it starts; `delay` is its slot in the pack window.
 */
const ITEMS = [
  // The burger does not drop from altitude like the rest: the flight layer
  // has just carried the real one down into the tray, so the WebGL copy
  // materialises in place with a short settle — a crossfade, not an arrival.
  { id: 'burger', x: -0.5, y: 0.3, z: -0.02, drop: 0.32, delay: 0.0 },
  { id: 'fries', x: 0.06, y: 0.12, z: 0.14, drop: 1.35, delay: 0.16 },
  { id: 'coffee', x: 0.6, y: 0.36, z: -0.08, drop: 1.6, delay: 0.32 },
  { id: 'sauce-a', x: -0.16, y: -0.13, z: 0.42, drop: 0.9, delay: 0.5 },
  { id: 'sauce-b', x: 0.12, y: -0.13, z: 0.46, drop: 0.9, delay: 0.6 },
] as const

const LAST_DELAY = 0.6

/** Plane size from the texture's own aspect — hard-coded ratios go stale. */
function planeSize(tex: THREE.Texture | undefined, width: number): [number, number] {
  const img = tex?.image as { width?: number; height?: number } | undefined
  const ratio = img?.width && img?.height ? img.height / img.width : 1
  return [width, width * ratio]
}

type Props = { scene: Extract<SceneId, 'combo' | 'shakes'> }

export default function ComboBox({ scene }: Props) {
  const food = useTextures([
    '/sequence/still-assembled.webp',
    '/box/prop-fries.webp',
    '/box/prop-shake.webp',
  ])
  const [lidPrint, frontPrint, innerPrint, cartonFront, cartonSide, coffeeTex, sauceTex] =
    useTextures([
      ART.lid,
      ART.side,
      ART.inner,
      ART.cartonFront,
      ART.cartonSide,
      ART.coffee,
      ART.sauce,
    ])
  const ground = useGroundTexture()
  const units = useViewportUnits()
  const invalidate = useThree((st) => st.invalidate)

  const group = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const items = useRef<(THREE.Group | null)[]>([])
  const billboards = useRef<(THREE.Group | null)[]>([])
  const shadow = useRef<THREE.Mesh>(null)
  const eased = useRef({ open: 0, pack: 0, yaw: -0.3, pitch: 0.44, push: 1 })
  const billboardQ = useRef(new THREE.Quaternion())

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
    let packT: number
    let yaw: number
    let pitch: number
    let push: number

    if (scene === 'combo') {
      openT = easeOut(beat(p, BEATS.combo.open))
      packT = beat(p, BEATS.combo.pack)
      yaw = -0.3
      pitch = 0.44
      push = lerp(COMBO_PUSH.from, COMBO_PUSH.to, p)
    } else {
      // scene 04: the box is already packed. The lid comes down and the box
      // turns square to camera so the printed lid reads as the closing frame.
      const closeT = easeSeparate(beat(p, BEATS.shakes.close))
      openT = 1 - closeT
      packT = 1
      yaw = lerp(-0.3, 0, closeT)
      pitch = lerp(0.44, 0.58, closeT)
      push = lerp(0.98, 1.22, p)
    }

    eased.current.open = damp(eased.current.open, openT, 7, dt)
    eased.current.pack = damp(eased.current.pack, packT, 8, dt)
    eased.current.yaw = damp(eased.current.yaw, yaw, 6, dt)
    eased.current.pitch = damp(eased.current.pitch, pitch, 6, dt)
    eased.current.push = damp(eased.current.push, push, 6, dt)

    // The slot is a flat rectangle but the box is a rotated solid seen in
    // perspective: the yaw widens its silhouette (W·cos + D·sin) and the near
    // corner sits ~15% closer to the camera than the centre, so it magnifies.
    // Fitting the raw dimensions overshoots by about 1.6x and crops the tray.
    const SPREAD = 1.62
    const fit = Math.min(
      world.w / (W * SPREAD),
      world.h / (isMobile ? 2.25 : 2.45),
    )
    group.current.position.set(world.x, world.y - fit * 0.06, 0)
    group.current.rotation.set(eased.current.pitch, eased.current.yaw, 0)
    group.current.scale.setScalar(fit * eased.current.push)

    lid.current.rotation.x = LID_OPEN * eased.current.open

    // photographic items face the camera; the board and the moulded props do not
    billboardQ.current.copy(group.current.quaternion).invert()

    // A packed burger stands taller than the tray walls, so a descending lid has
    // to take the contents with it — otherwise the sandwich spears straight
    // through the printed card. Physically this is just the lid covering them.
    const covered = clamp01((0.44 - eased.current.open) / 0.2)

    ITEMS.forEach((item, i) => {
      const g = items.current[i]
      if (!g) return
      const t = easeOut(clamp01((eased.current.pack - item.delay) / (1 - LAST_DELAY)))
      const shown = t * (1 - covered)
      // burger only: hold invisible until the flight layer's stow fade is under
      // way, then ramp in while it settles — two burgers must never read as
      // separate objects (the fade windows meet around combo progress ≈ 0.52)
      const ramp =
        item.id === 'burger'
          ? clamp01((eased.current.pack - 0.075) / 0.175)
          : 1
      const op = clamp01(shown * 5) * ramp
      g.position.set(item.x, lerp(item.y + item.drop, item.y, t), item.z)
      g.scale.setScalar(lerp(0.94, 1, t))
      const bb = billboards.current[i]
      if (bb) bb.quaternion.copy(billboardQ.current)
      g.visible = op > 0.004
      g.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined
        if (m) {
          m.transparent = true
          m.depthWrite = false
          m.opacity = op
        }
      })
    })

    if (shadow.current) {
      const mat = shadow.current.material as THREE.MeshBasicMaterial
      mat.opacity = lerp(0.66, 0.5, eased.current.open)
    }

    const settled =
      Math.abs(eased.current.open - openT) < 1e-4 &&
      Math.abs(eased.current.pack - packT) < 1e-4 &&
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
        <planeGeometry args={[W * 1.55, D * 2.2]} />
        <meshBasicMaterial
          map={ground}
          transparent
          toneMapped={false}
          depthWrite={false}
          opacity={0.64}
        />
      </mesh>

      {/* --- tray ---------------------------------------------------------- */}
      <Face size={[W, D]} position={[0, -H / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} map={innerPrint} tint={TINT.floor} />
      <Face size={[W, H]} position={[0, 0, -D / 2]} map={innerPrint} tint={TINT.back} />
      <Face size={[D, H]} position={[-W / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} map={innerPrint} tint={TINT.left} />
      <Face size={[D, H]} position={[W / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} map={innerPrint} tint={TINT.right} />

      {/* front wall, carrying the printed strap */}
      <Face size={[W, H]} position={[0, 0, D / 2]} map={frontPrint} tint={TINT.front} order={8} />

      {/* a lit edge along the front rim so the open tray reads against black */}
      <Face size={[W, 0.026]} position={[0, H / 2, D / 2 + 0.002]} rotation={[-Math.PI / 2, 0, 0]} tint={TINT.rim} order={9} />

      {/* --- contents ------------------------------------------------------- */}
      {ITEMS.map((item, i) => (
        <group
          key={item.id}
          ref={(g) => {
            items.current[i] = g
          }}
        >
          {item.id === 'burger' && (
            <group
              ref={(g) => {
                billboards.current[i] = g
              }}
            >
              <mesh renderOrder={4}>
                <planeGeometry args={planeSize(food[0], 0.66)} />
                <meshBasicMaterial map={food[0]} transparent toneMapped={false} depthWrite={false} />
              </mesh>
            </group>
          )}

          {item.id === 'coffee' && (
            <group
              ref={(g) => {
                billboards.current[i] = g
              }}
            >
              <mesh renderOrder={3}>
                <planeGeometry args={planeSize(coffeeTex, 0.34)} />
                <meshBasicMaterial map={coffeeTex} transparent toneMapped={false} depthWrite={false} />
              </mesh>
            </group>
          )}

          {item.id === 'fries' && (
            <>
              {/* the fries themselves, billboarded, sitting in the carton */}
              <group
                ref={(g) => {
                  billboards.current[i] = g
                }}
              >
                <mesh position={[0, 0.2, 0]} renderOrder={5}>
                  <planeGeometry args={planeSize(food[1], 0.44)} />
                  <meshBasicMaterial map={food[1]} transparent toneMapped={false} depthWrite={false} />
                </mesh>
              </group>
              {/* the printed scoop carton — four alpha-cut panels; the flare
                  lives in the artwork's alpha, so the silhouette is correct
                  without any custom geometry */}
              <mesh position={[0, 0.03, 0.135]} renderOrder={7}>
                <planeGeometry args={planeSize(cartonFront, 0.4)} />
                <meshBasicMaterial map={cartonFront} transparent toneMapped={false} depthWrite={false} color={grey(0.98)} />
              </mesh>
              <mesh position={[0, 0.03, -0.135]} rotation={[0, Math.PI, 0]} renderOrder={5}>
                <planeGeometry args={planeSize(cartonFront, 0.4)} />
                <meshBasicMaterial map={cartonFront} transparent toneMapped={false} depthWrite={false} color={grey(0.5)} />
              </mesh>
              <mesh position={[-0.16, 0.03, 0]} rotation={[0, -Math.PI / 2, 0]} renderOrder={6}>
                <planeGeometry args={planeSize(cartonSide, 0.28)} />
                <meshBasicMaterial map={cartonSide} transparent toneMapped={false} depthWrite={false} color={grey(0.86)} />
              </mesh>
              <mesh position={[0.16, 0.03, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={6}>
                <planeGeometry args={planeSize(cartonSide, 0.28)} />
                <meshBasicMaterial map={cartonSide} transparent toneMapped={false} depthWrite={false} color={grey(0.62)} />
              </mesh>
            </>
          )}

          {(item.id === 'sauce-a' || item.id === 'sauce-b') && (
            <group
              ref={(g) => {
                billboards.current[i] = g
              }}
            >
              <mesh renderOrder={7}>
                <planeGeometry args={planeSize(sauceTex, 0.19)} />
                <meshBasicMaterial map={sauceTex} transparent toneMapped={false} depthWrite={false} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* --- hinged lid ------------------------------------------------------ */}
      <group ref={lid} position={[0, H / 2, HINGE_Z]}>
        <mesh position={[0, 0.006, D / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
          <planeGeometry args={[W * 1.035, D * 1.03]} />
          <meshBasicMaterial map={lidPrint} toneMapped={false} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -0.002, D / 2]} rotation={[Math.PI / 2, 0, 0]} renderOrder={10}>
          <planeGeometry args={[W * 1.035, D * 1.03]} />
          <meshBasicMaterial
            map={innerPrint}
            color={grey(TINT.lidUnder)}
            toneMapped={false}
            side={THREE.FrontSide}
          />
        </mesh>
        {/* front lip gives the sealed box real thickness */}
        <mesh position={[0, -0.036, D * 1.015]} renderOrder={11}>
          <planeGeometry args={[W * 1.035, 0.072]} />
          <meshBasicMaterial
            map={frontPrint}
            color={grey(TINT.front)}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  )
}

preloadTextures(['/sequence/still-assembled.webp'])
