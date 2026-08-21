'use client'

import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'

/**
 * Load photo textures for the scenes.
 *
 * This is deliberately not drei's `useTexture`: the only thing we need from
 * drei is this one hook, and pulling the package in for it costs more JS than
 * the whole rest of the scene layer. `useLoader` suspends identically and is
 * already in @react-three/fiber.
 *
 * Colour space matters here — the food is photographic and the materials are
 * unlit, so an unset colorSpace washes the grade out.
 */
export function useTextures(urls: string[]): THREE.Texture[] {
  const loaded = useLoader(THREE.TextureLoader, urls) as THREE.Texture[]
  return useMemo(() => {
    const list = Array.isArray(loaded) ? loaded : [loaded]
    list.forEach((t) => {
      if (!t) return
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
    })
    return list
  }, [loaded])
}

export function useTexture(url: string): THREE.Texture {
  return useTextures([url])[0]
}

export function preloadTextures(urls: string[]) {
  useLoader.preload(THREE.TextureLoader, urls)
}
