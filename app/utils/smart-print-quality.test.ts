import assert from 'node:assert/strict'
import test from 'node:test'
import { calculatePrintLayout } from './print-layout'
import { getPrintImageQuality } from './smart-print-quality'

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`)

test('landscape, portrait and all user rotations use effective pixels in the final box direction', () => {
  for (const source of [{ widthPx: 1200, heightPx: 600 }, { widthPx: 600, heightPx: 1200 }]) {
    for (const rotation of [0, 90, 180, 270] as const) {
      const swapped = rotation % 180 !== 0
      const item = { widthMm: (swapped ? source.heightPx : source.widthPx) * 25.4 / 300, heightMm: (swapped ? source.widthPx : source.heightPx) * 25.4 / 300, rotation }
      assert.deepEqual(getPrintImageQuality(source, item), { dpi: 300, displayDpi: 300, level: 'good' })
    }
  }
})

test('the lower axis determines effective DPI; no DOM dimensions or DPI metadata is used', () => {
  const source = { widthPx: 600, heightPx: 600, dpi: 6000 }
  near(getPrintImageQuality(source, { widthMm: 50.8, heightMm: 101.6, rotation: 0 }).dpi, 150)
})

test('300, 200 and 150 boundaries classify without rounding lower resolutions into a better level', () => {
  for (const [dpi, level] of [[300, 'good'], [299.99, 'acceptable'], [200, 'acceptable'], [199.99, 'low'], [150, 'low'], [149.99, 'veryLow'], [1, 'veryLow']] as const) {
    const quality = getPrintImageQuality({ widthPx: 600, heightPx: 600 }, { widthMm: 600 * 25.4 / dpi, heightMm: 600 * 25.4 / dpi, rotation: 0 })
    near(quality.dpi, dpi)
    assert.equal(quality.level, level)
    assert.equal(quality.displayDpi, Math.floor(dpi))
  }
})

test('DPI follows actual grid and Auto results and does not modify input images or layout', () => {
  const images = Array.from({ length: 4 }, (_, index) => ({ id: String(index), widthPx: index % 2 ? 1080 : 1920, heightPx: index % 2 ? 1920 : 1080, rotation: 0 as const }))
  const before = structuredClone(images)
  const results = []
  for (const grid of [1, 2, 4, 6, 'auto'] as const) {
    const common = { images, paper: 'A4' as const, orientation: 'portrait' as const, marginMm: 10, gapMm: 5 }
    const result = calculatePrintLayout(grid === 'auto' ? { ...common, mode: 'auto' } : { ...common, mode: 'grid', grid })
    const snapshot = structuredClone(result)
    const item = result.pages[0]!.items[0]!
    const quality = getPrintImageQuality(images[0]!, item)
    near(quality.dpi, Math.min(1920 / (item.widthMm / 25.4), 1080 / (item.heightMm / 25.4)))
    results.push(quality.dpi)
    assert.deepEqual(result, snapshot)
  }
  assert.ok(results[2]! > results[0]!, 'Four-up prints the image smaller, increasing its effective DPI')
  assert.deepEqual(images, before)
})

test('extreme valid aspect ratios and tiny positive print boxes remain finite', () => {
  for (const [widthPx, heightPx] of [[8192, 1], [1, 8192], [1, 1]] as const) {
    const image = { id: 'image', widthPx, heightPx, rotation: 90 as const }
    const result = calculatePrintLayout({ images: [image], paper: 'A4', orientation: 'landscape', mode: 'auto', marginMm: 10, gapMm: 5 })
    assert.ok(Number.isFinite(getPrintImageQuality(image, result.pages[0]!.items[0]!).dpi))
  }
  assert.ok(Number.isFinite(getPrintImageQuality({ widthPx: 8192, heightPx: 8192 }, { widthMm: 1e-8, heightMm: 1e-8, rotation: 0 }).dpi))
})

test('invalid source or box dimensions fail clearly instead of returning NaN or Infinity', () => {
  const source = { widthPx: 100, heightPx: 100 }, box = { widthMm: 10, heightMm: 10, rotation: 0 as const }
  for (const value of [0, -1, NaN, Infinity]) assert.throws(() => getPrintImageQuality(source, { ...box, widthMm: value }), RangeError)
  for (const value of [0, -1, NaN, Infinity, 1.5]) assert.throws(() => getPrintImageQuality({ ...source, widthPx: value }, box), RangeError)
})
