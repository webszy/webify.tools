import assert from 'node:assert/strict'
import test from 'node:test'
import { calculatePrintLayout } from './index'
import type { PrintLayoutImage, PrintLayoutItem, PrintLayoutOptions, PrintLayoutPage, PrintLayoutResult, PrintLayoutRotation } from './index'

type AutoOptions = Extract<PrintLayoutOptions, { mode: 'auto' }>
const EPSILON_MM = 1e-9

function image(id: string, widthPx = 1920, heightPx = 1080, rotation: PrintLayoutRotation = 0): PrintLayoutImage {
  return { id, widthPx, heightPx, rotation }
}

function optionsFor(images: readonly PrintLayoutImage[], overrides: Partial<AutoOptions> = {}): AutoOptions {
  return { images, paper: 'A4', orientation: 'portrait', mode: 'auto', marginMm: 10, gapMm: 5, ...overrides }
}

function mixedImages(count: number): PrintLayoutImage[] {
  const sizes = [[1920, 1080], [1080, 1920], [1000, 1000], [1200, 900], [900, 1200], [2000, 1000], [1500, 1000], [1000, 1500]] as const
  return Array.from({ length: count }, (_, index) => {
    const [width, height] = sizes[index % sizes.length]!
    return image(`image-${index + 1}`, width, height)
  })
}

function close(actual: number, expected: number) {
  assert.ok(Number.isFinite(actual))
  assert.ok(Math.abs(actual - expected) <= EPSILON_MM, `Expected ${actual} to be within ${EPSILON_MM}mm of ${expected}`)
}

/** Read the row structure from ordinary result coordinates, without private algorithm data. */
function rowsOf(page: PrintLayoutPage): PrintLayoutItem[][] {
  const rows: PrintLayoutItem[][] = []
  for (const item of page.items) {
    const previous = rows.at(-1)
    if (previous && Math.abs(previous[0]!.yMm - item.yMm) <= EPSILON_MM) previous.push(item)
    else rows.push([item])
  }
  return rows
}

function assertLayout(result: PrintLayoutResult, options: AutoOptions) {
  const ids = result.pages.flatMap(page => page.items.map(item => item.imageId))
  assert.deepEqual(ids, options.images.map(source => source.id))
  assert.equal(new Set(ids).size, options.images.length)
  const sources = new Map(options.images.map(source => [source.id, source]))
  for (const page of result.pages) {
    assert.equal(page.widthMm, options.orientation === 'portrait' ? 210 : 297)
    assert.equal(page.heightMm, options.orientation === 'portrait' ? 297 : 210)
    assert.ok(page.items.length >= 1 && page.items.length <= 6)
    const rows = rowsOf(page)
    assert.ok(rows.length <= 3)
    for (const item of page.items) {
      for (const value of [item.xMm, item.yMm, item.widthMm, item.heightMm]) assert.ok(Number.isFinite(value))
      assert.ok(item.widthMm > 0 && item.heightMm > 0)
      assert.ok(item.xMm >= 0 && item.yMm >= 0)
      assert.ok(item.xMm >= options.marginMm - EPSILON_MM)
      assert.ok(item.yMm >= options.marginMm - EPSILON_MM)
      assert.ok(item.xMm + item.widthMm <= page.widthMm - options.marginMm + EPSILON_MM)
      assert.ok(item.yMm + item.heightMm <= page.heightMm - options.marginMm + EPSILON_MM)
      const source = sources.get(item.imageId)!
      assert.equal(item.rotation, source.rotation)
      const aspect = source.rotation === 90 || source.rotation === 270
        ? source.heightPx / source.widthPx
        : source.widthPx / source.heightPx
      assert.ok(Math.abs((item.widthMm / item.heightMm) / aspect - 1) <= 1e-12)
      if (page.items.length > 1) assert.ok(Math.min(item.widthMm, item.heightMm) >= 45 - EPSILON_MM)
      else {
        // A single image must use the largest possible contain size, including fallback pages.
        assert.ok(Math.abs(item.widthMm - (page.widthMm - 2 * options.marginMm)) <= EPSILON_MM
          || Math.abs(item.heightMm - (page.heightMm - 2 * options.marginMm)) <= EPSILON_MM)
      }
    }
    for (const [rowIndex, row] of rows.entries()) {
      assert.ok(row.length <= 3)
      const first = row[0]!
      const last = row.at(-1)!
      close((first.xMm + last.xMm + last.widthMm) / 2, page.widthMm / 2)
      row.forEach((item, index) => {
        close(item.yMm, first.yMm)
        close(item.heightMm, first.heightMm)
        if (index > 0) {
          const previous = row[index - 1]!
          close(item.xMm - previous.xMm - previous.widthMm, options.gapMm)
        }
      })
      if (rowIndex > 0) {
        const previous = rows[rowIndex - 1]![0]!
        close(first.yMm - previous.yMm - previous.heightMm, options.gapMm)
      }
    }
    const first = rows[0]![0]!
    const last = rows.at(-1)![0]!
    close((first.yMm + last.yMm + last.heightMm) / 2, page.heightMm / 2)
    for (const [index, item] of page.items.entries()) {
      for (const other of page.items.slice(index + 1)) {
        const horizontalGap = Math.max(item.xMm - other.xMm - other.widthMm, other.xMm - item.xMm - item.widthMm)
        const verticalGap = Math.max(item.yMm - other.yMm - other.heightMm, other.yMm - item.yMm - item.heightMm)
        assert.ok(Math.max(horizontalGap, verticalGap) >= options.gapMm - EPSILON_MM)
      }
    }
  }
}

