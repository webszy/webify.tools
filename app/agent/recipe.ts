import { isSupportedLocale, supportedLocales, type Locale } from '../config/locales'
import { buildLocalePath } from '../utils/locale'
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from './contract'
import { resolveAgentMode } from './mode'
import { compressionRegistration, registeredTools, registration, type AgentToolId } from './registry'
import { compressImageMetadata as metadata, type CompressImageOutcome } from './tools/compress-image'
import { convertImageDefinition } from './tools/convert-image'
import { exifViewerDefinition } from './tools/exif-viewer'
import { mergePdfDefinition } from './tools/merge-pdf'
import { resizeImageDefinition } from './tools/resize-image'
import { videoMuteDefinition } from './tools/video-mute'
import { videoContactSheetDefinition, videoFrameExtractorDefinition } from './tools/video-sampling'
import { increaseVideoVolumeDefinition, decreaseVideoVolumeDefinition } from './tools/video-loudness'
import { audioTrimmerDefinition } from './tools/audio-trimmer'
import { videoTrimmerDefinition } from './tools/video-trimmer'
import { makePictureBlackAndWhiteDefinition } from './tools/make-picture-black-and-white'
import { appIconAlphaRemoverDefinition } from './tools/app-icon-alpha-remover'
import { compressImageToTargetSizeDefinition } from './tools/compress-image-to-target-size'
import { paletteExtractorDefinition } from './tools/palette-extractor'
import { cropImageDefinition } from './tools/crop-image'
import { spriteNormalMapGeneratorDefinition } from './tools/sprite-normal-map-generator'
import { faviconGeneratorDefinition } from './tools/favicon-generator'
import { svgOptimizerDefinition } from './tools/svg-optimizer'
import { heicToJpgDefinition } from './tools/heic-to-jpg'
import { slimdeerDefinition } from './tools/compress-image-with-pngdeer'
import { imageToPdfDefinition } from './tools/image-to-pdf'
import { smartPrintDefinition } from './tools/smart-print'
import { splitPdfDefinition } from './tools/split-pdf'
import { pdfToImageDefinition } from './tools/pdf-to-image'
import { markdownToHtmlDefinition } from './tools/markdown-to-html'
import { removeMetadataDefinition } from './tools/remove-metadata'
import { fileTextCountDefinition, wordCounterDefinition } from './tools/text-count'
import { qrGeneratorDefinition } from './tools/qr-generator'
import { localLlmHardwareCalculatorDefinition } from './tools/local-llm-hardware-calculator'
import { downloadCurrent, imagePermissions, openAgentPage, selectSourceFile, submitParameters } from './steps'

const definitions = {
  'resize-image': resizeImageDefinition,
  'convert-image': convertImageDefinition,
  'merge-pdf': mergePdfDefinition,
  'exif-viewer': exifViewerDefinition,
  'audio-trimmer': audioTrimmerDefinition,
  'video-trimmer': videoTrimmerDefinition,
  'video-mute': videoMuteDefinition,
  'video-contact-sheet': videoContactSheetDefinition,
  'video-frame-extractor': videoFrameExtractorDefinition,
  'increase-video-volume': increaseVideoVolumeDefinition,
  'decrease-video-volume': decreaseVideoVolumeDefinition,
  'make-picture-black-and-white': makePictureBlackAndWhiteDefinition,
  'app-icon-alpha-remover': appIconAlphaRemoverDefinition,
  'compress-image-to-target-size': compressImageToTargetSizeDefinition,
  'palette-extractor': paletteExtractorDefinition,
  'crop-image': cropImageDefinition,
  'sprite-normal-map-generator': spriteNormalMapGeneratorDefinition,
  'favicon-generator': faviconGeneratorDefinition,
  'svg-optimizer': svgOptimizerDefinition,
  'heic-to-jpg': heicToJpgDefinition,
  'compress-image-with-pngdeer': slimdeerDefinition,
  'image-to-pdf': imageToPdfDefinition,
  'smart-print': smartPrintDefinition,
  'save-your-paper': smartPrintDefinition,
  'chinese-homework-printer': smartPrintDefinition,
  'split-pdf': splitPdfDefinition,
  'pdf-to-image': pdfToImageDefinition,
  'markdown-to-html': markdownToHtmlDefinition,
  'remove-metadata': removeMetadataDefinition,
  'word-counter': wordCounterDefinition,
  'file-text-count': fileTextCountDefinition,
  'qr-generator': qrGeneratorDefinition,
  'local-llm-hardware-calculator': localLlmHardwareCalculatorDefinition,
} as const satisfies Record<Exclude<AgentToolId, typeof compressionRegistration.toolId>, object>

const origin = 'https://webify.tools'
export function agentPageUrl(path: string) {
  const url = new URL(path + '?mode=agent', origin)
  if (url.origin !== origin || url.pathname !== path || resolveAgentMode(url) !== 'agent') return undefined
  return url.href
}

