'use client'

/**
 * The one-frame request channel.
 *
 * Kept in its own module so the scroll rig can ask the canvas for a frame
 * without importing Stage — which would drag three.js into the initial bundle
 * and undo the dynamic import in app/layout.tsx.
 */
let requestFrame: (() => void) | null = null

export function setFrameRequester(fn: (() => void) | null) {
  requestFrame = fn
}

export function invalidateStage() {
  requestFrame?.()
}