test('auto returns zero pages for empty inputs in either orientation', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    assert.deepEqual(calculatePrintLayout(optionsFor([], { orientation })), { pages: [] })
  }
})

for (const [name, width, height] of [['landscape', 1920, 1080], ['portrait', 1080, 1920], ['square', 1000, 1000]] as const) {
  test(`a single ${name} image uses the largest centered contain size`, () => {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const options = optionsFor([image(name, width, height)], { orientation })
      const result = calculatePrintLayout(options)
      assert.equal(result.pages.length, 1)
      assertLayout(result, options)
    }
  })
}

for (const [name, images] of [
  ['two landscape images', [image('a'), image('b')]],
  ['two portrait images', [image('a', 1080, 1920), image('b', 1080, 1920)]],
  ['a landscape and a portrait image', [image('a'), image('b', 1080, 1920)]],
] as const) {
  test(`${name} share a page without distortion`, () => {
    const options = optionsFor(images)
    const result = calculatePrintLayout(options)
    assert.equal(result.pages.length, 1)
    assert.equal(result.pages[0]!.items.length, 2)
    assertLayout(result, options)
  })
}

for (const count of [4, 6, 10, 20]) {
  test(`${count} mixed images paginate in order, exactly once, in either orientation`, () => {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const options = optionsFor(mixedImages(count), { orientation })
      const result = calculatePrintLayout(options)
      assert.ok(result.pages.length >= Math.ceil(count / 6))
      assert.ok(result.pages.length < count)
      assertLayout(result, options)
    }
  })
}

test('four landscape images fit on one page', () => {
  const options = optionsFor(Array.from({ length: 4 }, (_, index) => image(`landscape-${index}`)))
  const result = calculatePrintLayout(options)
  assert.equal(result.pages.length, 1)
  assertLayout(result, options)
})

test('six 16:9 images choose three rows of two instead of undersized three-column rows', () => {
  const options = optionsFor(Array.from({ length: 6 }, (_, index) => image(`landscape-${index}`)))
  const result = calculatePrintLayout(options)
  assert.equal(result.pages.length, 1)
  assert.deepEqual(rowsOf(result.pages[0]!).map(row => row.length), [2, 2, 2])
  for (const item of result.pages[0]!.items) {
    close(item.widthMm, 92.5)
    close(item.heightMm, 52.03125)
  }
  assertLayout(result, options)
})

test('image count takes priority over a larger-area candidate with fewer images', () => {
  const images = Array.from({ length: 6 }, (_, index) => image(`landscape-${index}`))
  const six = calculatePrintLayout(optionsFor(images))
  const four = calculatePrintLayout(optionsFor(images.slice(0, 4)))
  const area = (page: PrintLayoutPage) => page.items.reduce((sum, item) => sum + item.widthMm * item.heightMm, 0)
  assert.equal(six.pages.length, 1)
  assert.equal(six.pages[0]!.items.length, 6)
  assert.ok(area(six.pages[0]!) < area(four.pages[0]!))
})

test('the next page starts after the selected prefix without looking beyond six images', () => {
  const images = Array.from({ length: 12 }, (_, index) => image(`landscape-${index}`))
  assert.deepEqual(calculatePrintLayout(optionsFor(images)).pages.map(page => page.items.length), [6, 6])
  const seven = calculatePrintLayout(optionsFor(images.slice(0, 7)))
  assert.deepEqual(seven.pages.map(page => page.items.length), [6, 1])
  const six = calculatePrintLayout(optionsFor(images.slice(0, 6)))
  assert.deepEqual(seven.pages[0], six.pages[0])
})

