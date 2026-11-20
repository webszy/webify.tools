export const BYTES_PER_GIB = 2 ** 30
export const DEFAULT_OVERHEAD_PERCENT = 15
export const CONTEXT_PRESETS = [2048, 4096, 8192, 16384, 32768, 65536] as const

export const limits = {
  memory: { min: 0, max: 16384 },
  override: { min: 0.000001, max: 16384 },
  parameters: { min: 1, max: 4_000_000_000_000 },
  context: { min: 1, max: 1048576 },
  layers: { min: 1, max: 1024 },
  kvHeads: { min: 1, max: 256 },
  headDimension: { min: 1, max: 2048 },
  overhead: { min: 0, max: 100 },
} as const

export const weightQuantizations = ['Q4_K_M', 'Q5_K_M', 'Q6_K', 'Q8_0', 'F16'] as const
export const cachePrecisions = ['F16', 'Q8_0', 'Q4_0'] as const
export type WeightQuantization = typeof weightQuantizations[number]
export type CachePrecision = typeof cachePrecisions[number]
export type HardwareType = 'gpu' | 'unified' | 'cpu'
export type Hardware =
  | { type: 'gpu', vramGiB: number | null, systemRamGiB: number | null }
  | { type: 'unified', totalGiB: number | null, reservedGiB: number | null }
  | { type: 'cpu', ramGiB: number | null }

export type AttentionType = 'full' | 'unsupported'
export interface ModelArchitecture {
  attention: AttentionType
  layers: number | null
  kvHeads: number | null
  keyHeadDimension: number | null
  valueHeadDimension: number | null
  maxContextLength?: number
}

export interface ModelPreset {
  id: string
  name: string
  family: string
  architecture: string
  parameterCount: number
  kv: ModelArchitecture & { maxContextLength: number }
  supportedQuantizations: readonly WeightQuantization[]
  ggufBytes: Readonly<Partial<Record<WeightQuantization, number>>>
  sourceUrl: string
  architectureUrl: string
  ggufUrl: string
}

export interface InferenceSettings {
  contextLength: number | null
  keyPrecision: CachePrecision
  valuePrecision: CachePrecision
  overheadRatio: number | null
}

export type FitStatus = 'fits' | 'tight' | 'too-large' | 'insufficient'
export type SortOrder = 'largest' | 'memory' | 'precision'
type CacheIssue = 'architecture' | 'context' | 'contextLimit' | 'cacheBlock'
type EstimateIssue = CacheIssue | 'hardware' | 'weight' | 'overhead'

export interface WeightEstimate {
  giB: number
  source: 'gguf' | 'override' | 'bpw'
  sourceUrl?: string
  bpw?: number
}

interface WeightInput {
  parameterCount: number | null
  quantization: WeightQuantization
  ggufBytes?: number
  ggufUrl?: string
  overrideGiB?: number | null
}

interface TotalMemory {
  baseGiB: number
  overheadGiB: number
  totalGiB: number
}

export interface MemoryEstimate {
  weight: WeightEstimate | null
  kvCacheGiB: number | null
  overheadGiB: number | null
  totalGiB: number | null
  availableGiB: number | null
  remainingGiB: number | null
  status: FitStatus
  issues: EstimateIssue[]
}

export interface ModelCandidate {
  id: string
  model: ModelPreset
  quantization: WeightQuantization
  estimate: MemoryEstimate
}

const llamaCppSource = 'https://github.com/ggml-org/llama.cpp/blob/e626db7caadee98c6174b1c2dc69f3f43075faa0'
export const cacheFormatSource = `${llamaCppSource}/ggml/src/ggml-common.h`
export const referenceGgufUrl = 'https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/tree/bf5b95e96dac0462e2a09145ec66cae9a3f12067'
const referenceParameterCount = 8_030_261_248
export const referenceGgufBytes = {
  Q4_K_M: 4_920_739_232,
  Q5_K_M: 5_732_992_416,
  Q6_K: 6_596_011_424,
  Q8_0: 8_540_775_840,
} as const

const cacheBlockSize = {
  F16: { elements: 1, bytes: 2 },
  Q8_0: { elements: 32, bytes: 34 },
  Q4_0: { elements: 32, bytes: 18 },
} as const

