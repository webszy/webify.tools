import assert from 'node:assert/strict'
import test from 'node:test'
import { calculatePrintLayout } from './index'
import type { PrintLayoutImage, PrintLayoutItem, PrintLayoutOptions, PrintLayoutRotation } from './index'

type GridOptions = Extract<PrintLayoutOptions, { mode: 'grid' }>
type Rect = Pick<PrintLayoutItem, 'xMm' | 'yMm' | 'widthMm' | 'heightMm'>
const EPSILON_MM = 1e-9

function image(id: string, widthPx = 1920, heightPx = 1080, rotation: PrintLayoutRotation = 0): PrintLayoutImage {
  return { id, widthPx, heightPx, rotation }
}

function optionsFor(count = 1, overrides: Partial<GridOptions> = {}): GridOptions {
  return {
    images: Array.from({ length: count }, (_, index) => image(`image-${index + 1}`)),
    paper: 'A4',
    orientation: 'portrait',
    mode: 'grid',
    grid: 4,
    marginMm: 10,
    gapMm: 5,
    ...overrides,
  }
}

function calculateUnknown(options: unknown) {
  return calculatePrintLayout(options as PrintLayoutOptions)
}

function close(actual: number, expected: number) {
  assert.ok(Number.isFinite(actual), `Expected a finite number, got ${actual}`)
  assert.ok(Math.abs(actual - expected) <= EPSILON_MM, `Expected ${actual} to be within ${EPSILON_MM}mm of ${expected}`)
}

function assertRect(actual: Rect, expected: Rect) {
  close(actual.xMm, expected.xMm)
  close(actual.yMm, expected.yMm)
  close(actual.widthMm, expected.widthMm)
  close(actual.heightMm, expected.heightMm)
}

function assertInside(item: PrintLayoutItem, rect: Rect) {
  for (const value of [item.xMm, item.yMm, item.widthMm, item.heightMm]) assert.ok(Number.isFinite(value))
  assert.ok(item.widthMm > 0 && item.heightMm > 0)
  assert.ok(item.xMm >= rect.xMm - EPSILON_MM)
  assert.ok(item.yMm >= rect.yMm - EPSILON_MM)
  assert.ok(item.xMm + item.widthMm <= rect.xMm + rect.widthMm + EPSILON_MM)
  assert.ok(item.yMm + item.heightMm <= rect.yMm + rect.heightMm + EPSILON_MM)
}

function assertAspect(item: PrintLayoutItem, source: PrintLayoutImage) {
  const expectedRatio = source.rotation === 90 || source.rotation === 270
    ? source.heightPx / source.widthPx
    : source.widthPx / source.heightPx
  const relativeError = Math.abs((item.widthMm / item.heightMm) / expectedRatio - 1)
  assert.ok(relativeError <= 1e-12, `Aspect ratio changed by ${relativeError}`)
}

// Independent, manually calculated cell coordinates for 10mm margins and 5mm gaps.
// Matching source ratios fill each cell, making the grid observable through the public API.
const grids = [
  { grid: 1, orientation: 'portrait', shape: '1x1', source: [1900, 2770], cells: [[10, 10, 190, 277]] },
  { grid: 1, orientation: 'landscape', shape: '1x1', source: [2770, 1900], cells: [[10, 10, 277, 190]] },
  { grid: 2, orientation: 'portrait', shape: '1x2', source: [1900, 1360], cells: [[10, 10, 190, 136], [10, 151, 190, 136]] },
  { grid: 2, orientation: 'landscape', shape: '2x1', source: [1360, 1900], cells: [[10, 10, 136, 190], [151, 10, 136, 190]] },
  { grid: 4, orientation: 'portrait', shape: '2x2', source: [925, 1360], cells: [[10, 10, 92.5, 136], [107.5, 10, 92.5, 136], [10, 151, 92.5, 136], [107.5, 151, 92.5, 136]] },
  { grid: 4, orientation: 'landscape', shape: '2x2', source: [1360, 925], cells: [[10, 10, 136, 92.5], [151, 10, 136, 92.5], [10, 107.5, 136, 92.5], [151, 107.5, 136, 92.5]] },
  { grid: 6, orientation: 'portrait', shape: '2x3', source: [925, 890], cells: [[10, 10, 92.5, 89], [107.5, 10, 92.5, 89], [10, 104, 92.5, 89], [107.5, 104, 92.5, 89], [10, 198, 92.5, 89], [107.5, 198, 92.5, 89]] },
  { grid: 6, orientation: 'landscape', shape: '3x2', source: [890, 925], cells: [[10, 10, 89, 92.5], [104, 10, 89, 92.5], [198, 10, 89, 92.5], [10, 107.5, 89, 92.5], [104, 107.5, 89, 92.5], [198, 107.5, 89, 92.5]] },
] as const

