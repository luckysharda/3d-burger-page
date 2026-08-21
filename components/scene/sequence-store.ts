'use client'

/**
 * One shared, browser-managed cache of the sequence frames.
 *
 * Two scenes scrub the same film — 01 plays it apart, 03 plays it back
 * together — so the frames must be loaded once, not once per scene. The store
 * keeps HTMLImageElements rather than ImageBitmaps deliberately: sixty decoded
 * RGBA bitmaps would pin ~150MB that the page has no way to release, while
 * image elements let the browser own the decoded cache and evict under memory
 * pressure. `decode()` guarantees the first paint of a frame never happens
 * mid-decode.
 */

type Store = {
  images: (HTMLImageElement | null)[]
  started: boolean
  listeners: Set<() => void>
}

const stores = new Map<string, Store>()

function get(key: string, frames: number): Store {
  let s = stores.get(key)
  if (!s) {
    s = { images: new Array(frames).fill(null), started: false, listeners: new Set() }
    stores.set(key, s)
  }
  return s
}

export function subscribeFrames(
  key: string,
  frames: number,
  src: (i: number) => string,
  onFrame: () => void,
): () => void {
  const s = get(key, frames)
  s.listeners.add(onFrame)

  if (!s.started) {
    s.started = true
    // both ends first, so either scrub direction has an image immediately
    const order: number[] = [0, frames - 1]
    for (let i = 1; i < frames - 1; i++) order.push(i)

    let cursor = 0
    const pump = async () => {
      while (cursor < order.length) {
        const i = order[cursor++]
        try {
          const img = new window.Image()
          img.src = src(i)
          await img.decode()
          s.images[i] = img
          s.listeners.forEach((l) => l())
        } catch {
          /* a missing frame degrades to its neighbour */
        }
      }
    }
    // a small window of parallel fetches keeps the pipe full without
    // stampeding the connection the hero image may still be using
    for (let k = 0; k < 4; k++) void pump()
  }

  return () => {
    s.listeners.delete(onFrame)
  }
}

export function framesOf(key: string, frames: number): (HTMLImageElement | null)[] {
  return get(key, frames).images
}