export function inRange(value: number | null, { min, max }: { min: number, max: number }): value is number {
  return value !== null && Number.isFinite(value) && value >= min && value <= max
}

function integerInRange(value: number | null, range: { min: number, max: number }): value is number {
  return inRange(value, range) && Number.isSafeInteger(value)
}

export function calculateWeightMemory(input: WeightInput): WeightEstimate | null {
  const { parameterCount, quantization, ggufBytes, ggufUrl, overrideGiB } = input
  if (!weightQuantizations.includes(quantization)) return null
  if (overrideGiB !== undefined) {
    return inRange(overrideGiB, limits.override) ? { giB: overrideGiB, source: 'override' } : null
  }
  if (ggufBytes !== undefined && Number.isSafeInteger(ggufBytes) && ggufBytes > 0) {
    return { giB: ggufBytes / BYTES_PER_GIB, source: 'gguf', sourceUrl: ggufUrl }
  }
  if (!integerInRange(parameterCount, limits.parameters)) return null

  const bpw = quantization === 'F16' ? 16 : referenceGgufBytes[quantization] * 8 / referenceParameterCount
  const sourceUrl = quantization === 'F16' ? `${llamaCppSource}/convert_hf_to_gguf.py` : referenceGgufUrl
  return { giB: parameterCount * bpw / 8 / BYTES_PER_GIB, source: 'bpw', sourceUrl, bpw }
}

export function calculateKvCacheMemory(
  architecture: ModelArchitecture,
  settings: Pick<InferenceSettings, 'contextLength' | 'keyPrecision' | 'valuePrecision'>,
): { giB: number, issue?: never } | { giB: null, issue: CacheIssue } {
  const { attention, layers, kvHeads, keyHeadDimension, valueHeadDimension, maxContextLength } = architecture
  const { contextLength, keyPrecision, valuePrecision } = settings
  if (attention !== 'full'
    || !integerInRange(layers, limits.layers) || !integerInRange(kvHeads, limits.kvHeads)
    || !integerInRange(keyHeadDimension, limits.headDimension) || !integerInRange(valueHeadDimension, limits.headDimension)
    || (maxContextLength !== undefined && !integerInRange(maxContextLength, limits.context))) {
    return { giB: null, issue: 'architecture' }
  }
  if (!integerInRange(contextLength, limits.context)) return { giB: null, issue: 'context' }
  if (maxContextLength !== undefined && contextLength > maxContextLength) return { giB: null, issue: 'contextLimit' }
  if (!cachePrecisions.includes(keyPrecision) || !cachePrecisions.includes(valuePrecision)) {
    return { giB: null, issue: 'cacheBlock' }
  }

  const key = cacheBlockSize[keyPrecision]
  const value = cacheBlockSize[valuePrecision]
  if (keyHeadDimension % key.elements !== 0 || valueHeadDimension % value.elements !== 0) {
    return { giB: null, issue: 'cacheBlock' }
  }
  const bytesPerHead = keyHeadDimension / key.elements * key.bytes + valueHeadDimension / value.elements * value.bytes
  return { giB: layers * contextLength * kvHeads * bytesPerHead / BYTES_PER_GIB }
}

export function calculateTotalMemory(weightGiB: number | null, kvCacheGiB: number | null, overheadRatio: number | null): TotalMemory | null {
  if (weightGiB === null || weightGiB < 0 || kvCacheGiB === null || kvCacheGiB < 0
    || !inRange(overheadRatio, { min: 0, max: limits.overhead.max / 100 })) return null
  const baseGiB = weightGiB + kvCacheGiB
  const totalGiB = baseGiB * (1 + overheadRatio)
  if (!Number.isFinite(totalGiB)) return null
  return { baseGiB, overheadGiB: baseGiB * overheadRatio, totalGiB }
}

