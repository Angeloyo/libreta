// The camera maps board coordinates to the screen: screen = (board - origin) * zoom.

import type { Rect } from '../../core/model.ts'

export interface Camera {
  x: number
  y: number
  zoom: number
}

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4
export const ZOOM_STEP = 1.25

export interface WheelLike {
  deltaY: number
  deltaMode: number
  ctrlKey: boolean
  metaKey: boolean
}

/** Normalizes a wheel delta into pixels across pixel, line, and page delta modes. */
export function wheelPixels(delta: number, deltaMode: number): number {
  if (deltaMode === 1) return delta * 32
  if (deltaMode === 2) return delta * 400
  return delta
}

/**
 * Computes a smooth zoom factor from a wheel event.
 * Trackpad pinches arrive as ctrl+wheel with small pixel deltas; mouse wheels and ⌘+scroll
 * produce much larger (and often OS-accelerated) deltas, so they use a gentler sensitivity
 * and a per-event cap to avoid jumping straight to min/max zoom.
 */
export function wheelZoomFactor(e: WheelLike): number {
  if (!e.deltaY) return 1
  const isPinch = e.ctrlKey && !e.metaKey && e.deltaMode === 0 && Math.abs(e.deltaY) < 40
  if (isPinch) {
    const step = Math.max(-0.25, Math.min(0.25, -e.deltaY * 0.01))
    return Math.exp(step)
  }
  const dy = wheelPixels(e.deltaY, e.deltaMode)
  const step = Math.max(-0.12, Math.min(0.12, -dy * 0.0018))
  return Math.exp(step)
}

export function toBoard(cam: Camera, sx: number, sy: number): [number, number] {
  return [cam.x + sx / cam.zoom, cam.y + sy / cam.zoom]
}

export function toScreen(cam: Camera, bx: number, by: number): [number, number] {
  return [(bx - cam.x) * cam.zoom, (by - cam.y) * cam.zoom]
}

/** Zooms by `factor`, keeping the board point under the screen point (sx, sy) still. */
export function zoomAt(cam: Camera, factor: number, sx: number, sy: number): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom * factor))
  const [bx, by] = toBoard(cam, sx, sy)
  return { zoom, x: bx - sx / zoom, y: by - sy / zoom }
}

/** The camera that shows `bounds` in a screen of size w × h, never zooming in past 100%. */
export function fit(bounds: Rect, w: number, h: number, padding = 60): Camera {
  const zoom = Math.min(1, (w - 2 * padding) / Math.max(bounds.w, 1), (h - 2 * padding) / Math.max(bounds.h, 1))
  const z = Math.max(MIN_ZOOM, zoom)
  return { zoom: z, x: bounds.x + bounds.w / 2 - w / 2 / z, y: bounds.y + bounds.h / 2 - h / 2 / z }
}

export function visibleRect(cam: Camera, w: number, h: number): Rect {
  return { x: cam.x, y: cam.y, w: w / cam.zoom, h: h / cam.zoom }
}