test('mixed rows have dynamic heights and the whole layout stays centered', () => {
  const images = [
    ...Array.from({ length: 3 }, (_, index) => image(`portrait-${index}`, 1080, 1920)),
    ...Array.from({ length: 3 }, (_, index) => image(`landscape-${index}`)),
  ]
  const options = optionsFor(images)
  const result = calculatePrintLayout(options)
  assert.equal(result.pages.length, 1)
  const rows = rowsOf(result.pages[0]!)
  assert.deepEqual(rows.map(row => row.length), [3, 1, 2])
  close(rows[0]![0]!.heightMm, 320 / 3)
  close(rows[1]![0]!.heightMm, 106.875)
  close(rows[2]![0]!.heightMm, 52.03125)
  assertLayout(result, options)
})

test('equal-count candidates choose greater actual image area', () => {
  const options = optionsFor([image('a', 1000, 1000), image('b', 1000, 1000)])
  const result = calculatePrintLayout(options)
  const page = result.pages[0]!
  assert.equal(result.pages.length, 1)
  assert.deepEqual(rowsOf(page).map(row => row.length), [1, 1])
  for (const item of page.items) {
    close(item.widthMm, 136)
    close(item.heightMm, 136)
  }
  // Two squares side by side would be only 92.5mm each (17,112.5mm² total).
  close(page.items.reduce((sum, item) => sum + item.widthMm * item.heightMm, 0), 36992)
  assertLayout(result, options)
})

test('rows shrink by the same scale and equal-area ties use stable candidate order', () => {
  const options = optionsFor(['a', 'b', 'c'].map(id => image(id, 1000, 1000)))
  const result = calculatePrintLayout(options)
  const rows = rowsOf(result.pages[0]!)
  assert.deepEqual(rows.map(row => row.length), [1, 2])
  close(rows[0]![0]!.heightMm / 190, rows[1]![0]!.heightMm / 92.5)
  assert.ok(rows[0]![0]!.heightMm < 190)
  assert.ok(rows[1]![0]!.heightMm < 92.5)
  for (let iteration = 0; iteration < 5; iteration++) assert.deepEqual(calculatePrintLayout(options), result)
  assertLayout(result, options)
})

for (const rotation of [0, 90, 180, 270] as const) {
  test(`${rotation}-degree user rotation follows the Fixed Grid bounding-box convention`, () => {
    const options = optionsFor([image('rotated', 1920, 1080, rotation)])
    const result = calculatePrintLayout(options)
    const item = result.pages[0]!.items[0]!
    const grid = calculatePrintLayout({ ...options, mode: 'grid', grid: 1 }).pages[0]!.items[0]!
    assert.equal(item.rotation, rotation)
    for (const field of ['xMm', 'yMm', 'widthMm', 'heightMm'] as const) close(item[field], grid[field])
    close(item.widthMm, rotation === 90 || rotation === 270 ? 155.8125 : 190)
    close(item.heightMm, rotation === 90 || rotation === 270 ? 277 : 106.875)
    assertLayout(result, options)
  })
}

test('the 45mm short-edge boundary is accepted but genuinely undersized mixing is rejected', () => {
  const images = ['a', 'b', 'c'].map(id => image(id, 1000, 1000))
  const options = optionsFor(images, { marginMm: 82.5 })
  const result = calculatePrintLayout(options)
  assert.deepEqual(result.pages.map(page => page.items.length), [2, 1])
  for (const item of result.pages.flatMap(page => page.items)) close(Math.min(item.widthMm, item.heightMm), 45)
  assertLayout(result, options)

  const smallerOptions = optionsFor(images, { marginMm: 82.5001 })
  const smaller = calculatePrintLayout(smallerOptions)
  assert.deepEqual(smaller.pages.map(page => page.items.length), [1, 1, 1])
  assertLayout(smaller, smallerOptions)
})

test('extreme wide and tall images get their own maximum-size fallback pages', () => {
  const images = [image('before'), image('wide', Number.MAX_SAFE_INTEGER, 1), image('tall', 1, Number.MAX_SAFE_INTEGER), image('after')]
  for (const orientation of ['portrait', 'landscape'] as const) {
    const options = optionsFor(images, { orientation })
    const result = calculatePrintLayout(options)
    assert.deepEqual(result.pages.map(page => page.items.map(item => item.imageId)), [['before'], ['wide'], ['tall'], ['after']])
    for (const page of result.pages.slice(1, 3)) {
      assert.ok(Math.min(page.items[0]!.widthMm, page.items[0]!.heightMm) < 45)
    }
    assertLayout(result, options)
  }
})

