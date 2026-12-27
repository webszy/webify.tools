import assert from 'node:assert/strict'
import test from 'node:test'
import { localLlmHardwareCalculatorDefinition as recipe } from '../../app/agent/tools/local-llm-hardware-calculator.ts'
import { calculatorRequest, verifyCalculator } from './llm-verify.mjs'

const model = { mode: 'model', fields: [...recipe.parameters.fields.allowed] }
const hardware = { mode: 'hardware', fields: ['model', 'quantization', 'status'], limit: 2 }
const custom = {
  ...model, selectedModel: 'custom', selectedQuantization: 'F16', customBillions: 1.073741824,
  customAttention: 'full', layers: 32, kvHeads: 8, keyHeadDimension: 128, valueHeadDimension: 128,
}
const single = row => ({ count: 1, rows: [row] })

test('local calculator accepts only active, finite inputs with exact parameters and explicit fields', () => {
  const config = calculatorRequest(recipe, { ...custom, customBillions: 1e-9, vram: 0, systemRam: 16384 })
  assert.ok(config.customBillions === 1e-9 && config.vram === 0 && !Object.hasOwn(config, 'ram'))
  for (const invalid of [
    { ...model, limit: 1 }, { ...model, vram: Infinity }, { ...model, systemRam: -1 }, { ...model, vram: 16385 },
    { ...model, hardwareType: 'unified', unifiedTotal: 8, unifiedReserved: 8.1 }, { ...model, hardwareType: 'cpu', vram: 4 },
    { ...model, overheadPercent: 15.5 }, { ...model, customContext: 1234 }, { ...model, selectedQuantization: 'auto' },
    { ...custom, customBillions: 1.0000000001 }, { ...custom, customBillions: 4001, ggufOverride: 1 },
    { ...custom, customBillions: null }, { ...custom, ggufOverride: 0 }, { ...custom, layers: 1.5 },
    { ...custom, keyHeadDimension: null }, { ...model, fields: [] }, { ...model, fields: ['status', 'status'] },
    { ...hardware, fields: ['sourceUrl'] }, { ...hardware, limit: 0 }, { ...hardware, limit: recipe.output.list.maxItems + 1 },
    { ...hardware, search: 'x'.repeat(121) }, { ...hardware, keyPrecision: 'F16' }, { ...hardware, probeHardware: true },
  ]) assert.throws(() => calculatorRequest(recipe, invalid), /invalid_fields|parameter_mismatch/)
  const wrongUnits = structuredClone(recipe)
  wrongUnits.output.units.totalGiB = 'GB'
  assert.throws(() => calculatorRequest(wrongUnits, model), /unit_mismatch/)
})

test('model readback retains exact raw values and signed headroom across the inclusive fit boundary', () => {
  const settings = { ...custom, hardwareType: 'unified', unifiedTotal: 8.5, unifiedReserved: 4.75, overheadPercent: 25 }
  const row = {
    model: 'custom', parameterCount: 1_073_741_824, quantization: 'F16', weightGiB: 2, weightSource: 'bpw',
    kvCacheGiB: 1, overheadGiB: 0.75, totalGiB: 3.75, availableGiB: 3.75, remainingGiB: 0, status: 'fits', issues: [],
  }
  assert.deepEqual(verifyCalculator(recipe, settings, single(row)), single(row))
  const reduced = { ...settings, unifiedReserved: 4.7509765625 }
  const tight = { ...row, availableGiB: 3.7490234375, remainingGiB: -0.0009765625, status: 'tight' }
  verifyCalculator(recipe, reduced, single(tight))
  for (const changed of [{ remainingGiB: 0 }, { status: 'fits' }, { parameterCount: 1.073741824 }, { totalGiB: '3.75' }]) {
    assert.throws(() => verifyCalculator(recipe, reduced, single({ ...tight, ...changed })), /result_mismatch/)
  }
})

test('missing architecture and context limits never become zero-filled estimates', () => {
  const settings = { ...model, selectedModel: 'custom', ggufOverride: 4.25 }
  const partial = {
    model: 'custom', quantization: 'Q4_K_M', weightGiB: 4.25, weightSource: 'override',
    availableGiB: 8, status: 'insufficient', issues: ['architecture'],
  }
  verifyCalculator(recipe, settings, single(partial))
  assert.throws(() => verifyCalculator(recipe, settings, single({ ...partial, totalGiB: 0 })), /result_mismatch/)
  verifyCalculator(recipe, { ...model, fields: ['issues', 'totalGiB', 'status'], contextPreset: 'custom', customContext: 1048576 },
    single({ issues: ['contextLimit'], status: 'insufficient' }))
})

test('hardware readback verifies total matches, filtered prefix, ranking, requested fields and empty results', () => {
  const settings = { ...hardware, search: ' QWen ', quantizationFilter: 'Q4_K_M', fitFilter: 'fits', sort: 'memory' }
  const rows = ['qwen2.5-1.5b', 'qwen2.5-3b'].map(model => ({ model, quantization: 'Q4_K_M', status: 'fits' }))
  verifyCalculator(recipe, settings, { count: 3, rows })
  for (const invalid of [
    { count: 2, rows }, { count: 3, rows: [...rows].reverse() }, { count: 3, rows: [...rows, rows[0]] },
    { count: 3, rows: [{ ...rows[0], issues: [] }, rows[1]] },
  ]) assert.throws(() => verifyCalculator(recipe, settings, invalid), /mismatch/)
  verifyCalculator(recipe, { ...hardware, vram: 0 }, { count: 0, rows: [] })
  verifyCalculator(recipe, {
    ...hardware, search: 'Llama', cacheSetting: 'advanced', keyPrecision: 'Q8_0', valuePrecision: 'Q4_0',
    fields: ['model', 'kvCacheGiB'], quantizationFilter: 'Q4_K_M',
  }, single({ model: 'llama-3.1-8b', kvCacheGiB: 0.40625 }))
})
