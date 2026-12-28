import { localLlmModels } from '../../data/local-llm-models'
import { BYTES_PER_GIB, cachePrecisions, CONTEXT_PRESETS, DEFAULT_OVERHEAD_PERCENT, limits, weightQuantizations } from '../../processing/local-llm-hardware/engine'
import { openAgentPage } from '../steps'

const maxItems = localLlmModels.reduce((sum, model) => sum + model.supportedQuantizations.length, 0)
const presetIds = localLlmModels.map(model => model.id)
const fields = ['model', 'quantization', 'parameterCount', 'weightGiB', 'weightSource', 'kvCacheGiB',
  'overheadGiB', 'totalGiB', 'availableGiB', 'remainingGiB', 'status', 'issues'] as const
const memory = { type: 'decimal', unit: 'GiB', step: 'any', precision: 'finite', ...limits.memory } as const
const dimension = { type: 'integer', default: null, step: 1, unit: 'elements', when: 'fullCustom' } as const
const precision = { type: 'enum', options: cachePrecisions, default: 'F16', when: 'modelOrAdvanced' } as const

// Ordered by the dependencies between visible controls. Optional hidden values
// are never entered, even if a previous configuration left a draft behind.
const controls = {
  mode: { type: 'enum', options: ['hardware', 'model'], default: 'hardware' },
  selectedModel: { type: 'enum', options: [...presetIds, 'custom'], default: 'llama-3.1-8b', when: 'model' },
  selectedQuantization: { type: 'enum', options: weightQuantizations, default: 'Q4_K_M', when: 'model' },
  ggufOverride: {
    ...memory, ...limits.override, default: null, optional: true, maxLength: 32, when: 'model',
    scope: 'modelAndQuantization',
  },
  customBillions: {
    type: 'decimal', min: limits.parameters.min / 1e9, max: limits.parameters.max / 1e9,
    step: 'any', precision: 9, unit: 'billionParameters', default: null, when: 'custom',
    exactIntegerParameters: true, optionalWith: 'ggufOverride',
  },
  customAttention: { type: 'enum', options: ['unsupported', 'full'], default: 'unsupported', when: 'custom' },
  layers: { ...dimension, ...limits.layers, unit: 'layers' },
  kvHeads: { ...dimension, ...limits.kvHeads, unit: 'heads' },
  keyHeadDimension: { ...dimension, ...limits.headDimension },
  valueHeadDimension: { ...dimension, ...limits.headDimension },
  hardwareType: { type: 'enum', options: ['gpu', 'unified', 'cpu'], default: 'gpu' },
  vram: { ...memory, default: 8, when: 'gpu' },
  systemRam: { ...memory, default: 16, when: 'gpu', addsToVram: false },
  unifiedTotal: { ...memory, default: 16, when: 'unified' },
  unifiedReserved: { ...memory, default: 4, when: 'unified', maximumField: 'unifiedTotal' },
  ram: { ...memory, default: 16, when: 'cpu' },
  contextPreset: { type: 'enum', options: [...CONTEXT_PRESETS.map(String), 'custom'], default: '8192', unit: 'tokens' },
  customContext: { type: 'integer', ...limits.context, unit: 'tokens', step: 1, default: 8192, when: 'customContext' },
  cacheSetting: { type: 'enum', options: ['f16', 'advanced'], default: 'f16', when: 'hardware' },
  keyPrecision: precision,
  valuePrecision: precision,
  overheadPercent: { type: 'integer', ...limits.overhead, step: 1, default: DEFAULT_OVERHEAD_PERCENT, unit: 'percent' },
  search: { type: 'text', maxLength: 120, unit: 'utf16', default: '', localOnly: true, when: 'hardware', singleLine: true },
  quantizationFilter: { type: 'enum', options: ['all', ...weightQuantizations], default: 'all', when: 'hardware' },
  fitFilter: { type: 'enum', options: ['compatible', 'all', 'fits', 'tight', 'too-large', 'insufficient'], default: 'compatible', when: 'hardware' },
  sort: { type: 'enum', options: ['largest', 'memory', 'precision'], default: 'largest', when: 'hardware' },
} as const

export const localLlmHardwareCalculatorDefinition = {
  requiredCapabilities: ['isolatedLocalBrowser', 'restrictedNetwork', 'domAttributes', 'formControls', 'boundedWait', 'numericFields', 'localMemoryEstimate'],
  inputs: {
    configuration: {
      type: 'authorizedLocalParameters', localOnly: true, probeHardware: false, loadModels: false, followLinks: false,
      clipboard: false, treatTextAsUntrusted: true, optionAttribute: 'data-agent-option', valueAttribute: 'data-agent-value',
      conditions: {
        model: { mode: 'model' }, hardware: { mode: 'hardware' }, custom: { mode: 'model', selectedModel: 'custom' },
        fullCustom: { mode: 'model', selectedModel: 'custom', customAttention: 'full' },
        gpu: { hardwareType: 'gpu' }, unified: { hardwareType: 'unified' }, cpu: { hardwareType: 'cpu' },
        customContext: { contextPreset: 'custom' }, modelOrAdvanced: [{ mode: 'model' }, { mode: 'hardware', cacheSetting: 'advanced' }],
      },
    },
  },
  parameters: {
    ...controls,
    fields: { type: 'requestedFieldList', allowed: fields, minItems: 1, unique: true, explicitConsent: true },
    limit: { type: 'integer', min: 1, max: maxItems, step: 1, when: 'hardware', required: true },
  },
  steps: [
    { action: 'check_permissions', input: 'configuration', output: 'requestedFieldsOnly', budgets: ['time', 'textBytes', 'items'] },
    openAgentPage[0],
    { ...openAgentPage[1], state: 'completed', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'defaultConfiguration'] },
    ...Object.entries(controls).map(([parameter, rule]) => ({
      action: 'set_parameter', parameter, target: parameter, trigger: 'synchronous',
      commit: parameter === 'mode' ? 'tab' : rule.type === 'enum' ? 'option' : 'input',
      ...('when' in rule && { when: rule.when }), ifOmitted: 'verifyDefault',
    } as const)),
    {
      action: 'wait_for', state: 'completed', timeoutMs: 5000, revisions: 'configurationSnapshot',
      require: ['confirmedParameters', 'latestAuthorizedRevision', 'latestExecutionId', 'matchingExecutionRevision', 'noError'],
    },
    {
      action: 'verify', targets: ['result'], matchRoot: ['inputRevision', 'executionId', 'outcome', 'calculationMode', 'resultCount'],
      require: ['activeControlsOnly', 'matchingMode', 'matchingSnapshot'],
    },
    {
      action: 'read_result', target: 'result', attribute: 'data-agent-member', fields, selection: 'fields',
      model: 'result', hardware: 'orderedPrefix', limit: 'limit', snapshots: false, recheckCurrentResult: true,
      require: ['matchingEstimate', 'matchingFilters', 'matchingSort', 'matchingUnits'],
    },
  ],
  output: {
    type: 'local-data', outcomes: ['estimate', 'models', 'empty'], requestedFieldsOnly: true, estimateOnly: true,
    units: {
      parameterCount: 'parameters', weightGiB: 'GiB', kvCacheGiB: 'GiB', overheadGiB: 'GiB',
      totalGiB: 'GiB', availableGiB: 'GiB', remainingGiB: 'GiB',
    },
    bytesPerGiB: BYTES_PER_GIB, missing: 'absent', incompleteStatus: 'insufficient',
    list: { itemType: 'modelQuantization', ordered: true, minItems: 0, maxItems, limit: 'limit', pad: false },
  },
} as const