const { schemaVersion, recipeVersion } = compressionRegistration
const { input, output, parameters } = metadata
const stopOn = [
  'permission_denied', 'missing_host_capability', 'resource_limit', 'invalid_recipe',
  'unsupported_schema_version', 'unsupported_recipe_version', 'unsupported_tool', 'unsupported_locale',
  'contract_version_mismatch', 'agent_mode_mismatch', 'unexpected_navigation', 'unexpected_network_request',
  'ambiguous_target', 'invalid_input', 'parameter_mismatch', 'quality_not_applicable', 'input_revision_changed', 'execution_mismatch',
  'stale_result', 'cancelled', 'timeout', 'processing_failed', 'download_failed', 'output_collision', 'output_verification_failed',
] as const

const onStop = { cancelIfProcessing: true, releaseTemporaryFiles: true, closeIsolatedContext: true, retry: false, deliver: false } as const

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
      imagePermissions,
      ...openAgentPage,
      selectSourceFile,
      { action: 'wait_for', state: 'ready' satisfies AgentToolState, require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'], timeoutMs: 40000 },
      { action: 'set_parameter', whenMime: parameters.quality.whenMime, target: 'quality', ifOmitted: 'verifyDefault', commit: 'blur', readBack: ['quality', 'quality-slider', 'effectiveQuality'] },
      { action: 'verify', whenMime: [parameters.lossless.whenMime], effectiveMode: 'lossless', absent: ['quality', 'quality-slider', 'effectiveQuality', 'appliedQuality'] },
      submitParameters,
      { action: 'wait_for', state: 'completed' satisfies AgentToolState, require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'], timeoutMs: 90000 },
      { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedMode', 'appliedQuality', 'outcome'] },
      downloadCurrent,
      { action: 'verify_file', require: ['downloadCompleted', 'sameFormat', 'decodedDimensions', 'pngPixelsIfApplicable', 'smallerOrByteIdenticalFallback', 'exclusiveSave', 'diskReadBack', 'sourceIntact'] },
    ],
    output: { ...output, overwrite: false },
    stopOn,
    onStop,
  } as const
}

type AddedId = keyof typeof definitions

type ExtendedEntry = Extract<NonNullable<ReturnType<typeof registration>>, { toolId: AddedId }>
function extendedRecipe(entry: ExtendedEntry, locale: Locale, path: string) {
  const { toolId } = entry
  return {
    schemaVersion: entry.schemaVersion,
    recipeVersion: entry.recipeVersion,
    toolId,
    contractVersion: entry.contractVersion,
    executionMode: 'local-browser',
    page: { path, locale, locales: supportedLocales.map(item => item.code), mode: 'agent' },
    ...definitions[toolId],
    stopOn: stopOn.filter(reason => reason !== 'quality_not_applicable'),
    onStop,
  } as const
}

type CompressionRecipe = ReturnType<typeof compressImageRecipe>
export type ExecutionRecipe = CompressionRecipe | ReturnType<typeof extendedRecipe>
export type RecipeStep = ExecutionRecipe['steps'][number]
export type RecipeAction = RecipeStep['action']
export type StopCode = typeof stopOn[number]
type LookupError = Extract<StopCode, 'unsupported_tool' | 'unsupported_locale' | 'invalid_recipe'
  | 'unsupported_schema_version' | 'unsupported_recipe_version' | 'contract_version_mismatch'>
type Lookup = { ok: true, recipe: ExecutionRecipe } | { ok: false, error: LookupError }

export type ExecutionResult = Pick<CompressionRecipe, 'toolId' | 'recipeVersion'> & (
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
  const registered = registeredTools.find(({ entry }) => entry.toolId === toolId)
  if (!registered) return { ok: false, error: 'unsupported_tool' }
  const { tool, entry } = registered
  if (!isSupportedLocale(locale)) return { ok: false, error: 'unsupported_locale' }
  const path = buildLocalePath(locale, tool.url)
  if (!agentPageUrl(path)) return { ok: false, error: 'unsupported_tool' }
  const recipe = entry.toolId === metadata.toolId
    ? compressImageRecipe(locale, path)
    : extendedRecipe(entry, locale, path)
  return { ok: true, recipe }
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

export function validateExecutionRecipe(value: unknown, supportedSchemas: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']): Lookup {
  const schema = field(value, 'schemaVersion')
  const version = field(value, 'recipeVersion')
  const contract = field(value, 'contractVersion')
  if (typeof schema !== 'string' || typeof version !== 'string' || typeof contract !== 'string') return { ok: false, error: 'invalid_recipe' }
  const entry = registration(field(value, 'toolId'))
  if (!entry) return { ok: false, error: 'unsupported_tool' }
  if (schema !== entry.schemaVersion || !supportedSchemas.includes(schema)) return { ok: false, error: 'unsupported_schema_version' }
  if (version !== entry.recipeVersion) return { ok: false, error: 'unsupported_recipe_version' }
  if (contract !== agentContractVersion || contract !== entry.contractVersion) return { ok: false, error: 'contract_version_mismatch' }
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
