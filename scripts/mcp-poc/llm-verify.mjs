import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { localLlmModels } from '../../app/data/local-llm-models.ts'
import {
  BYTES_PER_GIB, estimateModelMemory, estimatePresetMemory, findCompatibleModels, getAvailableMemory,
  inRange, limits, rankCompatibleModels,
} from '../../app/processing/local-llm-hardware/engine.ts'

function hardware(config) {
  switch (config.hardwareType) {
    case 'gpu': return { type: 'gpu', vramGiB: config.vram, systemRamGiB: config.systemRam }
    case 'unified': return { type: 'unified', totalGiB: config.unifiedTotal, reservedGiB: config.unifiedReserved }
    case 'cpu': return { type: 'cpu', ramGiB: config.ram }
  }
}

// Only apply defaults to active inputs. Reject dormant settings, e.g. changing
// GPU VRAM while using unified memory, rather than silently dropping them.
export function calculatorRequest({ inputs, parameters, steps, output }, request) {
  const { conditions } = inputs.configuration
  assert.ok(output.bytesPerGiB === BYTES_PER_GIB && output.units.parameterCount === 'parameters'
    && parameters.customBillions.unit === 'billionParameters' && parameters.customBillions.exactIntegerParameters
    && parameters.overheadPercent.unit === 'percent' && parameters.customContext.unit === 'tokens', 'unit_mismatch')
  for (const key of ['vram', 'systemRam', 'unifiedTotal', 'unifiedReserved', 'ram', 'ggufOverride']) {
    assert.ok(parameters[key].unit === 'GiB', 'unit_mismatch')
  }
  const { fields } = request
  const { minItems, allowed } = parameters.fields
  assert.ok(Array.isArray(fields) && fields.length >= minItems && fields.length <= allowed.length
    && new Set(fields).size === fields.length && fields.every(field =>
      allowed.includes(field) && steps.at(-1).fields.includes(field)), 'invalid_fields')
  for (const field of fields) if (field.endsWith('GiB')) assert.ok(output.units[field] === 'GiB', 'unit_mismatch')
  const config = { fields: [...fields] }
  const controls = steps.filter(step => step.action === 'set_parameter').map(step => step.parameter)
  for (const key of [...controls, 'limit']) {
    const rule = parameters[key]
    if (rule.when) {
      const when = conditions[rule.when]
      const options = Array.isArray(when) ? when : [when]
      if (!options.some(option => Object.entries(option).every(([k, v]) => config[k] === v))) continue
    }
    const value = Object.hasOwn(request, key) ? request[key] : rule.default
    if (rule.options) assert.ok(rule.options.includes(value), 'parameter_mismatch')
    else if (key === 'search') {
      assert.ok(typeof value === 'string' && value.length <= rule.maxLength && !/[\r\n]/.test(value), 'parameter_mismatch')
    } else if (value !== null || !['ggufOverride', 'customBillions'].includes(key)) {
      assert.ok(inRange(value, rule) && (rule.step === 'any' || (rule.step === 1 && Number.isSafeInteger(value))), 'parameter_mismatch')
    }
    config[key] = value
  }
  assert.ok(Object.keys(request).every(key => Object.hasOwn(config, key)), 'parameter_mismatch')
  assert.ok(getAvailableMemory(hardware(config)) !== null, 'parameter_mismatch')
  if (config.mode === 'hardware') assert.ok(config.limit <= output.list.maxItems, 'parameter_mismatch')
  if (config.selectedModel === 'custom') {
    const billions = config.customBillions
    const count = Math.round(billions * 1e9)
    assert.ok(billions === null ? config.ggufOverride !== null
      : inRange(count, limits.parameters) && count / 1e9 === billions, 'parameter_mismatch')
  }
  return config
}

function row(model, parameterCount, quantization, estimate) {
  const { weight, kvCacheGiB, overheadGiB, totalGiB, availableGiB, remainingGiB, status, issues } = estimate
  return {
    model, parameterCount, quantization, weightGiB: weight?.giB ?? null, weightSource: weight?.source ?? null,
    kvCacheGiB, overheadGiB, totalGiB, availableGiB, remainingGiB, status, issues,
  }
}

function expectedRows(config, settings, machine) {
  if (config.mode === 'hardware') {
    const query = config.search.trim().toLowerCase()
    const matches = findCompatibleModels(localLlmModels, settings, machine).filter(({ model, quantization, estimate }) => {
      if (config.quantizationFilter !== 'all' && quantization !== config.quantizationFilter) return false
      if (!(model.name + ' ' + model.family).toLowerCase().includes(query)) return false
      if (config.fitFilter === 'compatible') return ['fits', 'tight'].includes(estimate.status)
      return config.fitFilter === 'all' || config.fitFilter === estimate.status
    })
    return rankCompatibleModels(matches, config.sort).map(({ model, quantization, estimate }) =>
      row(model.id, model.parameterCount, quantization, estimate))
  }
  const { selectedModel, selectedQuantization, customBillions } = config
  const overrideGiB = config.ggufOverride ?? undefined
  const preset = localLlmModels.find(model => model.id === selectedModel)
  if (preset) {
    const estimate = estimatePresetMemory(preset, selectedQuantization, settings, machine, overrideGiB)
    return [row(preset.id, preset.parameterCount, selectedQuantization, estimate)]
  }
  assert.ok(selectedModel === 'custom')
  const parameterCount = customBillions === null ? null : Math.round(customBillions * 1e9)
  const { customAttention: attention, layers, kvHeads, keyHeadDimension, valueHeadDimension } = config
  const estimate = estimateModelMemory({
    parameterCount, quantization: selectedQuantization, overrideGiB,
    architecture: { attention, layers, kvHeads, keyHeadDimension, valueHeadDimension },
  }, settings, machine)
  return [row('custom', parameterCount, selectedQuantization, estimate)]
}

// Independent reference vector for the pinned 4,920,739,232-byte Llama GGUF
// and 8K F16 KV case. Keep all GiB values before the UI's two-digit rounding.
const reference = {
  model: 'llama-3.1-8b', parameterCount: 8_030_261_248, quantization: 'Q4_K_M',
  weightGiB: 4.5827955305576324, weightSource: 'gguf', kvCacheGiB: 1, overheadGiB: 0.8374193295836448,
  totalGiB: 6.420214860141277, availableGiB: 8, remainingGiB: 1.579785139858723, status: 'fits', issues: [],
}

export function verifyCalculator(recipe, request, actual) {
  const config = calculatorRequest(recipe, request)
  const settings = {
    contextLength: config.customContext ?? Number(config.contextPreset),
    keyPrecision: config.keyPrecision ?? 'F16', valuePrecision: config.valuePrecision ?? 'F16',
    overheadRatio: config.overheadPercent / 100,
  }
  const machine = hardware(config)
  const all = expectedRows(config, settings, machine)
  assert.ok(recipe.output.estimateOnly && actual.count === all.length, 'result_count_mismatch')
  const rows = all.slice(0, config.limit ?? 1).map(expected => {
    if (expected.model === reference.model && expected.quantization === reference.quantization
      && !config.ggufOverride && settings.contextLength === 8192 && settings.keyPrecision === 'F16'
      && settings.valuePrecision === 'F16' && settings.overheadRatio === 0.15 && getAvailableMemory(machine) === 8) {
      assert.deepEqual(expected, reference)
    }
    return Object.fromEntries(config.fields.filter(field => expected[field] !== null).map(field => [field, expected[field]]))
  })
  assert.ok(isDeepStrictEqual(actual.rows, rows), 'calculator_result_mismatch')
  return { count: actual.count, rows: actual.rows }
}
