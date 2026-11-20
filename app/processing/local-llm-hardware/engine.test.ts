import assert from 'node:assert/strict'
import test from 'node:test'
import { localLlmModels } from '../../data/local-llm-models'
import { localLlmHardwareCopy } from '../../i18n/local-llm-hardware'
import {
  BYTES_PER_GIB, calculateKvCacheMemory, calculateTotalMemory, calculateWeightMemory, estimateModelMemory,
  estimatePresetMemory, evaluateHardwareFit, findCompatibleModels, getAvailableMemory, limits,
  rankCompatibleModels, weightQuantizations, type Hardware, type InferenceSettings,
} from './engine'

const standard: InferenceSettings = { contextLength: 8192, keyPrecision: 'F16', valuePrecision: 'F16', overheadRatio: 0.15 }
const gpu = (vramGiB: number, systemRamGiB = 16): Hardware => ({ type: 'gpu', vramGiB, systemRamGiB })
const llama = localLlmModels.find(model => model.id === 'llama-3.1-8b')!
const qwen = localLlmModels.find(model => model.id === 'qwen2.5-7b')!
const candidate = (id: string, hardware = gpu(8), settings = standard) => findCompatibleModels(localLlmModels, settings, hardware).find(row => row.id === id)!
const likelyFits = (capacity: number) => rankCompatibleModels(findCompatibleModels(localLlmModels, standard, gpu(capacity))
  .filter(row => row.estimate.status === 'fits'))

test('the verified 8 GiB, 8K Llama 3.1 8B Q4_K_M case is identical in both modes', () => {
  const forward = estimatePresetMemory(llama, 'Q4_K_M', standard, gpu(8))
  const reverse = candidate('llama-3.1-8b-Q4_K_M').estimate
  assert.deepEqual(forward, reverse)
  const weights = 4_920_739_232 / BYTES_PER_GIB
  assert.equal(forward.weight?.giB, weights)
  assert.equal(forward.weight?.source, 'gguf')
  assert.equal(forward.kvCacheGiB, 1)
  assert.equal(forward.overheadGiB, (weights + 1) * 0.15)
  assert.equal(forward.totalGiB, (weights + 1) * 1.15)
  assert.equal(forward.remainingGiB, 8 - forward.totalGiB)
  assert.equal(forward.status, 'fits')
})

test('largest likely fits and adjacent tight results across common VRAM capacities', () => {
  for (const [capacity, expectedId, expectedTight] of [
    [8, 'llama-3.1-8b-Q5_K_M', 'llama-3.1-8b-Q6_K'],
    [12, 'qwen2.5-14b-Q4_K_M', 'qwen2.5-14b-Q5_K_M'],
    [16, 'qwen2.5-14b-Q6_K', 'llama-3.1-8b-F16'],
    [24, 'qwen2.5-32b-Q4_K_M', 'qwen2.5-32b-Q5_K_M'],
    [32, 'qwen2.5-32b-Q6_K', 'qwen2.5-14b-F16'],
  ] as const) {
    assert.equal(likelyFits(capacity)[0]?.id, expectedId, `${capacity} GiB`)
    assert.equal(candidate(expectedTight, gpu(capacity)).estimate.status, 'tight', `${capacity} GiB`)
  }
  const atEight = findCompatibleModels(localLlmModels, standard, gpu(8))
  assert.equal(atEight.filter(row => row.estimate.status === 'fits').length, 15)
  assert.equal(atEight.filter(row => row.estimate.status === 'tight').length, 2)
  assert.equal(candidate('llama-3.1-8b-Q8_0').estimate.status, 'too-large')
  assert.equal(candidate('llama-3.1-70b-Q4_K_M', gpu(48)).estimate.status, 'tight')
  assert.equal(candidate('llama-3.1-70b-Q4_K_M', gpu(49)).estimate.status, 'fits')
})

test('fit thresholds are inclusive and use unrounded memory with overhead applied once', () => {
  const memory = calculateTotalMemory(4, 2, 0.15)!
  assert.equal(memory.baseGiB, 6)
  assert.equal(memory.overheadGiB, 6 * 0.15)
  assert.equal(memory.totalGiB, 6 * 1.15)
  assert.equal(evaluateHardwareFit(memory, memory.totalGiB), 'fits')
  assert.equal(evaluateHardwareFit(memory, memory.totalGiB - 0.00001), 'tight')
  assert.equal(evaluateHardwareFit(memory, memory.baseGiB), 'tight')
  assert.equal(evaluateHardwareFit(memory, memory.baseGiB - 0.00001), 'too-large')
  assert.equal(evaluateHardwareFit(calculateTotalMemory(4, 2, 0), 6), 'fits')
  assert.equal(evaluateHardwareFit(null, 8), 'insufficient')
})

