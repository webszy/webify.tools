import assert from 'node:assert/strict'
import test from 'node:test'
import { centeredAspectCrop, cropFilename, fullCrop, initialCrop, isExactCrop, outputCrop, resizeCrop, type CropRect } from './geometry'

const bounds = { width: 400, height: 300 }

function inside(rect: CropRect, limit = bounds) {
  assert.ok(rect.x >= 0 && rect.y >= 0)
  assert.ok(rect.width > 0 && rect.height > 0)
  assert.ok(rect.x + rect.width <= limit.width + 1e-6)
  assert.ok(rect.y + rect.height <= limit.height + 1e-6)
}

test('a new image starts with the full frame in free mode', () => {
  assert.deepEqual(fullCrop(bounds), { x: 0, y: 0, width: 400, height: 300 })
  assert.deepEqual(initialCrop(bounds, null), fullCrop(bounds))
})

test('fixed ratios use the largest centered rectangle', () => {
  const square = centeredAspectCrop(bounds, 1)
  assert.deepEqual(square, { x: 50, y: 0, width: 300, height: 300 })
  const wide = centeredAspectCrop(bounds, 16 / 9)
  assert.equal(wide.width, 400)
  assert.ok(Math.abs(wide.height - 225) < 1e-9)
  assert.ok(Math.abs(wide.y - 37.5) < 1e-9)
  const tall = centeredAspectCrop({ width: 300, height: 400 }, 9 / 16)
  assert.ok(Math.abs(tall.width / tall.height - 9 / 16) < 1e-9)
  inside(tall, { width: 300, height: 400 })
})

test('moving a crop stays inside the image and keeps its size', () => {
  const origin = { x: 20, y: 30, width: 100, height: 80 }
  const moved = resizeCrop(origin, 'move', 15, -10, bounds, null)
  assert.deepEqual(moved, { x: 35, y: 20, width: 100, height: 80 })
  const stuck = resizeCrop(origin, 'move', 999, 999, bounds, null)
  assert.deepEqual(stuck, { x: 300, y: 220, width: 100, height: 80 })
  inside(stuck)
})

test('free resize moves one edge and never collapses', () => {
  const origin = { x: 40, y: 50, width: 120, height: 90 }
  const east = resizeCrop(origin, 'e', 30, 0, bounds, null)
  assert.equal(east.x, 40)
  assert.equal(east.width, 150)
  assert.equal(east.height, 90)
  const west = resizeCrop(origin, 'w', 20, 0, bounds, null)
  assert.equal(west.x, 60)
  assert.equal(west.width, 100)
  const north = resizeCrop({ x: 0, y: 0, width: 50, height: 40 }, 'n', 0, -30, bounds, null)
  assert.equal(north.y, 0)
  assert.ok(north.height >= 8)
  inside(resizeCrop(origin, 'se', 5000, 5000, bounds, null))
})

test('fixed-ratio handles keep the aspect ratio inside the image', () => {
  const aspect = 16 / 9
  let rect = initialCrop(bounds, aspect)
  for (const handle of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const) {
    rect = resizeCrop(rect, handle, handle.includes('w') ? 40 : -25, handle.includes('n') ? 30 : -20, bounds, aspect)
    inside(rect)
    assert.ok(Math.abs(rect.width / rect.height - aspect) < 1e-9, handle)
  }
  const moved = resizeCrop(rect, 'move', 80, 40, bounds, aspect)
  inside(moved)
  assert.equal(moved.width, rect.width)
  assert.equal(moved.height, rect.height)
})

test('rounded output pixels stay inside and match a stable crop', () => {
  const rect = { x: 10.4, y: 12.6, width: 100.2, height: 80.4 }
  const output = outputCrop(rect, bounds)
  assert.deepEqual(output, { x: 10, y: 13, width: 100, height: 80 })
  inside(output)
  const edge = outputCrop({ x: 390.6, y: 290.4, width: 40, height: 40 }, bounds)
  assert.equal(edge.x + edge.width, 400)
  assert.equal(edge.y + edge.height, 300)
  assert.ok(edge.width >= 1 && edge.height >= 1)
})

test('crop filenames follow the encoded format', () => {
  assert.equal(cropFilename('photo.png', 'image/webp'), 'photo-cropped.webp')
  assert.equal(cropFilename('My Vacation.JPEG', 'image/jpeg'), 'My Vacation-cropped.jpg')
  assert.equal(cropFilename('..', 'image/png'), 'image-cropped.png')
  assert.equal(cropFilename('a<b>:c?.png', 'image/png'), 'a_b__c_-cropped.png')
})

test('explicit source pixels must be valid before export without clamping, rounding or ratio changes', () => {
  const rect = { x: 80, y: 120, width: 320, height: 180 }
  assert.equal(isExactCrop(rect, bounds, 16 / 9), true)
  assert.equal(isExactCrop(rect, bounds, 4 / 3), false)
  for (const change of [
    { x: -1 }, { x: 81 }, { y: 121 }, { y: -1 }, { width: 0 }, { height: 7 }, { width: 7 },
    { x: 1.5 }, { height: NaN }, { y: Infinity }, { width: 8.1 },
  ]) assert.equal(isExactCrop({ ...rect, ...change }, bounds, null), false)
  assert.equal(isExactCrop(fullCrop({ width: 3, height: 2 }), { width: 3, height: 2 }, null), true)
})
