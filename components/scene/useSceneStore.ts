'use client'

import { useSyncExternalStore } from 'react'
import type { SceneId } from '@/lib/scroll-map'

/**
 * A tiny external store for scene activation.
 *
 * Scroll progress lives in plain mutable refs (never React state) so scrubbing
 * never triggers a render. Only mount/unmount of a scene goes through React.
 */

type Progress = { current: number }

const progress: Record<SceneId, Progress> = {
  smash: { current: 0 },
  stack: { current: 0 },
  combo: { current: 0 },
  shakes: { current: 0 },
}

/** DOM rect each scene should render into, written by the section, read in useFrame. */
export type Slot = { x: number; y: number; w: number; h: number } | null
const slots: Record<SceneId, { current: Slot }> = {
  smash: { current: null },
  stack: { current: null },
  combo: { current: null },
  shakes: { current: null },
}

let active: SceneId[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Scenes that are settled don't ask for frames. Anything unsettled keeps the pump running. */
const busy = new Set<string>()

export const sceneProgress = (id: SceneId) => progress[id]
export const sceneSlot = (id: SceneId) => slots[id]

export function setSceneActive(id: SceneId, on: boolean) {
  const has = active.includes(id)
  if (on === has) return
  active = on ? [...active, id] : active.filter((s) => s !== id)
  emit()
}

export function markBusy(key: string, on: boolean) {
  if (on) busy.add(key)
  else busy.delete(key)
}

export const isBusy = () => busy.size > 0

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const EMPTY: SceneId[] = []
const getSnapshot = () => active
const getServerSnapshot = () => EMPTY

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  // Dev-only inspection handle: `__asb.active()` in the console tells you which
  // scene believes it is on screen, and `__asb.slots()` where it is drawing.
  ;(window as unknown as Record<string, unknown>).__asb = {
    active: () => active,
    slots: () => slots,
    progress: () => progress,
    busy: () => [...busy],
  }
}

export function useActiveScenes(): SceneId[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
