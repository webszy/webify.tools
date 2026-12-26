import { isSupportedLocale, supportedLocales, type Locale } from '../config/locales'
import { tools } from '../data/tools'
import { buildLocalePath } from '../utils/locale'
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from './contract'
import { resolveAgentMode } from './mode'
import { compressImageMetadata as metadata, type CompressImageOutcome } from './tools/compress-image'

const schemaVersion = '1'
const recipeVersion = '1.0.0'
const { input, output, parameters } = metadata
const stopOn = [
  'permission_denied', 'missing_host_capability', 'resource_limit', 'invalid_recipe',
  'unsupported_schema_version', 'unsupported_recipe_version', 'unsupported_tool', 'unsupported_locale',
  'contract_version_mismatch', 'agent_mode_mismatch', 'unexpected_navigation', 'unexpected_network_request',
  'ambiguous_target', 'invalid_input', 'parameter_mismatch', 'quality_not_applicable', 'input_revision_changed', 'execution_mismatch',
  'stale_result', 'cancelled', 'timeout', 'processing_failed', 'download_failed', 'output_collision', 'output_verification_failed',
] as const

// One closed, reviewed sequence per version. Local values never enter this definition.
function compressImageRecipe(locale: Locale, path: string) {
  return {
    schemaVersion,
    recipeVersion,
    toolId: metadata.toolId,
    contractVersion: metadata.contractVersion,
    executionMode: metadata.executionMode,
    page: { path, locale, locales: supportedLocales.map(item => item.code), mode: 'agent' },
    requiredCapabilities: metadata.requiredHostCapabilities,
    inputs: { file: { type: 'authorizedLocalFile', ...input } },
    parameters,
    steps: [
      { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'time', 'outputBytes'] },
      { action: 'navigate', redirects: false, timeoutMs: 45000 },
      { action: 'wait_for', state: 'idle' satisfies AgentToolState, require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
      { action: 'select_files', target: 'source-file', input: 'file' },
      { action: 'wait_for', state: 'ready' satisfies AgentToolState, require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'], timeoutMs: 40000 },
      { action: 'set_parameter', whenMime: parameters.quality.whenMime, target: 'quality', ifOmitted: 'verifyDefault', commit: 'blur', readBack: ['quality', 'quality-slider', 'effectiveQuality'] },
      { action: 'verify', whenMime: [parameters.lossless.whenMime], effectiveMode: 'lossless', absent: ['quality', 'quality-slider', 'effectiveQuality', 'appliedQuality'] },
      { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters'] },
      { action: 'wait_for', state: 'completed' satisfies AgentToolState, require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'], timeoutMs: 90000 },
      { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedMode', 'appliedQuality', 'outcome'] },
      { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 },
      { action: 'verify_file', require: ['downloadCompleted', 'sameFormat', 'decodedDimensions', 'pngPixelsIfApplicable', 'smallerOrByteIdenticalFallback', 'exclusiveSave', 'diskReadBack', 'sourceIntact'] },
    ],
    output: { ...output, overwrite: false },
    stopOn,
    onStop: { cancelIfProcessing: true, releaseTemporaryFiles: true, closeIsolatedContext: true, retry: false, deliver: false },
  } as const
}

export type ExecutionRecipe = ReturnType<typeof compressImageRecipe>
export type RecipeStep = ExecutionRecipe['steps'][number]
export type RecipeAction = RecipeStep['action']
export type StopCode = typeof stopOn[number]
type LookupError = Extract<StopCode, 'unsupported_tool' | 'unsupported_locale' | 'invalid_recipe'
  | 'unsupported_schema_version' | 'unsupported_recipe_version' | 'contract_version_mismatch'>
type Lookup = { ok: true, recipe: ExecutionRecipe } | { ok: false, error: LookupError }

export type ExecutionResult = Pick<ExecutionRecipe, 'toolId' | 'recipeVersion'> & (
  | { status: 'delivered', outcome: CompressImageOutcome, outputCount: 1, inputSize: number, outputSize: number,
    format: typeof input.mimeTypes[number], dimensions: { width: number, height: number },
    verified: true, errorCode: null, pageError: null }
  | { status: 'stopped', outcome: null, outputCount: 0, inputSize: number | null, outputSize: null,
    format: null, dimensions: null, verified: false, errorCode: StopCode, pageError: AgentErrorCode | null }
)

// The caller binds a value locally. Never round, clamp, or treat null as "omitted".
export function resolveQuality(mime: string, quality?: unknown) {
  const rule = parameters.quality
  if (mime === parameters.lossless.whenMime) {
    return quality === undefined
      ? { ok: true, value: undefined } as const
      : { ok: false, error: 'quality_not_applicable' } as const
  }
  if (!rule.whenMime.some(type => type === mime)) return { ok: false, error: 'invalid_input' } as const
  const value = quality === undefined ? rule.default : quality
  if (typeof value !== 'number' || !Number.isInteger(value) || value < rule.min || value > rule.max || (value - rule.min) % rule.step !== 0) {
    return { ok: false, error: 'parameter_mismatch' } as const
  }
  return { ok: true, value } as const
}

function approved(toolId: unknown, locale: unknown): Lookup {
  const tool = tools.find(item => item.id === metadata.toolId)
  if (toolId !== metadata.toolId || !tool?.localOnly || tool.status !== 'ready'
    || metadata.compatibility.localAgentMode !== 'implemented' || metadata.compatibility.contract !== 'implemented') {
    return { ok: false, error: 'unsupported_tool' }
  }
  if (!isSupportedLocale(locale)) return { ok: false, error: 'unsupported_locale' }
  const path = buildLocalePath(locale, tool.url)
  const url = new URL(path + '?mode=agent', 'https://webify.tools')
  if (url.origin !== 'https://webify.tools' || url.pathname !== path || resolveAgentMode(url) !== 'agent') {
    return { ok: false, error: 'unsupported_tool' }
  }
  return { ok: true, recipe: compressImageRecipe(locale, path) }
}

function field(value: unknown, key: string) {
  if (!value || typeof value !== 'object') return undefined
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable ? descriptor.value as unknown : undefined
}

// Walk only the trusted schema. Object order is immaterial, array order is mandatory.
// This also rejects extra/sparse keys, accessors and cycles without evaluating them.
function matches(value: unknown, expected: unknown): boolean {
  if (!expected || typeof expected !== 'object') return Object.is(value, expected)
  if (!value || typeof value !== 'object' || Array.isArray(value) !== Array.isArray(expected)
    || Object.getPrototypeOf(value) !== Object.getPrototypeOf(expected)) return false
  if (Array.isArray(expected) && (!Array.isArray(value) || value.length !== expected.length)) return false
  return Reflect.ownKeys(value).length === Reflect.ownKeys(expected).length
    && Object.entries(expected).every(([key, rule]) => matches(field(value, key), rule))
}

export function validateExecutionRecipe(value: unknown): Lookup {
  const schema = field(value, 'schemaVersion')
  const version = field(value, 'recipeVersion')
  const contract = field(value, 'contractVersion')
  if (typeof schema !== 'string' || typeof version !== 'string' || typeof contract !== 'string') return { ok: false, error: 'invalid_recipe' }
  if (schema !== schemaVersion) return { ok: false, error: 'unsupported_schema_version' }
  if (version !== recipeVersion) return { ok: false, error: 'unsupported_recipe_version' }
  if (contract !== agentContractVersion || contract !== '1') return { ok: false, error: 'contract_version_mismatch' }
  const template = approved(field(value, 'toolId'), field(field(value, 'page'), 'locale'))
  if (!template.ok) return template
  if (!matches(value, template.recipe)) return { ok: false, error: 'invalid_recipe' }
  // Return independent data, never the caller's object or references to project metadata.
  return { ok: true, recipe: structuredClone(template.recipe) }
}

export function getExecutionRecipe(toolId: string, locale: string): Lookup {
  const candidate = approved(toolId, locale)
  return candidate.ok ? validateExecutionRecipe(candidate.recipe) : candidate
}
