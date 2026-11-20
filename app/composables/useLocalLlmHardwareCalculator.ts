import { localLlmModels } from '~/data/local-llm-models'
import {
  DEFAULT_OVERHEAD_PERCENT, estimateModelMemory, estimatePresetMemory, findCompatibleModels, getAvailableMemory,
  inRange, limits, rankCompatibleModels, weightQuantizations,
  type AttentionType, type CachePrecision, type FitStatus, type Hardware, type HardwareType, type InferenceSettings,
  type ModelPreset, type SortOrder, type WeightQuantization,
} from '~/processing/local-llm-hardware/engine'

type NumericInput = number | string
type FitFilter = FitStatus | 'compatible' | 'all'
export type CalculatorMode = 'model' | 'hardware'

export function readLlmNumber(input: NumericInput): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null
  const value = input.trim()
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value)) return null
  const number = Number(value.replace(',', '.'))
  return Number.isFinite(number) ? number : null
}

export function useLocalLlmHardwareCalculator() {
  const ready = ref(false)
  onMounted(() => { ready.value = true })

  const mode = ref<CalculatorMode>('hardware')
  const hardwareType = ref<HardwareType>('gpu')
  const hardwareInputs = reactive<Record<'vram' | 'systemRam' | 'unifiedTotal' | 'unifiedReserved' | 'ram', NumericInput>>({
    vram: 8, systemRam: 16, unifiedTotal: 16, unifiedReserved: 4, ram: 16,
  })
  const hardware = computed<Hardware>(() => {
    switch (hardwareType.value) {
      case 'gpu':
        return { type: 'gpu', vramGiB: readLlmNumber(hardwareInputs.vram), systemRamGiB: readLlmNumber(hardwareInputs.systemRam) }
      case 'unified':
        return { type: 'unified', totalGiB: readLlmNumber(hardwareInputs.unifiedTotal), reservedGiB: readLlmNumber(hardwareInputs.unifiedReserved) }
      case 'cpu':
        return { type: 'cpu', ramGiB: readLlmNumber(hardwareInputs.ram) }
    }
  })

  const contextPreset = ref('8192')
  const customContext = ref<NumericInput>(8192)
  const cacheSetting = ref<'f16' | 'advanced'>('f16')
  const keyDraft = ref<CachePrecision>('F16')
  const valueDraft = ref<CachePrecision>('F16')
  const keyPrecision = computed({
    get: () => cacheSetting.value === 'f16' ? 'F16' : keyDraft.value,
    set(value: CachePrecision) {
      if (cacheSetting.value === 'f16') valueDraft.value = 'F16'
      keyDraft.value = value
      cacheSetting.value = 'advanced'
    },
  })
  const valuePrecision = computed({
    get: () => cacheSetting.value === 'f16' ? 'F16' : valueDraft.value,
    set(value: CachePrecision) {
      if (cacheSetting.value === 'f16') keyDraft.value = 'F16'
      valueDraft.value = value
      cacheSetting.value = 'advanced'
    },
  })
  const overheadPercent = ref(DEFAULT_OVERHEAD_PERCENT)
  const settings = computed<InferenceSettings>(() => ({
    contextLength: readLlmNumber(contextPreset.value === 'custom' ? customContext.value : contextPreset.value),
    keyPrecision: keyPrecision.value,
    valuePrecision: valuePrecision.value,
    overheadRatio: inRange(overheadPercent.value, limits.overhead) ? overheadPercent.value / 100 : null,
  }))
  const available = computed(() => ready.value ? getAvailableMemory(hardware.value) : null)
  const validSettings = computed(() => available.value !== null
    && inRange(settings.value.contextLength, limits.context) && Number.isSafeInteger(settings.value.contextLength)
    && settings.value.overheadRatio !== null)

  const selectedModel = ref('llama-3.1-8b')
  const selectedQuantization = ref<WeightQuantization>('Q4_K_M')
  const preset = computed(() => localLlmModels.find(model => model.id === selectedModel.value))
  const customBillions = ref<NumericInput>('')
  const customAttention = ref<AttentionType>('unsupported')
  const customArchitecture = reactive<Record<'layers' | 'kvHeads' | 'keyHeadDimension' | 'valueHeadDimension', NumericInput>>({
    layers: '', kvHeads: '', keyHeadDimension: '', valueHeadDimension: '',
  })
  const overrides = reactive(new Map<string, string>())
  const overrideKey = (quantization: WeightQuantization) => `${selectedModel.value}-${quantization}`
  const ggufOverride = computed({
    get: () => overrides.get(overrideKey(selectedQuantization.value)) ?? '',
    set: (value: string) => { overrides.set(overrideKey(selectedQuantization.value), value) },
  })

  function calculate(quantization: WeightQuantization) {
    const size = overrides.get(overrideKey(quantization))
    const overrideGiB = size === undefined || size === '' ? undefined : readLlmNumber(size)
    if (preset.value) return estimatePresetMemory(preset.value, quantization, settings.value, hardware.value, overrideGiB)
    const billions = readLlmNumber(customBillions.value)
    return estimateModelMemory({
      parameterCount: billions === null ? null : Math.round(billions * 1e9),
      quantization,
      overrideGiB,
      architecture: {
        attention: customAttention.value,
        layers: readLlmNumber(customArchitecture.layers),
        kvHeads: readLlmNumber(customArchitecture.kvHeads),
        keyHeadDimension: readLlmNumber(customArchitecture.keyHeadDimension),
        valueHeadDimension: readLlmNumber(customArchitecture.valueHeadDimension),
      },
    }, settings.value, hardware.value)
  }

  const comparison = computed(() => ready.value && mode.value === 'model'
    ? (preset.value?.supportedQuantizations ?? weightQuantizations).map(quantization => ({
        id: quantization, quantization, estimate: calculate(quantization),
      }))
    : [])
  const estimate = computed(() => comparison.value.find(row => row.quantization === selectedQuantization.value)?.estimate)

  const search = ref('')
  const quantizationFilter = ref<WeightQuantization | 'all'>('all')
  const fitFilter = ref<FitFilter>('compatible')
  const sort = ref<SortOrder>('largest')
  const candidates = computed(() => validSettings.value ? findCompatibleModels(localLlmModels, settings.value, hardware.value) : [])
  const results = computed(() => {
    const query = search.value.trim().toLowerCase()
    const filtered = candidates.value.filter(({ model, quantization, estimate }) => {
      if (quantizationFilter.value !== 'all' && quantizationFilter.value !== quantization) return false
      if (!`${model.name} ${model.family}`.toLowerCase().includes(query)) return false
      if (fitFilter.value === 'all') return true
      if (fitFilter.value === 'compatible') return estimate.status === 'fits' || estimate.status === 'tight'
      return estimate.status === fitFilter.value
    })
    return rankCompatibleModels(filtered, sort.value)
  })
  const summaries = computed(() => {
    const likely = results.value.filter(row => row.estimate.status === 'fits')
    return {
      largest: rankCompatibleModels(likely, 'largest')[0],
      precision: rankCompatibleModels(likely, 'precision')[0],
      memory: rankCompatibleModels(likely, 'memory')[0],
    }
  })

  function openCalculation(model: ModelPreset, quantization: WeightQuantization) {
    selectedModel.value = model.id
    selectedQuantization.value = quantization
    overrides.delete(overrideKey(quantization))
    mode.value = 'model'
  }

  return {
    ready, mode, hardwareType, hardwareInputs, available, validSettings,
    contextPreset, customContext, cacheSetting, keyPrecision, valuePrecision, overheadPercent,
    selectedModel, selectedQuantization, preset, customBillions, customAttention, customArchitecture, ggufOverride,
    comparison, estimate, search, quantizationFilter, fitFilter, sort, results, summaries, openCalculation,
  }
}