for (const fixture of grids) {
  test(`${fixture.grid}-up ${fixture.orientation} uses ${fixture.shape} cells in row-major order`, () => {
    const images = Array.from({ length: fixture.grid }, (_, index) => image(`cell-${index}`, fixture.source[0], fixture.source[1]))
    const result = calculatePrintLayout(optionsFor(0, { images, grid: fixture.grid, orientation: fixture.orientation }))
    assert.equal(result.pages.length, 1)
    const page = result.pages[0]!
    assert.equal(page.widthMm, fixture.orientation === 'portrait' ? 210 : 297)
    assert.equal(page.heightMm, fixture.orientation === 'portrait' ? 297 : 210)
    assert.equal(page.items.length, fixture.grid)
    fixture.cells.forEach(([xMm, yMm, widthMm, heightMm], index) => {
      const item = page.items[index]!
      assert.equal(item.imageId, images[index]!.id)
      assert.equal(item.rotation, 0)
      assertRect(item, { xMm, yMm, widthMm, heightMm })
    })
  })
}

const firstCell: Rect = { xMm: 10, yMm: 10, widthMm: 92.5, heightMm: 136 }
const aspects = [
  { name: 'landscape', width: 1920, height: 1080 },
  { name: 'portrait', width: 1080, height: 1920 },
  { name: 'square', width: 1000, height: 1000 },
  { name: 'extremely wide', width: Number.MAX_SAFE_INTEGER, height: 1 },
  { name: 'extremely tall', width: 1, height: Number.MAX_SAFE_INTEGER },
] as const

for (const aspect of aspects) {
  test(`${aspect.name} images are contained, centered, and keep their aspect ratio`, () => {
    const source = image('aspect', aspect.width, aspect.height)
    const item = calculatePrintLayout(optionsFor(0, { images: [source] })).pages[0]!.items[0]!
    assertInside(item, firstCell)
    assertAspect(item, source)
    close(item.xMm + item.widthMm / 2, 56.25)
    close(item.yMm + item.heightMm / 2, 78)
    assert.ok(Math.abs(item.widthMm - 92.5) <= EPSILON_MM || Math.abs(item.heightMm - 136) <= EPSILON_MM)
  })
}

for (const rotation of [0, 90, 180, 270] as const) {
  test(`${rotation}-degree rotation keeps the clockwise angle and uses the effective dimensions`, () => {
    const source = image('rotated', 1920, 1080, rotation)
    const item = calculatePrintLayout(optionsFor(0, { images: [source] })).pages[0]!.items[0]!
    assert.equal(item.rotation, rotation)
    assertAspect(item, source)
    assertRect(item, rotation === 90 || rotation === 270
      ? { xMm: 18, yMm: 10, widthMm: 76.5, heightMm: 136 }
      : { xMm: 10, yMm: 51.984375, widthMm: 92.5, heightMm: 52.03125 })
  })
}

const paginationCases = [
  { grid: 4, count: 0, counts: [] },
  { grid: 4, count: 1, counts: [1] },
  { grid: 4, count: 4, counts: [4] },
  { grid: 4, count: 5, counts: [4, 1] },
  { grid: 4, count: 8, counts: [4, 4] },
  { grid: 4, count: 10, counts: [4, 4, 2] },
  { grid: 6, count: 12, counts: [6, 6] },
  { grid: 6, count: 13, counts: [6, 6, 1] },
  { grid: 2, count: 5, counts: [2, 2, 1] },
  { grid: 1, count: 3, counts: [1, 1, 1] },
] as const

for (const fixture of paginationCases) {
  test(`${fixture.grid}-up paginates ${fixture.count} images into [${fixture.counts}] without reordering`, () => {
    const options = optionsFor(fixture.count, { grid: fixture.grid })
    const result = calculatePrintLayout(options)
    assert.deepEqual(result.pages.map(page => page.items.length), fixture.counts)
    const ids = result.pages.flatMap(page => page.items.map(item => item.imageId))
    assert.deepEqual(ids, options.images.map(source => source.id))
    assert.equal(new Set(ids).size, fixture.count)
    for (const page of result.pages) {
      assert.equal(page.widthMm, 210)
      assert.equal(page.heightMm, 297)
    }
  })
}

test('empty images produce no pages for every grid and orientation', () => {
  for (const fixture of grids) {
    assert.deepEqual(calculatePrintLayout(optionsFor(0, fixture)), { pages: [] })
  }
})

