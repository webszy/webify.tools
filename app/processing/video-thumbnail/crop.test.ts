import assert from 'node:assert/strict'
import test from 'node:test'
import type { CropBounds } from '../image-crop/geometry'
import { ThumbnailError } from './errors'
import {
  aspectFor,
  assertCrop,
  dragCrop,
  exportRect,
  initialCrop,
  MAX_OUTPUT_EDGE,
  MAX_OUTPUT_PIXELS,
  outputIsScaled,
  sourceBounds,
  thumbnailOutputSize,
} from './crop'

const HD: CropBounds = { width: 1920, height: 1080 }
const PORTRAIT: CropBounds = { width: 1080, height: 1920 }
const SQUARE: CropBounds = { width: 1000, height: 1000 }
const EXTREME: CropBounds = { width: 4000, height: 500 }

function close(actual: number, expected: number, message?: string) {
  assert.ok(Math.abs(actual - expected) < 0.001, `${message ?? ''} expected ${expected}, got ${actual}`)
}

test('original keeps the whole frame and cannot be moved', () => {
  for (const bounds of [HD, PORTRAIT, SQUARE, EXTREME]) {
    const crop = initialCrop(bounds, 'original')
    assert.deepEqual(crop, { x: 0, y: 0, width: bounds.width, height: bounds.height })
    assert.deepEqual(dragCrop(crop, 120, 90, bounds), crop)
    close(aspectFor('original', bounds), bounds.width / bounds.height)
  }
})

test('a fixed ratio is the largest centred window inside the frame', () => {
  const square = initialCrop(HD, '1:1')
  assert.deepEqual(square, { x: 420, y: 0, width: 1080, height: 1080 })

  const vertical = initialCrop(HD, '9:16')
  close(vertical.width, 607.5)
  close(vertical.height, 1080)
  close(vertical.x, (1920 - 607.5) / 2)
  close(vertical.y, 0)

  const wide = initialCrop(PORTRAIT, '16:9')
  close(wide.width, 1080)
  close(wide.height, 607.5)
  close(wide.y, (1920 - 607.5) / 2)

  const inSquare = initialCrop(SQUARE, '16:9')
  close(inSquare.width, 1000)
  close(inSquare.height, 562.5)

  const inExtreme = initialCrop(EXTREME, '1:1')
  close(inExtreme.width, 500)
  close(inExtreme.height, 500)
  close(inExtreme.x, 1750)
})

test('every ratio fits inside its frame and keeps the ratio', () => {
  for (const bounds of [HD, PORTRAIT, SQUARE, EXTREME]) {
    for (const aspect of ['16:9', '9:16', '1:1'] as const) {
      const crop = initialCrop(bounds, aspect)
      const expected = aspectFor(aspect, bounds)
      close(crop.width / crop.height, expected, `${bounds.width}x${bounds.height} ${aspect}`)
      assert.ok(crop.x >= -0.001 && crop.y >= -0.001)
      assert.ok(crop.x + crop.width <= bounds.width + 0.001)
      assert.ok(crop.y + crop.height <= bounds.height + 0.001)
      assert.ok(crop.width <= bounds.width + 0.001 && crop.height <= bounds.height + 0.001)
    }
  }
})

test('dragging the picture moves the window the other way and never leaves the frame', () => {
  const crop = initialCrop(HD, '1:1')
  // Dragging right reveals content on the left: the window moves left.
  const left = dragCrop(crop, 100, 0, HD)
  close(left.x, 320)
  close(left.width, 1080)
  // Dragging down reveals content above.
  const up = dragCrop(crop, 0, 100, HD)
  close(up.y, 0)
  // Vertical movement is impossible in a full-height window.
  assert.deepEqual(up, crop)
})

