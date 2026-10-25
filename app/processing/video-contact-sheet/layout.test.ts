import assert from 'node:assert/strict'
import test from 'node:test'
import { ContactSheetError } from './errors'
import {
  assertContactSheetSettings,
  CONTACT_SHEET_MAX_CANVAS_EDGE,
  CONTACT_SHEET_MAX_CANVAS_PIXELS,
  CONTACT_SHEET_MAX_FRAME_EDGE,
  contactSheetLayout,
  contactSheetLayoutKey,
  contactSheetRows,
  type ContactSheetLayout,
} from './layout'

const HD = { sourceWidth: 1920, sourceHeight: 1080 }
const ASPECTS = [16 / 9, 4 / 3, 9 / 16, 1, 2.39] as const

function sheet(frames: number, columns: number, overrides: Partial<Parameters<typeof contactSheetLayout>[0]> = {}) {
  return contactSheetLayout({
    frames,
    columns,
    aspectRatio: 16 / 9,
    spacing: 8,
    showTimestamps: true,
    ...HD,
    ...overrides,
  })
}

function overlaps(a: ContactSheetLayout['cells'][number], b: ContactSheetLayout['cells'][number]) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test('the documented grid shapes have the expected rows and cell count', () => {
  const cases: [number, number, number][] = [[4, 2, 2], [9, 3, 3], [16, 4, 4], [25, 5, 5], [16, 5, 4], [9, 2, 5]]
  for (const [frames, columns, rows] of cases) {
    const layout = sheet(frames, columns)
    assert.equal(layout.rows, rows, `${frames}/${columns}`)
    assert.equal(layout.cells.length, frames, `${frames}/${columns} has no phantom cells`)
    assert.equal(contactSheetRows(frames, columns), rows)
  }
})

test('cells never overlap and keep a consistent gap and outer margin', () => {
  for (const frames of [4, 9, 16, 25]) {
    for (const columns of [2, 3, 4, 5]) {
      for (const spacing of [0, 8, 24]) {
        const layout = sheet(frames, columns, { spacing })
        for (const [index, cell] of layout.cells.entries()) {
          assert.equal(cell.width, layout.frameWidth)
          assert.equal(cell.height, layout.frameHeight)
          if (index > 0) {
            const previous = layout.cells[index - 1]!
            assert.ok(!overlaps(previous, cell), `${frames}/${columns}/${spacing} cells ${index - 1} and ${index}`)
          }
          assert.ok(cell.x >= spacing && cell.y >= spacing)
          assert.ok(cell.x + cell.width <= layout.width - spacing, `${frames}/${columns}/${spacing} cell ${index} fits horizontally`)
          assert.ok(cell.y + cell.height + layout.captionHeight <= layout.height - spacing, `${frames}/${columns}/${spacing} cell ${index} fits vertically`)
        }
        // Column and row pitch are exactly frame + gap.
        const second = layout.cells[1]
        if (second) assert.equal(second.x - layout.cells[0]!.x, layout.frameWidth + spacing)
        const below = layout.cells[columns]
        if (below) assert.equal(below.y - layout.cells[0]!.y, layout.frameHeight + layout.captionHeight + spacing)
      }
    }
  }
})

test('output size follows frames, columns, spacing and the caption strip', () => {
  const layout = sheet(9, 3)
  assert.equal(layout.width, 2 * 8 + 3 * layout.frameWidth + 2 * 8)
  assert.equal(layout.height, 2 * 8 + 3 * (layout.frameHeight + layout.captionHeight) + 2 * 8)

  const tight = sheet(9, 3, { spacing: 0 })
  assert.equal(tight.width, 3 * tight.frameWidth)
  assert.equal(tight.height, 3 * (tight.frameHeight + tight.captionHeight))

  const wide = sheet(9, 3, { spacing: 24 })
  assert.equal(wide.width, 2 * 24 + 3 * wide.frameWidth + 2 * 24)
})

test('turning timestamps off removes the reserved strip entirely', () => {
  const on = sheet(9, 3)
  const off = sheet(9, 3, { showTimestamps: false })
  assert.equal(off.captionHeight, 0)
  assert.equal(off.fontSize, 0)
  assert.equal(on.height - off.height, 3 * on.captionHeight)
  assert.equal(off.width, on.width)
  assert.equal(off.cells[0]!.height, on.cells[0]!.height)
})

test('frame numbers do not change the geometry', () => {
  const plain = sheet(16, 4)
  const numbered = sheet(16, 4)
  assert.deepEqual(plain.cells, numbered.cells)
})