test('a partial final page preserves the full grid size and slot positions', () => {
  for (const fixture of grids) {
    const full = calculatePrintLayout(optionsFor(fixture.grid, fixture)).pages[0]!
    const remainder = Math.max(1, fixture.grid - 1)
    const result = calculatePrintLayout(optionsFor(fixture.grid * 2 + remainder, fixture))
    const last = result.pages.at(-1)!
    assert.equal(last.items.length, remainder)
    last.items.forEach((item, index) => assertRect(item, full.items[index]!))
  }
})

test('IDs and user sorting are preserved without trimming or special object-key handling', () => {
  const images = ['z', '__proto__', 'constructor', ' photo ', 'a'].map(id => image(id))
  const result = calculatePrintLayout(optionsFor(0, { images }))
  assert.deepEqual(result.pages.flatMap(page => page.items.map(item => item.imageId)), images.map(source => source.id))
})

test('all supported grids keep finite boxes, aspect ratios, margins, and gaps across rotations', () => {
  const images = aspects.flatMap(aspect => [0, 90, 180, 270].map(rotation => image(
    `${aspect.name}-${rotation}`, aspect.width, aspect.height, rotation as PrintLayoutRotation,
  )))
  const sources = new Map(images.map(source => [source.id, source]))
  for (const fixture of grids) {
    for (const settings of [
      { marginMm: 0, gapMm: 0 },
      { marginMm: 10, gapMm: 5 },
      { marginMm: 10.25, gapMm: 2.75 },
      { marginMm: 104.999, gapMm: 0.0001 },
    ]) {
      const result = calculatePrintLayout(optionsFor(0, { ...fixture, ...settings, images }))
      for (const page of result.pages) {
        const content: Rect = {
          xMm: settings.marginMm,
          yMm: settings.marginMm,
          widthMm: page.widthMm - 2 * settings.marginMm,
          heightMm: page.heightMm - 2 * settings.marginMm,
        }
        for (const [index, item] of page.items.entries()) {
          assertInside(item, content)
          assertAspect(item, sources.get(item.imageId)!)
          for (const other of page.items.slice(index + 1)) {
            const horizontalGap = Math.max(item.xMm - (other.xMm + other.widthMm), other.xMm - (item.xMm + item.widthMm))
            const verticalGap = Math.max(item.yMm - (other.yMm + other.heightMm), other.yMm - (item.yMm + item.heightMm))
            assert.ok(Math.max(horizontalGap, verticalGap) >= settings.gapMm - EPSILON_MM)
          }
        }
      }
    }
  }
})

test('invalid options containers and modes are rejected at the public entry point', () => {
  for (const options of [undefined, null, [], 1, 'grid', true]) {
    assert.throws(() => calculateUnknown(options), { name: 'TypeError', message: 'Print layout options must be an object.' })
  }
  for (const mode of [undefined, null, '', 'GRID', 'unknown', 4]) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), mode }), /mode must be "grid" or "auto"/)
  }
})

test('images must be an array of image objects, including dense entries', () => {
  for (const images of [undefined, null, {}, 'images', new Set()]) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), images }), { name: 'TypeError', message: 'images must be an array.' })
  }
  for (const entry of [undefined, null, [], 1, 'image']) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), images: [entry] }), /images\[0\] must be an image object/)
  }
  assert.throws(() => calculateUnknown({ ...optionsFor(), images: new Array(1) }), /images\[0\] must be an image object/)
})

test('empty or non-string IDs and duplicate IDs are rejected', () => {
  for (const id of ['', ' \t\n', undefined, null, 1]) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), images: [{ ...image('valid'), id }] }), /id must be a non-empty string/)
  }
  assert.throws(() => calculatePrintLayout(optionsFor(0, { images: [image('same'), image('same')] })), /Image IDs must be unique/)
})

for (const dimension of ['widthPx', 'heightPx'] as const) {
  test(`${dimension} must be a positive safe integer`, () => {
    for (const value of [0, -1, 0.5, Number.NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, undefined, null, '1920', true]) {
      assert.throws(
        () => calculateUnknown({ ...optionsFor(), images: [{ ...image('invalid'), [dimension]: value }] }),
        new RegExp(`${dimension} must be a positive safe integer`),
      )
    }
  })
}

test('rotations outside the four clockwise quarter-turn angles are rejected', () => {
  for (const rotation of [-90, 45, 360, Number.NaN, Infinity, undefined, null, '90', true]) {
    assert.throws(
      () => calculateUnknown({ ...optionsFor(), images: [{ ...image('invalid'), rotation }] }),
      /rotation must be 0, 90, 180, or 270/,
    )
  }
})

test('runtime paper and orientation validation reuses the page model', () => {
  for (const paper of ['Letter', 'A3', 'a4', undefined, null]) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), paper }), /paper must be "A4"/)
  }
  for (const orientation of ['diagonal', 'Portrait', undefined, null]) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), orientation }), /orientation must be "portrait" or "landscape"/)
  }
})

