import assert from 'node:assert/strict'
import test from 'node:test'
import { pdfToImageDefinition as recipe } from '../../app/agent/tools/pdf-to-image.ts'
import { rasterPlan } from './pdf-to-image.mjs'

const sizes = Array.from({ length: 3 }, () => ({ width: 120, height: 72 }))
const selected = { scope: 'selected', pages: [3, 1, 3] }

test('PDF raster scope is one-based, distinct and ascending with conditional JPEG quality', () => {
  assert.deepEqual(rasterPlan(recipe, sizes, {}).pages, [1, 2, 3])
  const png = rasterPlan(recipe, sizes, selected)
  assert.deepEqual(png.pages, [1, 3])
  assert.equal(png.outcome, 'zip')
  assert.equal(png.quality, undefined)
  assert.equal(png.dpi, 150)
  const single = rasterPlan(recipe, sizes, { ...selected, pages: [2, 2], format: 'jpg', resolution: 'high' })
  assert.equal(single.outcome, 'jpg')
  assert.equal(single.quality, 90)
  assert.deepEqual(single.images, [{ page: 2, width: 360, height: 216, requestedDpi: 216, effectiveDpi: 216, reduced: false }])
  for (const pages of [[], [0], [1, 4], [1.5], ['2'], null, Array(101).fill(1)]) {
    assert.throws(() => rasterPlan(recipe, sizes, { ...selected, pages }), /invalid_pages/)
  }
  assert.throws(() => rasterPlan(recipe, sizes, { pages: [2] }), /invalid_pages/)
  assert.throws(() => rasterPlan(recipe, sizes, { quality: 50 }), /quality_not_applicable/)
  for (const quality of [0, 1.5, 101, '70', null]) {
    assert.throws(() => rasterPlan(recipe, sizes, { format: 'jpg', quality }), /parameter_mismatch/)
  }
  assert.throws(() => rasterPlan(recipe, sizes, { resolution: 600 }), /parameter_mismatch/)
  assert.throws(() => rasterPlan(recipe, Array(101).fill(sizes[0]), {}), /invalid_input/)
})

test('PDF raster requires explicit consent for reduced DPI, independently of host budget', () => {
  const wide = [{ width: 2100, height: 72 }]
  for (const consent of [false, undefined, 'true']) {
    assert.throws(() => rasterPlan(recipe, wide, { resolution: 'print' }, consent), /reduction_not_authorized/)
  }
  const plan = rasterPlan(recipe, wide, { resolution: 'print' }, true)
  assert.equal(plan.reduced, 1)
  assert.equal(plan.images[0].requestedDpi, 300)
  assert.equal(plan.images[0].effectiveDpi, 4096 / 2100 * 72)
  assert.deepEqual([plan.images[0].width, plan.images[0].height], [4096, 140])
  const huge = [{ width: 2200, height: 2200 }]
  assert.throws(() => rasterPlan(recipe, huge, {}), /reduction_not_authorized/)
  assert.throws(() => rasterPlan(recipe, huge, {}, true), /resource_limit/)
})