test('extreme valid gaps terminate with one image per page instead of invalid candidates', () => {
  for (const gapMm of [277, 1000, Number.MAX_VALUE]) {
    const options = optionsFor(mixedImages(20), { gapMm })
    const result = calculatePrintLayout(options)
    assert.equal(result.pages.length, 20)
    assert.ok(result.pages.every(page => page.items.length === 1))
    assertLayout(result, options)
  }
})

test('tiny legal content rectangles degrade to single pages without losing images', () => {
  for (const marginMm of [104.999, 104.99999999999999]) {
    const options = optionsFor(mixedImages(6), { marginMm, gapMm: 0 })
    const result = calculatePrintLayout(options)
    assert.equal(result.pages.length, 6)
    assertLayout(result, options)
  }
})

test('all outputs stay finite and obey ratios, gaps, and margins across supported settings', () => {
  const images = [
    ...mixedImages(12).map((source, index) => ({ ...source, rotation: ([0, 90, 180, 270] as const)[index % 4]! })),
    image('extreme-wide', Number.MAX_SAFE_INTEGER, 1),
    image('extreme-tall', 1, Number.MAX_SAFE_INTEGER),
  ]
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const settings of [
      { marginMm: 0, gapMm: 0 },
      { marginMm: 10, gapMm: 5 },
      { marginMm: 10.25, gapMm: 2.75 },
      { marginMm: 82.5, gapMm: 5 },
      { marginMm: 104.999, gapMm: 0.0001 },
      { marginMm: 10, gapMm: Number.MAX_VALUE },
    ]) {
      const options = optionsFor(images, { orientation, ...settings })
      const result = calculatePrintLayout(options)
      assertLayout(result, options)
    }
  }
})

test('auto uses the same runtime image, paper, margin, and gap validation as grid mode', () => {
  const valid = optionsFor([image('valid')])
  const cases = [
    { change: { images: null }, error: /images must be an array/ },
    { change: { images: new Array(1) }, error: /must be an image object/ },
    { change: { images: [image(' ')] }, error: /id must be a non-empty string/ },
    { change: { images: [image('duplicate'), image('duplicate')] }, error: /Image IDs must be unique/ },
    { change: { images: [image('bad-width', 0)] }, error: /widthPx must be a positive safe integer/ },
    { change: { images: [image('bad-height', 1000, Number.MAX_SAFE_INTEGER + 1)] }, error: /heightPx must be a positive safe integer/ },
    { change: { images: [{ ...image('bad-rotation'), rotation: 45 }] }, error: /rotation must be 0, 90, 180, or 270/ },
    { change: { paper: 'Letter' }, error: /paper must be "A4"/ },
    { change: { orientation: 'diagonal' }, error: /orientation must be "portrait" or "landscape"/ },
    { change: { marginMm: -1 }, error: /marginMm must be a finite, non-negative number/ },
    { change: { marginMm: Number.NaN }, error: /marginMm must be a finite, non-negative number/ },
    { change: { marginMm: Infinity }, error: /marginMm must be a finite, non-negative number/ },
    { change: { marginMm: 105 }, error: /positive content width and height/ },
    { change: { gapMm: -1 }, error: /gapMm must be a finite, non-negative number/ },
    { change: { gapMm: Number.NaN }, error: /gapMm must be a finite, non-negative number/ },
    { change: { gapMm: Infinity }, error: /gapMm must be a finite, non-negative number/ },
  ]
  for (const { change, error } of cases) {
    assert.throws(() => calculatePrintLayout({ ...valid, ...change } as PrintLayoutOptions), error)
  }
  assert.throws(() => calculatePrintLayout(optionsFor([], { marginMm: 105 })), /positive content width and height/)
})

test('frozen inputs stay unchanged and repeated calls return independent synchronous plain data', () => {
  const images = Object.freeze(mixedImages(20).map(source => Object.freeze(source)))
  const options = Object.freeze(optionsFor(images))
  const snapshot = structuredClone(options)
  const first = calculatePrintLayout(options)
  const second = calculatePrintLayout(options)
  assert.equal(first instanceof Promise, false)
  assert.deepEqual(first, second)
  assert.deepEqual(options, snapshot)
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)
  assertLayout(first, options)
  first.pages[0]!.items[0]!.xMm = 999
  assert.deepEqual(calculatePrintLayout(options), second)
  assert.deepEqual(options, snapshot)
})
