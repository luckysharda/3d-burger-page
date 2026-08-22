'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BEATS, COMBO_PUSH, MOBILE_QUERY, type SceneId } from '@/lib/scroll-map'
import { PACKS, type PackId } from '@/lib/pack'
import { beat, clamp01, damp, easeOut, easeSeparate, invLerp, lerp } from '@/lib/gsap'
import { markBusy, sceneProgress, sceneSlot } from './useSceneStore'
import { useTextures } from './useTextures'
import { useViewportUnits } from './useDomSync'

/**
 * The Chaisto box.
 *
 * One tray, two stories. The pack scene fills it: the lid swings back off an
 * empty tray, then the contents drop in one after another, in the order a pass
 * actually builds a box. The seal scene plays the close: the lid comes down
 * over the packed tray and the box turns square to camera so the printed lid
 * lands as a hero shot. What goes in is data — see lib/pack.ts — so the burger
 * combo and the thali share this geometry instead of forking it.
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
 * Packaging art is generated offline by scripts/gen_box_lid.py — flat,
 * straight-on printed panels, no perspective and no baked shadows, so they map
 * cleanly onto the geometry below. Contents are not listed here; they come from
 * the pack.
 */
const ART = {
  lid: '/box/lid.png',
  side: '/box/side.png',
  inner: '/box/lid-inner.png',
} as const

/**
 * Share of the pack window one item spends falling. Taken from the original
 * hand-written order (last delay 0.6, landing at 1.0), so an item's descent
 * keeps its filmed speed no matter how many items a pack holds.
 */
const FALL = 0.4

/**
 * Contents draw between the tray floor and the front wall, which carries the
 * printed strap at renderOrder 8 — nothing in the tray may reach it, or the
 * strap stops occluding the food. Depth within that band is painter's order:
 * back of the tray first.
 */
const ORDER_BASE = 3
const ORDER_MAX = 7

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

/** Plane size from the texture's own aspect — hard-coded ratios go stale. */
function planeSize(tex: THREE.Texture | undefined, width: number): [number, number] {
  const img = tex?.image as { width?: number; height?: number } | undefined
  const ratio = img?.width && img?.height ? img.height / img.width : 1
  return [width, width * ratio]
}

/** Scenes that fill the box, and scenes that close it. */
type PackScene = Extract<SceneId, 'combo' | 'thaliPack'>
type SealScene = Extract<SceneId, 'shakes' | 'thaliSeal'>

type Props = {
  scene: PackScene | SealScene
  /** which story's contents; the geometry is the same box either way */
  pack?: PackId
}

export default function ComboBox({ scene, pack = 'combo' }: Props) {
  const contents = PACKS[pack]
  const texUrls = useMemo(() => contents.map((item) => item.tex), [contents])
  const itemTex = useTextures(texUrls)
  const [lidPrint, frontPrint, innerPrint] = useTextures([ART.lid, ART.side, ART.inner])
  const ground = useGroundTexture()
  const units = useViewportUnits()
  const invalidate = useThree((st) => st.invalidate)

  // furthest from camera drawn first, and never as high as the front wall
  const orders = useMemo(() => {
    const out = contents.map(() => ORDER_BASE)
    contents
      .map((item, i) => ({ i, z: item.z }))
      .sort((a, b) => a.z - b.z)
      .forEach(({ i }, rank) => {
        out[i] = Math.min(ORDER_BASE + rank, ORDER_MAX)
      })
    return out
  }, [contents])

  const group = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const items = useRef<(THREE.Group | null)[]>([])
  const billboards = useRef<(THREE.Group | null)[]>([])
  const shadow = useRef<THREE.Mesh>(null)
  const eased = useRef({ open: 0, pack: 0, yaw: -0.3, pitch: 0.44, push: 1 })
  const billboardQ = useRef(new THREE.Quaternion())

  useEffect(() => {
    invalidate()
  }, [invalidate, itemTex, lidPrint])

  // A scene that unmounts mid-ease — a route change, a section leaving range —
  // would otherwise leave its busy flag set and the render pump asking for
  // frames forever.
  useEffect(() => () => markBusy(`box:${scene}`, false), [scene])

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

    if (scene === 'combo' || scene === 'thaliPack') {
      const b = BEATS[scene]
      openT = easeOut(beat(p, b.open))
      packT = beat(p, b.pack)
      yaw = -0.3
      pitch = 0.44
      // one push for both stories: the same box, the same camera move
      push = lerp(COMBO_PUSH.from, COMBO_PUSH.to, p)
    } else {
      // the box is already packed. The lid comes down and the box turns square
      // to camera so the printed lid reads as the closing frame.
      const closeT = easeSeparate(beat(p, BEATS[scene].close))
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

    // photographic items face the camera; the board does not
    billboardQ.current.copy(group.current.quaternion).invert()

    // A packed burger stands taller than the tray walls, so a descending lid has
    // to take the contents with it — otherwise the sandwich spears straight
    // through the printed card. Physically this is just the lid covering them.
    const covered = clamp01((0.44 - eased.current.open) / 0.2)

    contents.forEach((item, i) => {
      const g = items.current[i]
      if (!g) return
      const t = easeOut(clamp01((eased.current.pack - item.delay) / FALL))
      const shown = t * (1 - covered)
      // The item the flight layer just carried down holds invisible until that
      // canvas has started fading, then ramps in as it settles — two of the
      // same dish must never read as separate objects in one frame.
      const ramp = item.ramp ? invLerp(item.ramp[0], item.ramp[1], eased.current.pack) : 1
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
      {contents.map((item, i) => (
        <group
          key={item.id}
          ref={(g) => {
            items.current[i] = g
          }}
        >
          <group
            ref={(g) => {
              billboards.current[i] = item.billboard ? g : null
            }}
            /* photography faces the camera; anything flat lies in the tray */
            rotation={item.billboard ? undefined : [-Math.PI / 2, 0, 0]}
          >
            <mesh renderOrder={orders[i]}>
              <planeGeometry args={planeSize(itemTex[i], item.width)} />
              <meshBasicMaterial
                map={itemTex[i]}
                transparent
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
          </group>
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

/* No module-level preload: each route's hero already fetches its pack's
   hand-over still as an <img>, so the tray inherits it from cache. */
