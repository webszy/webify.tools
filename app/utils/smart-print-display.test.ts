import assert from 'node:assert/strict'
import test from 'node:test'
import type { PrintLayoutItem } from './print-layout/types'
import { getPrintImageDisplay, movePrintImage, nextPrintRotation } from './smart-print-display'

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test('all four display rotations map the original aspect ratio into exactly the final layout box', () => {
  for (const [sourceWidth, sourceHeight] of [[160, 90], [90, 160]] as const) {
    for (const rotation of [0, 90, 180, 270] as const) {
      const swapped = rotation === 90 || rotation === 270
      const item: PrintLayoutItem = {
        imageId: 'image', xMm: 13, yMm: 27, rotation,
        widthMm: swapped ? sourceHeight : sourceWidth,
        heightMm: swapped ? sourceWidth : sourceHeight,
      }
      const before = structuredClone(item)
      const display = getPrintImageDisplay(item)
      near(display.width / display.height, sourceWidth / sourceHeight)
      const angle = rotation * Math.PI / 180
      const centerX = item.xMm + item.widthMm / 2
      const centerY = item.yMm + item.heightMm / 2
      const corners = [[display.x, display.y], [display.x + display.width, display.y], [display.x, display.y + display.height], [display.x + display.width, display.y + display.height]]
        .map(([x, y]) => [centerX + x! * Math.cos(angle) - y! * Math.sin(angle), centerY + x! * Math.sin(angle) + y! * Math.cos(angle)])
      near(Math.min(...corners.map(point => point[0]!)), item.xMm)
      near(Math.min(...corners.map(point => point[1]!)), item.yMm)
      near(Math.max(...corners.map(point => point[0]!)), item.xMm + item.widthMm)
      near(Math.max(...corners.map(point => point[1]!)), item.yMm + item.heightMm)
      assert.equal(display.transform, `translate(${centerX} ${centerY}) rotate(${rotation})`)
      assert.deepEqual(item, before)
    }
  }
})

test('reordering preserves identities and resources exactly once without modifying the input', () => {
  const images = Array.from({ length: 5 }, (_, index) => Object.freeze({ id: `image-${index}`, resource: {} }))
  Object.freeze(images)
  const moved = movePrintImage(images, 'image-4', 0)
  assert.deepEqual(moved.map(image => image.id), ['image-4', 'image-0', 'image-1', 'image-2', 'image-3'])
  assert.equal(moved[0], images[4])
  assert.equal(new Set(moved).size, images.length)
  assert.deepEqual(images.map(image => image.id), ['image-0', 'image-1', 'image-2', 'image-3', 'image-4'])
  assert.deepEqual(movePrintImage(moved, 'image-4', 4), images)
  const two = images.slice(0, 2)
  assert.deepEqual(movePrintImage(two, 'image-0', 1), [two[1], two[0]])
})

test('invalid, self and out-of-range moves leave the list unchanged', () => {
  const images = [{ id: 'first' }, { id: 'last' }]
  for (const [id, target] of [['missing', 0], ['first', 0], ['first', -1], ['last', 2], ['first', NaN], ['first', Infinity], ['first', .5]] as const) {
    assert.equal(movePrintImage(images, id, target), images)
  }
})

test('clockwise quarter turns cycle back to the original rotation', () => {
  let rotation: PrintLayoutItem['rotation'] = 0
  for (const expected of [90, 180, 270, 0]) {
    rotation = nextPrintRotation(rotation)
    assert.equal(rotation, expected)
  }
})
