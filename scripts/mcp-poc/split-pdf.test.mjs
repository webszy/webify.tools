import assert from 'node:assert/strict'
import test from 'node:test'
import { splitPdfDefinition as recipe } from '../../app/agent/tools/split-pdf.ts'
import { numberedPdf, splitPlan, verifyParts } from './split-pdf.mjs'

test('split authorization preserves group order and cannot silently add intermediate pages', () => {
  const plan = groups => splitPlan(recipe, 7, { mode: 'ranges', groups })
  assert.equal(plan([[5, 6], [1], [2, 3]]).effective, '5-6,1,2-3')
  for (const groups of [[], [[]], [[1, 3]], [[4, 3]], [[1, 2], [2]], [[0]], [[8]], [[2.5]], [['3']]]) {
    assert.throws(() => plan(groups))
  }
  assert.throws(() => splitPlan(recipe, 7, {}), /explicit_page_selection_required/)
  assert.throws(() => splitPlan(recipe, 7, { mode: 'every', groups: [[1]] }))
  assert.throws(() => splitPlan(recipe, 9999999, { mode: 'ranges', groups: [[1, 9999999]] }), /parameter_mismatch/)
  assert.equal(splitPlan(recipe, 100, { mode: 'every' }).groups.length, 100)
  assert.throws(() => splitPlan(recipe, 101, { mode: 'every' }), /resource_limit/)
  assert.throws(() => splitPlan(recipe, 101, { mode: 'ranges', groups: Array.from({ length: 101 }, (_, i) => [i + 1]) }), /resource_limit/)
})

test('split validation rejects missing, reordered, repeated or substituted source pages', async () => {
  const groups = [[4, 5], [1]]
  const requested = ['part-1', 'part-2']
  const verify = parts => verifyParts(new Map(parts), requested, groups, [1, 2, 3, 4, 5])
  const first = ['part-1', await numberedPdf([4, 5])]
  const second = ['part-2', await numberedPdf([1])]
  assert.deepEqual(await verify([first, second]), groups)
  await assert.rejects(verify([first]), assert.AssertionError)
  await assert.rejects(verify([second, first]), assert.AssertionError)
  for (const pages of [[5, 4], [4, 4], [2, 3], [4], [3, 4, 5]]) {
    await assert.rejects(verify([['part-1', await numberedPdf(pages)], second]), assert.AssertionError)
  }
})