test('the window stops exactly at every edge', () => {
  const crop = initialCrop(HD, '1:1')
  const leftmost = dragCrop(crop, 100000, 0, HD)
  close(leftmost.x, 0)
  const rightmost = dragCrop(crop, -100000, 0, HD)
  close(rightmost.x, HD.width - crop.width)

  const tall = initialCrop(PORTRAIT, '16:9')
  close(dragCrop(tall, 0, 100000, PORTRAIT).y, 0)
  close(dragCrop(tall, 0, -100000, PORTRAIT).y, PORTRAIT.height - tall.height)
})

test('drag deltas that are not finite are ignored', () => {
  const crop = initialCrop(HD, '1:1')
  assert.deepEqual(dragCrop(crop, Number.NaN, Number.POSITIVE_INFINITY, HD), crop)
})

test('export rectangles are whole pixels inside the frame', () => {
  const vertical = exportRect(initialCrop(HD, '9:16'), HD)
  for (const value of Object.values(vertical)) assert.ok(Number.isInteger(value), String(value))
  assert.ok(vertical.x >= 0 && vertical.y >= 0)
  assert.ok(vertical.x + vertical.width <= HD.width)
  assert.ok(vertical.y + vertical.height <= HD.height)
  assert.ok(vertical.width > 0 && vertical.height > 0)
  // Integer rounding may only nudge the ratio, never flip or stretch it.
  close(vertical.width / vertical.height, 9 / 16, 'rounded ratio')
})

test('an invalid rectangle is rejected instead of being clamped silently', () => {
  assert.throws(() => assertCrop({ x: 0, y: 0, width: 0, height: 10 }, HD), (error: unknown) => error instanceof ThumbnailError && error.reason === 'crop')
  assert.throws(() => assertCrop({ x: -5, y: 0, width: 100, height: 100 }, HD), ThumbnailError)
  assert.throws(() => assertCrop({ x: 1800, y: 0, width: 200, height: 100 }, HD), ThumbnailError)
  assert.throws(() => assertCrop({ x: 0, y: 0, width: Number.NaN, height: 100 }, HD), ThumbnailError)
  assert.doesNotThrow(() => assertCrop({ x: 820, y: 0, width: 1080, height: 1080 }, HD))
})

test('output size keeps source pixels until a limit is reached', () => {
  assert.deepEqual(thumbnailOutputSize({ x: 0, y: 0, width: 1920, height: 1080 }), { width: 1920, height: 1080 })
  assert.equal(outputIsScaled({ x: 0, y: 0, width: 1920, height: 1080 }), false)

  const wide = thumbnailOutputSize({ x: 0, y: 0, width: 8192, height: 4608 })
  assert.equal(wide.width, MAX_OUTPUT_EDGE)
  assert.ok(wide.height < MAX_OUTPUT_EDGE)
  close(wide.width / wide.height, 16 / 9, 'edge limit keeps the ratio')
  assert.equal(outputIsScaled({ x: 0, y: 0, width: 8192, height: 4608 }), true)

  const square = thumbnailOutputSize({ x: 0, y: 0, width: 8000, height: 8000 })
  assert.ok(square.width * square.height <= MAX_OUTPUT_PIXELS, `${square.width}x${square.height}`)
  close(square.width / square.height, 1, 'pixel limit keeps the ratio')

  // Low-resolution frames are never upscaled.
  assert.deepEqual(thumbnailOutputSize({ x: 0, y: 0, width: 320, height: 180 }), { width: 320, height: 180 })
  assert.deepEqual(thumbnailOutputSize({ x: 0, y: 0, width: 0.4, height: 0.4 }), { width: 1, height: 1 })
})

test('source bounds reject a frame with no usable size', () => {
  assert.deepEqual(sourceBounds(1920, 1080), { width: 1920, height: 1080 })
  for (const [width, height] of [[0, 100], [100, 0], [-1, 10], [10.5, 10], [Number.NaN, 10]]) {
    assert.throws(() => sourceBounds(width!, height!), `${width}x${height}`)
  }
})