export function getAvailableMemory(hardware: Hardware): number | null {
  switch (hardware.type) {
    case 'gpu':
      return inRange(hardware.vramGiB, limits.memory) && inRange(hardware.systemRamGiB, limits.memory) ? hardware.vramGiB : null
    case 'unified':
      return inRange(hardware.totalGiB, limits.memory) && inRange(hardware.reservedGiB, limits.memory)
        && hardware.totalGiB >= hardware.reservedGiB ? hardware.totalGiB - hardware.reservedGiB : null
    case 'cpu':
      return inRange(hardware.ramGiB, limits.memory) ? hardware.ramGiB : null
  }
}

export function evaluateHardwareFit(memory: TotalMemory | null, availableGiB: number | null): FitStatus {
  if (!memory || !inRange(availableGiB, limits.memory)) return 'insufficient'
  if (memory.totalGiB <= availableGiB) return 'fits'
  if (memory.baseGiB <= availableGiB) return 'tight'
  return 'too-large'
}

export function estimateModelMemory(
  input: WeightInput & { architecture: ModelArchitecture },
  settings: InferenceSettings,
  hardware: Hardware,
): MemoryEstimate {
  const weight = calculateWeightMemory(input)
  const cache = calculateKvCacheMemory(input.architecture, settings)
  const memory = calculateTotalMemory(weight?.giB ?? null, cache.giB, settings.overheadRatio)
  const availableGiB = getAvailableMemory(hardware)
  const issues: EstimateIssue[] = []
  if (availableGiB === null) issues.push('hardware')
  if (!weight) issues.push('weight')
  if (cache.issue) issues.push(cache.issue)
  if (!inRange(settings.overheadRatio, { min: 0, max: limits.overhead.max / 100 })) issues.push('overhead')
  return {
    weight,
    kvCacheGiB: cache.giB,
    overheadGiB: memory?.overheadGiB ?? null,
    totalGiB: memory?.totalGiB ?? null,
    availableGiB,
    remainingGiB: memory && availableGiB !== null ? availableGiB - memory.totalGiB : null,
    status: evaluateHardwareFit(memory, availableGiB),
    issues,
  }
}

export function estimatePresetMemory(
  model: ModelPreset,
  quantization: WeightQuantization,
  settings: InferenceSettings,
  hardware: Hardware,
  overrideGiB?: number | null,
): MemoryEstimate {
  const verifiedArchitecture = ['qwen2', 'llama'].includes(model.architecture) && integerInRange(model.kv.maxContextLength, limits.context)
  return estimateModelMemory({
    parameterCount: model.parameterCount,
    architecture: verifiedArchitecture ? model.kv : { ...model.kv, attention: 'unsupported' },
    quantization,
    ggufBytes: model.ggufBytes[quantization],
    ggufUrl: model.ggufUrl,
    overrideGiB,
  }, settings, hardware)
}

export function findCompatibleModels(catalog: readonly ModelPreset[], settings: InferenceSettings, hardware: Hardware): ModelCandidate[] {
  return catalog.flatMap(model => model.supportedQuantizations.map(quantization => ({
    id: `${model.id}-${quantization}`,
    model,
    quantization,
    estimate: estimatePresetMemory(model, quantization, settings, hardware),
  })))
}

const fitOrder: Record<FitStatus, number> = { fits: 0, tight: 1, 'too-large': 2, insufficient: 3 }

export function rankCompatibleModels(candidates: readonly ModelCandidate[], order: SortOrder = 'largest'): ModelCandidate[] {
  return [...candidates].sort((left, right) => {
    const largest = right.model.parameterCount - left.model.parameterCount
    const precision = weightQuantizations.indexOf(right.quantization) - weightQuantizations.indexOf(left.quantization)
    const leftTotal = left.estimate.totalGiB
    const rightTotal = right.estimate.totalGiB
    const memory = leftTotal !== null && rightTotal !== null ? leftTotal - rightTotal : 0
    const status = fitOrder[left.estimate.status] - fitOrder[right.estimate.status]
    const incomplete = Number(left.estimate.status === 'insufficient') - Number(right.estimate.status === 'insufficient')
    const tie = left.id.localeCompare(right.id, 'en')
    if (incomplete) return incomplete
    if (order === 'memory') return memory || largest || precision || status || tie
    if (order === 'precision') return precision || largest || status || memory || tie
    return largest || status || precision || memory || tie
  })
}