test('raising context from 8K to 32K quadruples KV and can change the fit status', () => {
  const short = candidate('llama-3.1-8b-Q4_K_M').estimate
  const longer = candidate('llama-3.1-8b-Q4_K_M', gpu(8), { ...standard, contextLength: 32768 }).estimate
  assert.equal(short.kvCacheGiB, 1)
  assert.equal(longer.kvCacheGiB, 4)
  assert.equal(longer.weight?.giB, short.weight?.giB)
  assert.equal(longer.totalGiB?.toFixed(2), '9.87')
  assert.equal(longer.status, 'too-large')
  assert.ok(longer.remainingGiB! < 0)
  assert.equal(estimatePresetMemory(qwen, 'Q4_K_M', { ...standard, contextLength: 32769 }, gpu(32)).issues[0], 'contextLimit')
  assert.equal(estimatePresetMemory(llama, 'Q4_K_M', { ...standard, contextLength: 65536 }, gpu(32)).kvCacheGiB, 8)
})

test('increasing weight quantization precision changes weight and compatibility while keeping KV constant', () => {
  const formats = weightQuantizations.map(format => estimatePresetMemory(llama, format, standard, gpu(8)))
  assert.deepEqual(formats.map(estimate => estimate.weight?.giB.toFixed(2)), ['4.58', '5.34', '6.14', '7.95', '14.96'])
  assert.deepEqual(formats.map(estimate => estimate.kvCacheGiB), [1, 1, 1, 1, 1])
  assert.deepEqual(formats.map(estimate => estimate.status), ['fits', 'fits', 'tight', 'too-large', 'too-large'])
  assert.equal(formats[4]?.weight?.source, 'bpw')
  assert.equal(formats[4]?.weight?.bpw, 16)
  const override = estimatePresetMemory(llama, 'Q4_K_M', standard, gpu(8), 7)
  assert.deepEqual(override.weight, { giB: 7, source: 'override' })
  assert.equal(override.status, 'tight')
  assert.equal(estimatePresetMemory(llama, 'Q4_K_M', standard, gpu(8), -1).status, 'insufficient')
})

test('cache uses model-specific grouped KV heads, separate dimensions and quantized block metadata', () => {
  assert.equal(calculateKvCacheMemory(qwen.kv, standard).giB, 0.4375)
  assert.equal(calculateKvCacheMemory(llama.kv, standard).giB, 1)
  assert.equal(calculateKvCacheMemory(llama.kv, { ...standard, keyPrecision: 'Q8_0', valuePrecision: 'Q4_0' }).giB, 0.40625)
  assert.equal(calculateKvCacheMemory({
    attention: 'full', layers: 3, kvHeads: 5, keyHeadDimension: 96, valueHeadDimension: 64,
  }, {
    contextLength: 2048, keyPrecision: 'Q4_0', valuePrecision: 'Q8_0',
  }).giB, 3 * 2048 * 5 * (3 * 18 + 2 * 34) / BYTES_PER_GIB)
  assert.equal(calculateKvCacheMemory({ ...llama.kv, keyHeadDimension: 127 }, { ...standard, keyPrecision: 'Q8_0' }).issue, 'cacheBlock')
  assert.equal(calculateKvCacheMemory({ ...llama.kv, keyHeadDimension: 127 }, standard).issue, undefined)
})

test('unmodeled and incomplete architectures stay out of likely and tight results', () => {
  const missing = { ...llama, id: 'missing', kv: { ...llama.kv, kvHeads: null } }
  const hybrid = { ...llama, id: 'hybrid', architecture: 'hybrid' }
  const estimates = findCompatibleModels([missing, hybrid], standard, gpu(256))
  assert.equal(estimates.length, 10)
  for (const { estimate } of estimates) {
    assert.ok(estimate.weight)
    assert.equal(estimate.kvCacheGiB, null)
    assert.equal(estimate.totalGiB, null)
    assert.equal(estimate.status, 'insufficient')
    assert.deepEqual(estimate.issues, ['architecture'])
  }
  assert.equal(estimateModelMemory({
    parameterCount: llama.parameterCount, quantization: 'Q4_K_M', architecture: { ...llama.kv, attention: 'unsupported' },
  }, standard, gpu(8)).status, 'insufficient')
})

test('dedicated GPU, unified memory and CPU use their own capacities', () => {
  assert.deepEqual(candidate('llama-3.1-8b-Q4_K_M', gpu(4, 256)).estimate, candidate('llama-3.1-8b-Q4_K_M', gpu(4, 0)).estimate)
  assert.equal(candidate('llama-3.1-8b-Q4_K_M', gpu(4, 256)).estimate.status, 'too-large')
  const unified = candidate('llama-3.1-8b-Q4_K_M', { type: 'unified', totalGiB: 16, reservedGiB: 10 }).estimate
  const cpu = candidate('llama-3.1-8b-Q4_K_M', { type: 'cpu', ramGiB: 6 }).estimate
  assert.deepEqual(unified, cpu)
  assert.equal(unified.availableGiB, 6)
  assert.equal(unified.status, 'tight')
})

