import assert from 'node:assert/strict'
import test from 'node:test'
import { smartPrintDefinition as recipe } from '../../app/agent/tools/smart-print.ts'
import { printPlan, requireConsent } from './smart-print.mjs'

const files = [{ serial: 7, width: 300, height: 180 }, { serial: 2, width: 180, height: 300 }]
const settings = {
  mode: 2, orientation: 'landscape', margin: 12.5, gap: 6.25, acceptWarnings: false,
  rotations: [{ serial: 2, degrees: 270 }],
}

test('print rotation is bound to the current serial set, never the list index', () => {
  const plan = printPlan(recipe, files, settings)
  assert.deepEqual(plan.images.map(image => image.rotation), [0, 270])
  assert.equal(plan.applied, '7:0,2:270')
  assert.equal(printPlan(recipe, [...files].reverse(), settings).applied, '2:270,7:0')
  for (const rotations of [
    [{ serial: 1, degrees: 90 }], [{ serial: '7', degrees: 90 }],
    [...settings.rotations, ...settings.rotations], [{ serial: 7, degrees: 45 }],
  ]) assert.throws(() => printPlan(recipe, files, { ...settings, rotations }), /invalid_rotation/)
})

test('print geometry and warning consent fail closed before export', () => {
  const plan = printPlan(recipe, files, settings)
  assert.equal(plan.veryLow, 2)
  for (const granted of [false, 'true', undefined]) {
    assert.throws(() => requireConsent(plan, granted), /warnings_not_accepted/)
  }
  requireConsent(plan, true)
  for (const change of [{ mode: '2' }, { gap: -1 }, { gap: Infinity }, { margin: 105 }, { margin: '3.5' }]) {
    assert.throws(() => printPlan(recipe, files, { ...settings, ...change }), /parameter_mismatch/)
  }
  assert.throws(() => printPlan(recipe, files, { ...settings, gap: 300 }), /grid cell/)
  const sharp = files.map(file => ({ ...file, width: file.width * 10, height: file.height * 10 }))
  const closeToEdge = printPlan(recipe, sharp, { ...settings, margin: 3.25 })
  assert.deepEqual([...closeToEdge.quality.values()], ['good', 'good'])
  assert.throws(() => requireConsent(closeToEdge, false), /warnings_not_accepted/)
  requireConsent(printPlan(recipe, sharp, settings), false)
})
