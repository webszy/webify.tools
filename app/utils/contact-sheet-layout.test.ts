import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONTACT_SHEET_COLUMN_COUNTS,
  CONTACT_SHEET_FRAME_COUNTS,
  contactSheetFitScale,
  contactSheetRows,
  type ContactSheetLayout,
} from './contact-sheet-layout.ts'

/** Independent model of the CSS grid, used to verify the fit scale. */
function canvasHeight(width: number, layout: ContactSheetLayout) {
  const rows = contactSheetRows(layout.frames, layout.columns)
  const { columns, spacing, captionHeight, aspectRatio } = layout
  const cellWidth = (width - 2 * spacing - (columns - 1) * spacing) / columns
  return rows * (cellWidth / aspectRatio + captionHeight) + (rows - 1) * spacing + 2 * spacing
}

test('rows round up so a partial last row never becomes extra frames', () => {
  assert.equal(contactSheetRows(4, 2), 2)
  assert.equal(contactSheetRows(9, 3), 3)
  assert.equal(contactSheetRows(16, 5), 4)
  assert.equal(contactSheetRows(25, 4), 7)
  // 9 frames in 5 columns: 5 + 4, so the last row has four cells.
  assert.equal(contactSheetRows(9, 5), 2)
  assert.equal(contactSheetRows(4, 5), 1)
  for (const frames of CONTACT_SHEET_FRAME_COUNTS) {
    for (const columns of CONTACT_SHEET_COLUMN_COUNTS) {
      const rows = contactSheetRows(frames, columns)
      assert.ok(rows * columns >= frames, `${frames}/${columns} rows cover every frame`)
      assert.ok((rows - 1) * columns < frames, `${frames}/${columns} has no empty trailing row`)
    }
  }
})

test('invalid input yields an empty layout instead of NaN', () => {
  for (const [frames, columns] of [[0, 3], [9, 0], [Number.NaN, 3], [9, -1], [Number.POSITIVE_INFINITY, 3]] as const) {
    assert.equal(contactSheetRows(frames, columns), 0)
  }
  assert.deepEqual(contactSheetFitScale({ frames: 0, columns: 3, aspectRatio: 16 / 9, spacing: 8, captionHeight: 24 }), { coefficient: 0, offset: 0 })
  assert.deepEqual(contactSheetFitScale({ frames: 9, columns: 3, aspectRatio: 0, spacing: 8, captionHeight: 24 }), { coefficient: 0, offset: 0 })
})

test('fit scale keeps the canvas exactly at the available height', () => {
  for (const frames of CONTACT_SHEET_FRAME_COUNTS) {
    for (const columns of CONTACT_SHEET_COLUMN_COUNTS) {
      for (const aspectRatio of [16 / 9, 4 / 3, 9 / 16, 2.39]) {
        for (const spacing of [0, 8, 24]) {
          for (const captionHeight of [0, 24]) {
            const layout = { frames, columns, aspectRatio, spacing, captionHeight }
            const maxHeight = 520
            const { coefficient, offset } = contactSheetFitScale(layout)
            const width = coefficient * maxHeight + offset
            const label = `${frames}f/${columns}c ar=${aspectRatio.toFixed(2)} gap=${spacing} cap=${captionHeight}`
            assert.ok(width > 0, `${label} has a positive width`)
            assert.ok(Math.abs(canvasHeight(width, layout) - maxHeight) < 0.001, `${label} fits ${maxHeight}px`)
          }
        }
      }
    }
  }
})

test('taller layouts need a narrower canvas, and captions reduce it further', () => {
  const base = { frames: 9, columns: 3, aspectRatio: 16 / 9, spacing: 8, captionHeight: 24 }
  const width = (scale: { coefficient: number, offset: number }) => scale.coefficient * 500 + scale.offset
  const threeColumns = contactSheetFitScale(base)
  assert.ok(width(contactSheetFitScale({ ...base, columns: 2 })) < width(threeColumns))
  assert.ok(width(contactSheetFitScale({ ...base, columns: 4 })) > width(threeColumns))
  assert.ok(width(contactSheetFitScale({ ...base, captionHeight: 0 })) > width(threeColumns))
})