test('invalid inputs are rejected, zero capacity is valid, and limits are finite', () => {
  for (const value of [null, NaN, Infinity, -1, limits.memory.max + 1]) {
    assert.equal(getAvailableMemory({ type: 'cpu', ramGiB: value }), null)
  }
  assert.equal(getAvailableMemory({ type: 'unified', totalGiB: 8, reservedGiB: 9 }), null)
  assert.equal(getAvailableMemory({ type: 'unified', totalGiB: 8, reservedGiB: 8 }), 0)
  assert.equal(getAvailableMemory(gpu(limits.memory.max)), limits.memory.max)
  assert.equal(candidate('llama-3.1-8b-Q4_K_M', gpu(0)).estimate.status, 'too-large')
  assert.equal(calculateTotalMemory(1, 1, -0.01), null)
  assert.equal(calculateTotalMemory(1, 1, 1.01), null)
  assert.equal(calculateTotalMemory(Infinity, 1, 0.15), null)
  assert.equal(calculateWeightMemory({ parameterCount: 0, quantization: 'F16' }), null)
  assert.equal(calculateKvCacheMemory(llama.kv, { ...standard, contextLength: 0 }).issue, 'context')
  assert.equal(calculateKvCacheMemory(llama.kv, { ...standard, contextLength: 8192.5 }).issue, 'context')
  assert.equal(findCompatibleModels(localLlmModels, standard, gpu(0)).some(row => ['fits', 'tight'].includes(row.estimate.status)), false)
})

test('ranking is deterministic, prioritizes complete estimates and preserves the input order', () => {
  const options = likelyFits(8).reverse()
  const inputIds = options.map(row => row.id)
  assert.equal(rankCompatibleModels(options, 'largest')[0]?.id, 'llama-3.1-8b-Q5_K_M')
  assert.equal(rankCompatibleModels(options, 'memory')[0]?.id, 'qwen2.5-1.5b-Q4_K_M')
  assert.equal(rankCompatibleModels(options, 'precision')[0]?.id, 'qwen2.5-3b-F16')
  assert.deepEqual(options.map(row => row.id), inputIds)
  const all = findCompatibleModels(localLlmModels, { ...standard, contextLength: 65536 }, gpu(128))
  for (const order of ['largest', 'memory', 'precision'] as const) {
    const ranked = rankCompatibleModels(all, order)
    assert.ok(ranked.slice(0, 10).every(row => row.estimate.status !== 'insufficient'))
    assert.ok(ranked.slice(10).every(row => row.estimate.status === 'insufficient'))
  }
})

test('catalog has pinned, verifiable architecture and release sources for every preset', () => {
  assert.equal(new Set(localLlmModels.map(model => model.id)).size, 7)
  let measured = 0
  for (const model of localLlmModels) {
    assert.match(model.sourceUrl, /^https:\/\/huggingface\.co\/[\w./-]+\/tree\/[a-f0-9]{40}$/)
    assert.match(model.architectureUrl, /^https:\/\/huggingface\.co\/[\w./-]+\/blob\/[a-f0-9]{40}\/config\.json$/)
    assert.match(model.ggufUrl, /^https:\/\/huggingface\.co\/[\w./-]+\/tree\/[a-f0-9]{40}$/)
    assert.deepEqual(model.supportedQuantizations, weightQuantizations)
    for (const format of model.supportedQuantizations) {
      const weight = estimatePresetMemory(model, format, standard, gpu(8)).weight!
      assert.match(weight.sourceUrl!, /^https:\/\/(?:huggingface\.co|github\.com)\//)
      if (model.ggufBytes[format] !== undefined) {
        assert.equal(weight.source, 'gguf')
        assert.equal(weight.giB, model.ggufBytes[format] / BYTES_PER_GIB)
        measured++
      }
      else assert.equal(weight.source, 'bpw')
    }
  }
  assert.equal(measured, 33)
})

test('localized FAQ memory examples agree with their catalog results', () => {
  const examples = {
    eight: [candidate('llama-3.1-8b-Q4_K_M'), candidate('llama-3.1-8b-Q5_K_M')],
    twelve: [candidate('qwen2.5-14b-Q4_K_M', gpu(12)), candidate('qwen2.5-14b-Q5_K_M', gpu(12))],
    sixteen: [candidate('qwen2.5-14b-Q6_K', gpu(16))],
    seventy: [candidate('llama-3.1-70b-Q4_K_M', gpu(49))],
  }
  for (const [locale, copy] of Object.entries(localLlmHardwareCopy)) {
    for (const [key, rows] of Object.entries(examples)) {
      for (const { estimate } of rows) {
        const amount = estimate.totalGiB!.toFixed(2).replace('.', locale === 'es' ? ',' : '.')
        assert.ok(copy.content.faq[key as keyof typeof examples].answer.includes(`${amount} GiB`), `${locale} ${key}`)
      }
    }
  }
})
