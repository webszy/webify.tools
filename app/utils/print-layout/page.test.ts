import assert from 'node:assert/strict'
import test from 'node:test'
import { getPageGeometry } from './page'

type PageOptions = Parameters<typeof getPageGeometry>[0]

test('A4 portrait is 210 by 297 millimeters', () => {
  const page = getPageGeometry({ paper: 'A4', orientation: 'portrait', marginMm: 10 })
  assert.equal(page.widthMm, 210)
  assert.equal(page.heightMm, 297)
})

test('A4 landscape is 297 by 210 millimeters', () => {
  const page = getPageGeometry({ paper: 'A4', orientation: 'landscape', marginMm: 10 })
  assert.equal(page.widthMm, 297)
  assert.equal(page.heightMm, 210)
})

test('portrait with 10mm margins has a 190 by 277mm content rectangle', () => {
  const page = getPageGeometry({ paper: 'A4', orientation: 'portrait', marginMm: 10 })
  assert.deepEqual(page.contentRect, { xMm: 10, yMm: 10, widthMm: 190, heightMm: 277 })
})

test('landscape with 10mm margins has a 277 by 190mm content rectangle', () => {
  const page = getPageGeometry({ paper: 'A4', orientation: 'landscape', marginMm: 10 })
  assert.deepEqual(page.contentRect, { xMm: 10, yMm: 10, widthMm: 277, heightMm: 190 })
})

test('zero margins leave the entire sheet available in either orientation', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const page = getPageGeometry({ paper: 'A4', orientation, marginMm: 0 })
    assert.deepEqual(page.contentRect, {
      xMm: 0,
      yMm: 0,
      widthMm: page.widthMm,
      heightMm: page.heightMm,
    })
  }
})

test('fractional millimeter margins are preserved without pixel rounding', () => {
  const page = getPageGeometry({ paper: 'A4', orientation: 'portrait', marginMm: 10.25 })
  assert.deepEqual(page.contentRect, { xMm: 10.25, yMm: 10.25, widthMm: 189.5, heightMm: 276.5 })
})

test('negative and non-finite margins are rejected with a clear error', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const marginMm of [-1, -Number.MIN_VALUE, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.throws(
        () => getPageGeometry({ paper: 'A4', orientation, marginMm }),
        { name: 'RangeError', message: 'marginMm must be a finite, non-negative number.' },
      )
    }
  }
})

test('margins that remove the available width or height are rejected', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const marginMm of [105, 105.01, 148.5, 149, Number.MAX_VALUE]) {
      assert.throws(
        () => getPageGeometry({ paper: 'A4', orientation, marginMm }),
        { name: 'RangeError', message: 'marginMm must leave a positive content width and height.' },
      )
    }
  }
})

test('a margin just below the limit keeps finite, positive content dimensions', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const page = getPageGeometry({ paper: 'A4', orientation, marginMm: 104.999 })
    assert.ok(Number.isFinite(page.contentRect.widthMm) && page.contentRect.widthMm > 0)
    assert.ok(Number.isFinite(page.contentRect.heightMm) && page.contentRect.heightMm > 0)
  }
})

test('unsupported runtime paper and orientation values are rejected', () => {
  assert.throws(
    () => getPageGeometry({ paper: 'Letter' as PageOptions['paper'], orientation: 'portrait', marginMm: 10 }),
    { name: 'RangeError', message: 'paper must be "A4".' },
  )
  assert.throws(
    () => getPageGeometry({ paper: 'A4', orientation: 'diagonal' as PageOptions['orientation'], marginMm: 10 }),
    { name: 'RangeError', message: 'orientation must be "portrait" or "landscape".' },
  )
})

test('identical inputs give independent, identical results without mutating input', () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const options = Object.freeze({ paper: 'A4', orientation, marginMm: 10 } satisfies PageOptions)
    const original = { ...options }
    const first = getPageGeometry(options)
    const second = getPageGeometry(options)

    assert.deepEqual(first, second)
    assert.deepEqual(options, original)
    assert.notStrictEqual(first, second)
    assert.notStrictEqual(first.contentRect, second.contentRect)

    first.contentRect.widthMm = 1
    assert.deepEqual(getPageGeometry(options), second)
    assert.deepEqual(options, original)
  }
})