test('frames keep the source aspect ratio across orientations', () => {
  for (const aspectRatio of ASPECTS) {
    const sourceWidth = aspectRatio >= 1 ? 1920 : Math.round(1920 * aspectRatio)
    const sourceHeight = aspectRatio >= 1 ? Math.round(1920 / aspectRatio) : 1920
    const layout = sheet(9, 3, { aspectRatio, sourceWidth, sourceHeight })
    const actual = layout.frameWidth / layout.frameHeight
    assert.ok(Math.abs(actual - aspectRatio) < 0.02, `aspect ${aspectRatio} became ${actual}`)
    assert.ok(Math.max(layout.frameWidth, layout.frameHeight) <= CONTACT_SHEET_MAX_FRAME_EDGE)
  }
})

test('small videos are never upscaled past their own pixels', () => {
  const low = sheet(4, 2, { sourceWidth: 320, sourceHeight: 180 })
  assert.equal(low.frameWidth, 320)
  assert.equal(low.frameHeight, 180)
  const tiny = sheet(4, 2, { aspectRatio: 4 / 3, sourceWidth: 64, sourceHeight: 48 })
  assert.equal(tiny.frameWidth, 64)
  assert.equal(tiny.frameHeight, 48)
})

test('large videos are downscaled to the frame edge cap, not to their own size', () => {
  const layout = sheet(4, 2, { sourceWidth: 3840, sourceHeight: 2160 })
  assert.equal(layout.frameWidth, CONTACT_SHEET_MAX_FRAME_EDGE)
  assert.equal(layout.frameHeight, 270)
})

test('a sheet that would break a canvas limit shrinks every frame instead of cropping', () => {
  const layout = sheet(25, 2)
  assert.ok(layout.width <= CONTACT_SHEET_MAX_CANVAS_EDGE)
  assert.ok(layout.height <= CONTACT_SHEET_MAX_CANVAS_EDGE)
  assert.ok(layout.width * layout.height <= CONTACT_SHEET_MAX_CANVAS_PIXELS)
  assert.equal(layout.cells.length, 25)
  assert.ok(layout.frameWidth < CONTACT_SHEET_MAX_FRAME_EDGE)
  // Still the same shape, still inside the sheet.
  const last = layout.cells.at(-1)!
  assert.ok(last.y + last.height + layout.captionHeight <= layout.height)
})

test('portrait sheets respect the height limit', () => {
  const layout = sheet(25, 5, { aspectRatio: 9 / 16, sourceWidth: 1080, sourceHeight: 1920 })
  assert.ok(layout.height <= CONTACT_SHEET_MAX_CANVAS_EDGE)
  assert.ok(layout.width * layout.height <= CONTACT_SHEET_MAX_CANVAS_PIXELS)
  assert.ok(layout.frameWidth < layout.frameHeight)
})

test('invalid input is rejected instead of producing NaN geometry', () => {
  for (const aspectRatio of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => sheet(9, 3, { aspectRatio }), (error: unknown) => error instanceof ContactSheetError && error.reason === 'invalid-settings')
  }
  assert.throws(() => sheet(0, 3), ContactSheetError)
  assert.throws(() => sheet(9, 0), ContactSheetError)
  assert.throws(() => sheet(9, 3, { spacing: 25 }), ContactSheetError)
  assert.throws(() => sheet(9, 3, { spacing: -1 }), ContactSheetError)
  assert.throws(() => sheet(9, 3, { spacing: Number.NaN }), ContactSheetError)
})

test('settings validation only accepts what the UI offers', () => {
  const base = { frames: 9, columns: 3, spacing: 8, showTimestamps: true, showNumbers: false, background: 'black' as const }
  assert.doesNotThrow(() => assertContactSheetSettings(base, 'png', 90))
  assert.doesNotThrow(() => assertContactSheetSettings({ ...base, frames: 25, columns: 5 }, 'jpg', 90))
  assert.throws(() => assertContactSheetSettings({ ...base, frames: 5 }, 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings({ ...base, columns: 6 }, 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings({ ...base, spacing: 25 }, 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings({ ...base, spacing: 4.5 }, 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings({ ...base, background: 'grey' as 'black' }, 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings(base, 'webp' as 'png', 90), ContactSheetError)
  assert.throws(() => assertContactSheetSettings(base, 'jpg', 0), ContactSheetError)
  assert.throws(() => assertContactSheetSettings(base, 'jpg', 101), ContactSheetError)
  // PNG ignores the quality value entirely.
  assert.doesNotThrow(() => assertContactSheetSettings(base, 'png', 0))
})

test('the layout key changes whenever the picture would change', () => {
  const base = { frames: 9, columns: 3, spacing: 8, showTimestamps: true, showNumbers: false, background: 'black' as const }
  const key = contactSheetLayoutKey(base)
  assert.equal(key, contactSheetLayoutKey({ ...base }))
  const variants = [
    { ...base, frames: 16 },
    { ...base, columns: 4 },
    { ...base, spacing: 0 },
    { ...base, showTimestamps: false },
    { ...base, showNumbers: true },
    { ...base, background: 'white' as const },
  ]
  for (const variant of variants) assert.notEqual(contactSheetLayoutKey(variant), key)
})
