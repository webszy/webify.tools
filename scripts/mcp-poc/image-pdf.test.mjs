import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { syntheticImage, verifyImagePdf } from './ordered-images.mjs'

test('parsed image PDF must match placements, source pixels and page order even for identical sizes', async () => {
  const pdf = await PDFDocument.create()
  const expected = []
  for (const source of [syntheticImage(1, 120, 60), syntheticImage(2, 120, 60)]) {
    const page = pdf.addPage([280, 180])
    page.drawImage(await pdf.embedPng(source.data), { x: 20, y: 50, width: 240, height: 120 })
    expected.push({ width: 280, height: 180, items: [{ source, x: 20, y: 10, width: 240, height: 120 }] })
  }
  const bytes = Buffer.from(await pdf.save())
  const result = await verifyImagePdf(bytes, expected)
  assert.deepEqual(result.pages.map(p => p.drawings[0].pixelsChecked), [7200, 7200])
  await assert.rejects(verifyImagePdf(bytes, [...expected].reverse()), /Wrong image content/)
  await assert.rejects(verifyImagePdf(bytes, expected.slice(1)), assert.AssertionError)
  const [first, second] = expected
  for (const change of [{ width: 230 }, { x: 10 }, { y: 20 }, { rotation: 180 }]) {
    const altered = { ...first, items: [{ ...first.items[0], ...change }] }
    await assert.rejects(verifyImagePdf(bytes, [altered, second]), /Unexpected PDF geometry/)
  }
  const altered = await PDFDocument.load(bytes)
  altered.getPage(0).drawRectangle({ x: 20, y: 50, width: 40, height: 30 })
  await assert.rejects(verifyImagePdf(Buffer.from(await altered.save()), expected), /Unexpected PDF drawing operation/)
})