test('grid mode requires a supported numeric capacity', () => {
  for (const grid of [undefined, null, 0, 3, 8, Number.NaN, Infinity, '4', true, '__proto__']) {
    assert.throws(() => calculateUnknown({ ...optionsFor(), grid }), /grid must be 1, 2, 4, or 6 images per page/)
  }
})

test('negative, non-finite, or non-numeric margins and gaps are rejected', () => {
  for (const field of ['marginMm', 'gapMm'] as const) {
    for (const value of [-1, Number.NaN, Infinity, -Infinity, undefined, null, '10', true]) {
      assert.throws(
        () => calculateUnknown({ ...optionsFor(), [field]: value }),
        new RegExp(`${field} must be a finite, non-negative number`),
      )
    }
  }
})

test('margins that leave no content are rejected even when there are no images', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const marginMm of [105, 106, Number.MAX_VALUE]) {
      assert.throws(() => calculatePrintLayout(optionsFor(0, { orientation, marginMm })), /positive content width and height/)
    }
  }
})

test('gaps that exhaust a grid dimension are rejected, including overflow and empty input', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const [grid, threshold] of [[2, 277], [4, 190], [6, 138.5]] as const) {
      for (const gapMm of [threshold, threshold + 1, Number.MAX_VALUE]) {
        for (const count of [0, grid]) {
          assert.throws(
            () => calculatePrintLayout(optionsFor(count, { grid, orientation, gapMm })),
            /gapMm must leave a positive grid cell width and height/,
          )
        }
      }
      const result = calculatePrintLayout(optionsFor(grid, { grid, orientation, gapMm: threshold - 1e-9 }))
      for (const item of result.pages[0]!.items) assert.ok(item.widthMm > 0 && item.heightMm > 0)
    }
  }
})

test('one-up has no internal gaps and accepts any finite non-negative gap', () => {
  const normal = calculatePrintLayout(optionsFor(2, { grid: 1, gapMm: 0 }))
  assert.deepEqual(calculatePrintLayout(optionsFor(2, { grid: 1, gapMm: Number.MAX_VALUE })), normal)
})

test('the shared entry point supports auto mode without requiring a grid', () => {
  for (const images of [[], [image('auto')]]) {
    const result = calculatePrintLayout({ images, paper: 'A4', orientation: 'portrait', mode: 'auto', marginMm: 10, gapMm: 5 })
    assert.deepEqual(result.pages.flatMap(page => page.items.map(item => item.imageId)), images.map(source => source.id))
    assert.equal(result.pages.length, images.length)
  }
})

test('frozen input is unchanged and repeated synchronous calls return independent plain data', () => {
  const images = Object.freeze(Array.from({ length: 7 }, (_, index) => Object.freeze(image(
    `frozen-${index}`, 1920, 1080, ([0, 90, 180, 270] as const)[index % 4]!,
  ))))
  const options = Object.freeze(optionsFor(0, { images }))
  const snapshot = structuredClone(options)
  const first = calculatePrintLayout(options)
  const second = calculatePrintLayout(options)
  assert.equal(first instanceof Promise, false)
  assert.deepEqual(first, second)
  assert.deepEqual(options, snapshot)
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)
  assert.notStrictEqual(first.pages[0]!.items[0], second.pages[0]!.items[0])
  first.pages[0]!.items[0]!.xMm = 999
  assert.deepEqual(calculatePrintLayout(options), second)
  assert.deepEqual(options, snapshot)
})

test('the five-image portrait example has the expected two pages and real coordinates', () => {
  const images = [
    image('image-1', 1920, 1080),
    image('image-2', 1080, 1920),
    image('image-3', 1000, 1000),
    image('image-4', 1080, 1920, 90),
    image('image-5', 1600, 1200, 180),
  ]
  const result = calculatePrintLayout(optionsFor(0, { images }))
  assert.deepEqual(result.pages.map(page => page.items.length), [4, 1])
  const expected = [
    { xMm: 10, yMm: 51.984375, widthMm: 92.5, heightMm: 52.03125 },
    { xMm: 115.5, yMm: 10, widthMm: 76.5, heightMm: 136 },
    { xMm: 10, yMm: 172.75, widthMm: 92.5, heightMm: 92.5 },
    { xMm: 107.5, yMm: 192.984375, widthMm: 92.5, heightMm: 52.03125 },
    { xMm: 10, yMm: 43.3125, widthMm: 92.5, heightMm: 69.375 },
  ]
  result.pages.flatMap(page => page.items).forEach((item, index) => {
    assertRect(item, expected[index]!)
    assert.equal(item.imageId, images[index]!.id)
    assert.equal(item.rotation, images[index]!.rotation)
  })
})
