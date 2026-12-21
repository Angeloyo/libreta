import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_ZOOM, MIN_ZOOM, wheelPixels, wheelZoomFactor, zoomAt } from './camera.ts'

test('wheelZoomFactor: trackpad pinch keeps smooth sensitivity', () => {
  const f = wheelZoomFactor({ deltaY: -5, deltaMode: 0, ctrlKey: true, metaKey: false })
  assert.ok(Math.abs(f - Math.exp(0.05)) < 1e-6)
})

test('wheelZoomFactor: Cmd+mouse wheel zooms at a controlled pace even on large or accelerated deltas', () => {
  const singleTick = wheelZoomFactor({ deltaY: -53, deltaMode: 0, ctrlKey: false, metaKey: true })
  assert.ok(singleTick > 1.05 && singleTick < 1.15, `expected ~1.10, got ${singleTick}`)

  const standardNotch = wheelZoomFactor({ deltaY: -120, deltaMode: 0, ctrlKey: false, metaKey: true })
  assert.ok(standardNotch > 1.08 && standardNotch <= Math.exp(0.12) + 1e-9, `expected capped ~1.13, got ${standardNotch}`)

  const acceleratedFlick = wheelZoomFactor({ deltaY: -500, deltaMode: 0, ctrlKey: false, metaKey: true })
  assert.equal(acceleratedFlick, standardNotch)

  const zoomOut = wheelZoomFactor({ deltaY: 120, deltaMode: 0, ctrlKey: false, metaKey: true })
  assert.ok(Math.abs(zoomOut * standardNotch - 1) < 1e-6)
})

test('wheelZoomFactor: Ctrl+mouse wheel and Firefox line mode are attenuated and normalized', () => {
  const winMouse = wheelZoomFactor({ deltaY: -100, deltaMode: 0, ctrlKey: true, metaKey: false })
  assert.ok(winMouse > 1.08 && winMouse <= Math.exp(0.12) + 1e-9, `got ${winMouse}`)

  const firefoxLine = wheelZoomFactor({ deltaY: -3, deltaMode: 1, ctrlKey: false, metaKey: true })
  assert.ok(firefoxLine > 1.08 && firefoxLine <= Math.exp(0.12) + 1e-9, `got ${firefoxLine}`)
  assert.equal(wheelPixels(3, 1), 96)
  assert.equal(wheelPixels(1, 2), 400)
})

test('wheelZoomFactor: zero delta is a no-op', () => {
  assert.equal(wheelZoomFactor({ deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: true }), 1)
})

test('zoomAt: clamps between MIN_ZOOM and MAX_ZOOM', () => {
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 1 }, 100, 100, 100).zoom, MAX_ZOOM)
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 1 }, 0.001, 100, 100).zoom, MIN_ZOOM)
})
