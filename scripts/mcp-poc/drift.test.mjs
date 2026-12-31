import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { agentContractVersion } from '../../app/agent/contract.ts'
import { agentPageUrl, getExecutionRecipe } from '../../app/agent/recipe.ts'
import { agentRegistry } from '../../app/agent/registry.ts'
import { defaultLocale, supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE, BLACK_WHITE_PREVIEW_SIDE, BLACK_WHITE_THRESHOLD } from '../../app/processing/black-and-white/constraints.ts'
import {
  FAVICON_MAX_BYTES, FAVICON_MAX_PIXELS, FAVICON_MAX_SIDE, FAVICON_MAX_SVG_BYTES, FAVICON_NAME_LIMITS,
  FAVICON_PADDING, FAVICON_SVG_LIMITS, ICO_SIZES, iconSizes,
} from '../../app/processing/favicon/model.ts'
import { MAX_PADDED_PIXELS, MAX_SPRITE_BYTES, NORMAL_SLIDER_STEP, normalSliders } from '../../app/processing/sprite-normal-map/settings.ts'
import { SVG_MAX_BYTES, defaultSvgOptimizeOptions, svgPrecisionOptions } from '../../app/processing/svg/measure.ts'
import { compressionMimeTypes, compressionQuality } from '../../app/processing/image-compression/constraints.ts'
import { cropFormats, cropQuality, cropRatios, MAX_CROP_DIMENSION, MAX_CROP_PIXELS, MIN_CROP_EDGE } from '../../app/processing/image-crop/constraints.ts'
import { colorCounts, colorFormats } from '../../app/processing/palette/colors.ts'
import { exportFormats, paletteDefaults, palettePngLayout, SAMPLE_SIDE, WHITE_THRESHOLD } from '../../app/processing/palette/constraints.ts'
import { canvasLimits, heifFormats, heifContainerType, transformEncoderQuality } from '../../app/processing/image-transform/constraints.ts'
import { IMAGE_BATCH_BYTES, IMAGE_BATCH_PIXELS, IMAGE_COUNT, MAX_RASTER_PIXELS, MAX_RASTER_SIDE, OUTPUT_BYTES, PDF_BYTES, PDF_DPI, PDF_PAGES } from '../../app/processing/pdf-image/limits.ts'
import { MARKDOWN_FILE_ACCEPT, MARKDOWN_MAX_BYTES } from '../../app/processing/markdown-to-html/input.ts'
import { FILE_TEXT_FORMATS, FILE_TEXT_MAX_BYTES } from '../../app/processing/file-text/types.ts'
import { EMPTY_TEXT_STATS, THROTTLE_THRESHOLD, LARGE_THROTTLE_THRESHOLD } from '../../app/processing/text-stats/types.ts'
import { QR_MAX_UTF16, QR_DEBOUNCE_MS, QR_TEXT_FILE_MAX_BYTES, QR_PNG_SIZE, QR_ERROR_CORRECTION } from '../../app/processing/qr-generator/limits.ts'
import { localLlmModels } from '../../app/data/local-llm-models.ts'
import { limits, cachePrecisions, CONTEXT_PRESETS, weightQuantizations } from '../../app/processing/local-llm-hardware/engine.ts'
import { minimumMergeFiles } from '../../app/processing/merge-pdf/constraints.ts'
import { PNGDEER_MAX_BYTES, PNGDEER_MAX_PIXELS, PNGDEER_MAX_SIDE, pngdeerJpeg } from '../../app/processing/pngdeer/constraints.ts'
import { PNG_MAX_BYTES, PNG_MAX_DIMENSION, PNG_MAX_PIXELS } from '../../app/processing/png/limits.ts'
import { MIN_TARGET_BYTES, MAX_TARGET_BYTES, TARGET_KILOBYTE, TARGET_MEGABYTE, MAX_DIMENSION, MAX_PIXELS, RESIZE_SCALES, MIN_EDGE } from '../../app/processing/target-size/constants.ts'
import { TARGET_FRACTION_DIGITS, parseTargetSize } from '../../app/processing/target-size/units.ts'
import { DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT } from '../../app/processing/video-mute/byte-limits.ts'
import { DURATION_TOLERANCE_FLOOR_SECONDS, DURATION_TOLERANCE_RATIO } from '../../app/processing/video-mute/validateVideoOutput.ts'
import { removeAudioArgs } from '../../app/processing/video-mute/removeAudio.ts'
import { CONTACT_SHEET_FRAME_COUNTS, CONTACT_SHEET_COLUMN_COUNTS, CONTACT_SHEET_MAX_CANVAS_PIXELS, CONTACT_SHEET_MAX_CANVAS_EDGE, CONTACT_SHEET_MIN_SPACING, CONTACT_SHEET_MAX_SPACING } from '../../app/processing/video-contact-sheet/layout.ts'
import { MAX_FRAMES, MIN_INTERVAL } from '../../app/processing/video-frame-extractor/timestamps.ts'
import {
  DEFAULT_TARGET_LUFS, DIRECTION_TOLERANCE_LU, DURATION_TOLERANCE_MS, MAX_DURATION_SECONDS, MAX_TARGET_LUFS,
  MIN_TARGET_LUFS, TARGET_STEP_LUFS, TARGET_TOLERANCE_LU, TARGET_TRUE_PEAK,
} from '../../app/processing/video-loudness/constraints.ts'
import { preciseTrimOutput, trimSourceLimits } from '../../app/processing/video-trimmer/constraints.ts'
import { MAX_TIME_MS } from '../../app/processing/video-trimmer/range.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'

// Strict wire validation compares against the template. Audit the template itself
// independently, even when someone updates the JSON example at the same time.
const v1 = ['check_permissions', 'navigate', 'wait_for', 'select_files', 'set_parameter', 'verify', 'click', 'download', 'verify_file']
const v2 = [...v1, 'confirm_order', 'read_result']
const actions = { 1: v1, 2: v2, 3: v2, 4: v2, 5: v2, 6: v2, 7: v2, 8: v2, 9: v2, 10: v2 }

function includes(actual, ...required) {
  for (const key of required) assert.ok(actual.includes(key), 'missing ' + key)
}

function audit({ toolId, schemaVersion, inputs, steps, requiredCapabilities, output, stopOn, onStop }) {
  const names = steps.map(step => step.action)
  for (const step of steps) {
    includes(actions[schemaVersion], step.action)
    if (['navigate', 'wait_for', 'confirm_order', 'download'].includes(step.action)) {
      assert.ok(Number.isSafeInteger(step.timeoutMs) && step.timeoutMs > 0)
    }
  }
  const data = output.type === 'local-data'
  const many = Boolean(inputs.files)
  const editor = toolId === 'word-counter'
  const calculator = toolId === 'local-llm-hardware-calculator'
  const noFile = calculator || editor
  const input = calculator ? 'configuration' : editor ? 'text' : many ? 'files' : 'file'
  const markdown = toolId === 'markdown-to-html'
  const qr = toolId === 'qr-generator'
  const textChoice = markdown || qr
  const slots = textChoice ? ['file', 'text'] : [input]
  assert.deepEqual(Object.keys(inputs), slots)
  assert.equal(inputs[input].type, calculator ? 'authorizedLocalParameters' : editor ? 'authorizedLocalText' : many ? 'authorizedLocalFileList' : 'authorizedLocalFile')
  if (many) {
    assert.equal(inputs.files.ordered, true)
    assert.equal(inputs.files.expandDirectories, false)
    includes(names, 'confirm_order')
  } else if (!noFile) assert.equal(inputs.file.count, 1)
  includes(requiredCapabilities, 'isolatedLocalBrowser', 'restrictedNetwork', calculator ? 'localMemoryEstimate' : editor ? 'authorizedTextInput' : 'authorizedFileSelection', 'domAttributes')
  assert.deepEqual(names.slice(0, 4), ['check_permissions', 'navigate', 'wait_for', noFile ? 'set_parameter' : 'select_files'])
  assert.deepEqual(steps[0].input, textChoice ? slots : input)
  assert.equal(steps[0].output, data ? 'requestedFieldsOnly' : 'separateDirectory')
  assert.equal(steps[1].redirects, false)
  assert.equal(steps[2].state, calculator ? 'completed' : 'idle')
  includes(steps[2].require, 'uniqueRoot', 'knownVersion', 'agentMode', calculator ? 'defaultConfiguration' : 'noResult')
  includes(steps[2].remember, 'workspace', 'inputRevision', 'executionId')
  if (noFile) assert.equal(steps[3].parameter, calculator ? 'mode' : input)
  else assert.equal(steps[3].input, input)
  assert.equal(names.filter(name => name === 'select_files').length, noFile ? 0 : 1)
  const frames = toolId === 'video-frame-extractor'
  if (schemaVersion === '9' || schemaVersion === '10') {
    includes(requiredCapabilities, schemaVersion === '9' ? 'videoDecode' : 'audioDecode', 'boundedWait', 'stagedDownload', 'cancelOperation')
    includes(steps[2].require, 'noServiceWorkerController', 'noServiceWorkerRegistration', 'emptyCacheStorage')
  }
  const palette = toolId === 'palette-extractor'
  const fileChoice = palette || markdown
  const crop = toolId === 'crop-image'
  const bw = toolId === 'make-picture-black-and-white'
  const favicon = toolId === 'favicon-generator'
  const svg = toolId === 'svg-optimizer'
  const print = ['smart-print', 'save-your-paper', 'chinese-homework-printer'].includes(toolId)
  const generate = bw || crop || favicon || print
  const auto = bw || palette || schemaVersion === '5' || toolId === 'app-icon-alpha-remover'
  if (schemaVersion === '3' || crop) {
    includes(requiredCapabilities, 'stagedDownload', 'boundedWait', 'imageDecode')
    assert.equal(output.type, 'local-file')
    assert.equal(output.count, 1)
    assert.equal(inputs.file.staticOnly, true)
  }
  if (schemaVersion === '6') {
    includes(requiredCapabilities, 'boundedWait', 'stagedDownload', 'cancelOperation', 'imageDecode')
    assert.deepEqual(names.slice(4), ['wait_for', 'verify', 'click', 'wait_for', 'verify', 'download', 'verify_file'])
    includes(steps[4].require, 'matchingDimensions')
    assert.equal(steps[7].cancelTarget, 'cancel')
    includes(steps[8].matchRoot, 'appliedWidth', 'appliedHeight', 'appliedFormat', 'outputBytes')
    includes(steps[10].require, 'matchingSignature', 'matchingMime', 'matchingOutputBytes')
    assert.equal(output.count, 1)
    assert.equal(output.sameDimensions, true)
  }
  if (auto) {
    assert.equal(steps[3].trigger, 'automatic')
    assert.equal(steps[4].state, generate ? 'ready' : 'completed')
    includes(steps[4].require, 'nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', svg ? 'matchingInputBytes' : 'matchingDimensions')
    for (const step of steps.filter(s => s.action === 'set_parameter')) {
      assert.equal(step.trigger, palette && step.parameter === 'format' ? 'displayOnly' : 'onEffectiveChange')
    }
    const index = generate ? -6 : palette ? -5 : -4
    const latest = steps.at(index)
    assert.equal(steps.at(index - 1).action, 'verify')
    includes(steps.at(index - 1).require, 'sameInputRevision', 'confirmedParameters')
    assert.equal(latest.action, 'wait_for')
    assert.equal(latest.state, steps[4].state)
    includes(latest.require, 'sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters')
  } else if (frames) {
    assert.equal(steps[4].state, 'completed')
    includes(steps[4].require, 'nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'automaticDefaults')
    assert.equal(steps[4].cancelWhile, 'processing')
    assert.equal(steps.at(-6).when, 'changedSelection')
    assert.equal(steps.at(-5).when, 'changedSelection')
    assert.equal(steps.at(-3).when, 'frames')
    assert.equal(steps.at(-3).per, 'requestedMember')
    const archive = steps.at(-2)
    assert.equal(archive.when, 'zip')
    assert.equal(archive.target, 'download-zip')
    assert.equal(archive.count, 1)
    assert.ok(archive.listenBeforeClick && archive.recheckCurrentResult)
    includes(archive.require, 'allFramesAuthorized')
  } else if (!data && !qr) {
    assert.equal(steps[4].state, 'ready')
    includes(steps[4].require, 'nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult')
  }
  const end = fileChoice || frames ? -5 : data ? -3 : -4
  const [wait, verify, deliver] = generate ? [steps.at(-3), steps.at(-2), steps.at(-4)] : steps.slice(end)
  const file = steps.at(-1)
  if (generate) {
    assert.deepEqual(names.slice(-5), ['verify', 'download', 'wait_for', 'verify', 'verify_file'])
    includes(steps.at(-5).targets, 'preview', ...favicon ? ['download-zip', 'download-ico', 'download-html'] : ['download'])
    assert.equal(deliver.generate, true)
    includes(deliver.require, 'confirmedParameters', 'isolateUntilVerified', 'sameExecutionId', 'sameInputRevision')
    if (print) {
      includes(file.require, 'matchingGaps', 'matchingMargins', 'matchingRotations', 'noBlankPages', 'pageGeometry')
      includes(verify.matchRoot, 'layoutId', 'appliedRotations', 'appliedOrder', 'pageCount', 'outputBytes')
    } else if (favicon) includes(file.require, 'selectedExportOnly', 'matchingOutputBytes')
    else includes(file.require, 'matchingAlphaPolicy')
    if (bw) includes(file.require, 'fullResolution', 'inclusiveThresholdIfBinary')
    if (crop) includes(file.require, 'matchingOrientedSourcePixels', 'matchingOutputBytes')
  } else {
    assert.deepEqual(names.slice(end, fileChoice ? -2 : undefined), data ? ['wait_for', 'verify', 'read_result'] : ['wait_for', 'verify', 'download', ...(frames ? ['download'] : []), 'verify_file'])
    assert.equal(deliver.recheckCurrentResult, true)
  }
  assert.equal(wait.state, 'completed')
  includes(wait.require, textChoice || noFile ? 'latestAuthorizedRevision' : data && !palette ? 'nextInputRevision' : 'sameInputRevision', (auto || textChoice || noFile) && !generate ? 'latestExecutionId' : 'nextExecutionId', 'matchingExecutionRevision')
  includes(verify.matchRoot, 'inputRevision', 'executionId', 'outcome')
  assert.equal(names.filter(name => name === 'click').length, data || auto || generate || qr ? 0 : 1)
  assert.equal(names.filter(name => name === 'download').length, data && !fileChoice ? 0 : frames ? 2 : 1)
  if (data) {
    assert.equal(steps[3].trigger, calculator ? 'synchronous' : 'automatic')
    assert.ok(output.requestedFieldsOnly && deliver.snapshots === false)
    if (calculator) assert.equal(deliver.attribute, 'data-agent-member')
    else if (editor || toolId === 'file-text-count') assert.equal(deliver.valueAttribute, 'data-agent-value')
    else assert.equal(deliver.textOnly, true)
    if (fileChoice) {
      assert.deepEqual(names.slice(-2), ['download', 'verify_file'])
      for (const step of steps.slice(-2)) assert.equal(step.when, 'fileOutput')
      assert.equal(steps[0].fileOutput, 'separateDirectory')
      assert.equal(steps.at(-2).recheckCurrentResult, true)
      includes(steps.at(-2).require, 'selectedExportOnly', 'isolateUntilVerified')
      if (palette) {
        includes(steps.at(-2).require, 'nonEmptyList')
        includes(file.require, 'matchingCount', 'matchingOrderedColors', 'matchingFormat')
      }
    }
  }
  if (!data || fileChoice) {
    const download = fileChoice ? steps.at(-2) : deliver
    const files = fileChoice ? output.fileExports : output
    assert.equal(files.type, schemaVersion === '1' ? 'file' : 'local-file')
    assert.equal(files.overwrite, false)
    includes(fileChoice ? files.requiredCapabilities : requiredCapabilities, 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack')
    if (!auto && !textChoice && !generate) {
      const submit = steps.at(end - 1)
      assert.equal(submit.action, 'click')
      assert.equal(submit.count, 1)
      includes(submit.require, 'sameInputRevision', 'sameExecutionId')
    }
    assert.equal(download.listenBeforeClick, true)
    assert.equal(download.count, 1)
    includes(file.require, 'downloadCompleted', 'exclusiveSave', 'diskReadBack', many ? 'sourcesIntact' : 'sourceIntact')
    if (favicon) includes(file.ico, 'decodedDimensions')
    else if (requiredCapabilities.includes('imageDecode')) includes(file.require, 'decodedDimensions')
    if (requiredCapabilities.includes('pdfParse') && toolId !== 'pdf-to-image') includes(file.require, 'parsedPdf', 'sumOfPages', 'everyPageInRequestedOrder')
    if (requiredCapabilities.includes('videoDecode')) {
      if (frames || toolId === 'video-contact-sheet') includes(file.require, 'matchingSampleTimes', 'matchingSourcePixels')
      else if (toolId === 'video-mute') includes(file.require, 'singleVideoOnly', 'decodedVideo', 'matchingVideoPackets', 'matchingDuration')
      else includes(file.require, 'decodedAudioVideo', 'matchingTracks', 'matchingDuration', 'matchingSourceRange')
    }
  }
  includes(stopOn, 'permission_denied', 'unexpected_navigation', 'unexpected_network_request', 'ambiguous_target',
    'input_revision_changed', 'execution_mismatch', 'stale_result', 'cancelled', 'timeout', 'output_verification_failed')
  assert.deepEqual(onStop, { cancelIfProcessing: true, releaseTemporaryFiles: true, closeIsolatedContext: true, retry: false, deliver: false })
}

function approved(id) {
  const found = getExecutionRecipe(id, defaultLocale)
  assert.ok(found.ok, id)
  return found.recipe
}

test('registered recipes resolve one site tool, canonical URL, reviewed version and safe execution sequence', async () => {
  assert.equal(new Set(agentRegistry.map(entry => entry.toolId)).size, agentRegistry.length)
  for (const entry of agentRegistry) {
    const { toolId } = entry
    const matches = tools.filter(tool => tool.id === toolId)
    assert.equal(matches.length, 1, toolId)
    if (!entry.agentMode || entry.status === 'disabled') {
      assert.equal(getExecutionRecipe(toolId, defaultLocale).ok, false)
      continue
    }
    const recipe = approved(toolId)
    assert.equal(recipe.toolId, toolId)
    assert.equal(recipe.executionMode, 'local-browser')
    assert.equal(recipe.schemaVersion, entry.schemaVersion)
    assert.equal(recipe.contractVersion, agentContractVersion)
    assert.equal(recipe.recipeVersion, entry.recipeVersion)
    assert.match(recipe.recipeVersion, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
    assert.deepEqual(recipe.page.locales, supportedLocales.map(item => item.code))
    const path = buildLocalePath(defaultLocale, matches[0].url)
    assert.equal(recipe.page.path, path)
    assert.equal(agentPageUrl(path), 'https://webify.tools' + path + '?mode=agent')
    const sample = await readFile(new URL('../../docs/mcp/' + toolId + '.recipe.json', import.meta.url), 'utf8')
    assert.equal(JSON.stringify(recipe), JSON.stringify(JSON.parse(sample)), toolId)
    audit(recipe)
  }
  for (const path of ['//other.invalid', 'https://webify.tools/', '/en/mcp', '/en/../mcp', '/en/mcp#x']) assert.equal(agentPageUrl(path), undefined)
})

test('processor limits, conditional parameters and local outputs match the adapters', () => {
  const compress = approved('compress-image')
  const resize = approved('resize-image')
  const convert = approved('convert-image')
  const exif = approved('exif-viewer')
  for (const recipe of [compress, resize, convert, exif]) assert.deepEqual(recipe.inputs.file.mimeTypes, compressionMimeTypes)
  for (const [key, value] of Object.entries(compressionQuality)) assert.equal(compress.parameters.quality[key], value)
  for (const recipe of [resize, convert]) {
    for (const [key, value] of Object.entries(canvasLimits)) assert.equal(recipe.output[key], value)
  }
  for (const dimension of [resize.parameters.width, resize.parameters.height]) {
    assert.equal(dimension.max, canvasLimits.maxDimension)
    assert.equal(dimension.min, 1)
  }
  const { options } = convert.parameters.format
  assert.deepEqual(options.map(option => option.mimeType), compressionMimeTypes)
  for (const option of options) {
    assert.equal(option.fixedEncoderQuality, option.value === 'png' ? undefined : transformEncoderQuality)
    assert.equal(option.alpha, option.value === 'jpeg' ? 'whiteBackground' : 'preserve')
  }
  assert.equal(approved('merge-pdf').inputs.files.minCount, minimumMergeFiles)
  assert.equal(exif.output.type, 'local-data')
  assert.equal(exif.parameters.fields.explicitConsent, true)
  const video = approved('video-trimmer')
  const { file } = video.inputs
  assert.equal(file.maxBytes, DESKTOP_VIDEO_BYTE_LIMIT)
  assert.equal(file.conservativeMaxBytes, MOBILE_VIDEO_BYTE_LIMIT)
  assert.deepEqual(file.mimeTypes, Object.keys(trimSourceLimits.videoCodecs).map(format => 'video/' + format))
  for (const [key, value] of Object.entries(trimSourceLimits)) assert.deepEqual(file[key], value)
  assert.equal(video.parameters.range.max, MAX_TIME_MS)
  assert.equal(video.parameters.range.unit, 'milliseconds')
  assert.equal(video.output.durationToleranceMs, preciseTrimOutput.durationToleranceMs)
  assert.equal(video.output.videoCodec, preciseTrimOutput.videoCodec)
  assert.equal(video.output.mimeType, 'video/' + preciseTrimOutput.container)
  assert.equal(preciseTrimOutput.audioCodec, 'aac')
  assert.equal(video.output.audio, 'firstDefaultOrFirstIfPresentAsAac')
})

test('schema 3 matches processor limits, applicability and strict output policy', () => {
  const bw = approved('make-picture-black-and-white')
  const icon = approved('app-icon-alpha-remover')
  const target = approved('compress-image-to-target-size')
  for (const [recipe, side, pixels] of [
    [bw, BLACK_WHITE_MAX_SIDE, BLACK_WHITE_MAX_PIXELS],
    [icon, PNG_MAX_DIMENSION, PNG_MAX_PIXELS],
    [target, MAX_DIMENSION, MAX_PIXELS],
  ]) {
    assert.equal(recipe.schemaVersion, '3')
    assert.equal(recipe.inputs.file.maxDimension, side)
    assert.equal(recipe.inputs.file.maxPixels, pixels)
    assert.deepEqual(recipe.inputs.file.mimeTypes, recipe === icon ? ['image/png'] : compressionMimeTypes)
  }
  assert.equal(bw.inputs.file.maxBytes, BLACK_WHITE_MAX_BYTES)
  assert.deepEqual(bw.parameters.threshold, { type: 'integer', when: 'binary', ...BLACK_WHITE_THRESHOLD })
  assert.equal(bw.output.previewMaxDimension, BLACK_WHITE_PREVIEW_SIDE)
  assert.equal(icon.inputs.file.maxBytes, PNG_MAX_BYTES)
  assert.equal(icon.inputs.file.checkCrc, true)
  assert.deepEqual(icon.parameters.background.options.map(o => o.value), ['white', 'black', 'custom'])
  assert.equal(icon.parameters.hex.when, 'customBackground')
  assert.deepEqual(icon.parameters.hex.digits, [3, 6])
  assert.equal(icon.output.bitDepth, 8)
  assert.equal(icon.output.colorType, 2)
  assert.equal(icon.output.transparencyChunk, false)
  includes(icon.steps.at(-1).require, 'pngStructureAndCrc', 'opaqueRgb8', 'compositePixels')
  const { target: size, allowResize, format, background } = target.parameters
  assert.equal(size.minBytes, MIN_TARGET_BYTES)
  assert.equal(size.maxBytes, MAX_TARGET_BYTES)
  assert.deepEqual(size.bytesPerUnit, { kb: TARGET_KILOBYTE, mb: TARGET_MEGABYTE })
  assert.equal(size.maxFractionDigits, TARGET_FRACTION_DIGITS)
  assert.equal(parseTargetSize('100', 'kb').bytes, 100000)
  assert.equal(parseTargetSize('1.5', 'mb').bytes, 1500000)
  assert.equal(parseTargetSize('1.0001', 'kb'), 'invalid')
  assert.deepEqual(allowResize, { type: 'boolean', default: false, scales: RESIZE_SCALES, minEdge: MIN_EDGE })
  assert.equal(format.default, 'keep')
  assert.deepEqual(format.options, ['keep', ...compressionMimeTypes])
  assert.equal(background.when, 'jpegWithPossibleTransparency')
  assert.equal(background.explicitConsent, true)
  assert.deepEqual(background.digits, [6])
  assert.equal(target.output.missed, 'stop')
  assert.deepEqual(target.steps.at(-3).stopIfMissed, ['outputBytes', 'failureReason'])
  includes(target.steps.at(-1).require, 'matchingOutputBytes', 'atMostTargetBytes', 'byteIdenticalIfPreserved')
})

test('schema 5 ties bounded delivery and inert checks to the actual processors', () => {
  const sprite = approved('sprite-normal-map-generator')
  const favicon = approved('favicon-generator')
  const svg = approved('svg-optimizer')
  for (const recipe of [sprite, favicon, svg]) {
    assert.equal(recipe.schemaVersion, '5')
    includes(recipe.requiredCapabilities, 'boundedWait', 'stagedDownload')
    includes(recipe.steps.at(-1).require, 'matchingOutputBytes')
    assert.equal(recipe.output.type, 'local-file')
    assert.equal(recipe.output.overwrite, false)
  }

  includes(sprite.requiredCapabilities, 'pngStructure', 'artifactGroup', 'spriteConsistency')
  assert.equal(sprite.inputs.file.maxBytes, MAX_SPRITE_BYTES)
  assert.equal(sprite.inputs.file.maxPaddedPixels, MAX_PADDED_PIXELS)
  for (const { key, min, max, initial } of normalSliders) {
    assert.deepEqual(sprite.parameters[key], {
      type: 'decimal', min, max, default: initial, step: NORMAL_SLIDER_STEP, precision: 2, unit: 'unitless', offStep: 'reject',
    })
  }
  for (const rule of [sprite.parameters.frameWidth, sprite.parameters.frameHeight]) {
    assert.equal(rule.when, 'sheet')
    assert.equal(rule.mustDivideSource, true)
  }
  assert.deepEqual(sprite.parameters.members, {
    type: 'list', allowed: ['normal', 'color', 'frames'], minItems: 1, maxItems: 3, unique: true, explicitConsent: true,
  })
  assert.equal(sprite.steps.at(-2).per, 'requestedMember')
  const { members, count, sameExecution, maxTotalBytes, beforeSave, partialSave } = sprite.output
  assert.deepEqual(members.map(m => m.target), sprite.steps.at(-2).targets)
  assert.deepEqual(members.map(m => m.kind), sprite.parameters.members.allowed)
  assert.deepEqual(members.map(m => m.mimeType), ['image/png', 'image/png', 'application/json'])
  assert.deepEqual(members.slice(1).map(m => m.when), ['sheet', 'sheet'])
  assert.equal(count, 'requestedMembers')
  assert.ok(sameExecution && Number.isSafeInteger(maxTotalBytes) && maxTotalBytes > 0)
  assert.equal(beforeSave, 'verifyEntireGroup')
  assert.equal(partialSave, 'reportAndStop')
  includes(sprite.steps.at(-1).require, 'exactRequestedSet', 'crossArtifactConsistency', 'totalOutputBudget', 'sameExecutionId',
    'pngStructureAndCrc', 'normalDirectionAndAlpha', 'isolatedFrameBoundaries', 'matchingColorPixels', 'parsedFrameGrid')

  includes(favicon.requiredCapabilities, 'pngStructure', 'zipStructure', 'icoStructure', 'inertSvg', 'inertHtml', 'manifestReferences')
  assert.equal(favicon.inputs.file.maxBytes, FAVICON_MAX_BYTES)
  assert.equal(favicon.inputs.file.maxPixels, FAVICON_MAX_PIXELS)
  assert.equal(favicon.inputs.file.maxDimension, FAVICON_MAX_SIDE)
  assert.equal(favicon.inputs.file.svg.maxBytes, FAVICON_MAX_SVG_BYTES)
  for (const [key, n] of Object.entries(FAVICON_SVG_LIMITS)) assert.equal(favicon.inputs.file.svg[key], n)
  assert.deepEqual(favicon.parameters.padding, { type: 'integer', unit: 'percent', ...FAVICON_PADDING })
  for (const [key, maxLength] of Object.entries(FAVICON_NAME_LIMITS)) {
    const rule = favicon.parameters[key]
    assert.equal(rule.type, 'text')
    assert.equal(rule.lengthUnit, 'utf16CodeUnits')
    assert.equal(rule.maxLength, maxLength)
    assert.equal(rule.when, 'zip')
    assert.equal(rule.escape, 'jsonString')
  }
  assert.equal(favicon.steps[4].cancelWhile, 'reading')
  assert.deepEqual(favicon.steps.at(-4).targets, favicon.parameters.output.options.map(kind => 'download-' + kind))
  assert.equal(favicon.output.count, 1)
  const { archive } = favicon.output
  assert.deepEqual(archive.png, iconSizes)
  assert.deepEqual(archive.ico, ICO_SIZES)
  assert.equal(archive.method, 'store')
  assert.equal(archive.maxCompressionRatio, 1)
  assert.equal(archive.maxNestedArchives, 0)
  assert.ok(archive.flatUniqueRegularFiles && archive.maxExpandedBytes === 8 * 1024 * 1024)
  assert.equal(archive.execute, false)
  includes(favicon.steps.at(-1).zip, 'zipStructureAndCrc', 'exactMembers', 'boundedExpansion', 'manifestReferences',
    'inertSvgIfVector', 'verifyIcoAndHtml', 'decodedPngPixels')
  includes(favicon.steps.at(-1).html, 'inertLinkTags', 'matchingReferences')

  includes(svg.requiredCapabilities, 'inertSvg', 'cancelOperation')
  assert.equal(svg.inputs.file.maxBytes, SVG_MAX_BYTES)
  assert.equal(svg.inputs.file.rejectDtdAndEntities, true)
  assert.equal(svg.steps[0].stopIfStrictVisualEquivalenceRequired, true)
  assert.equal(svg.steps[4].cancelWhile, 'processing')
  assert.deepEqual(svg.parameters.precision.options.map(o => o.value), svgPrecisionOptions)
  assert.deepEqual(Object.fromEntries(Object.entries(svg.parameters).map(([key, rule]) => [key, rule.default])), defaultSvgOptimizeOptions)
  assert.equal(svg.output.followLinks, false)
  assert.equal(svg.output.visualEquivalenceGuaranteed, false)
  assert.deepEqual(svg.output.outcomes, ['smaller', 'same_size', 'larger'])
  includes(svg.steps.at(-1).require, 'inertSvg', 'svgNamespace', 'matchingDimensionsAndViewBox', 'matchingGeometryPrecision',
    'metadataAndCommentPolicy', 'noActiveContent', 'noNewExternalReferences', 'signedByteSavings')
})

test('template audit rejects unsupported actions, unbound tasks, missing disk checks and unsafe delivery', () => {
  for (const change of [
    recipe => { recipe.steps[5].action = 'evaluate' },
    recipe => { recipe.steps.at(-4).require = ['sameInputRevision'] },
    recipe => { recipe.steps.pop() },
    recipe => { recipe.steps.at(-1).require = recipe.steps.at(-1).require.filter(item => item !== 'decodedDimensions') },
    recipe => { recipe.steps.at(-1).require = ['downloadCompleted'] },
    recipe => { recipe.output.type = 'local-data' },
    recipe => { recipe.onStop.deliver = true },
  ]) {
    const recipe = approved('resize-image')
    change(recipe)
    assert.throws(() => audit(recipe), assert.AssertionError)
  }
})

test('schema 4 keeps the ordered list bounded and authorizes a single optional export', () => {
  const { inputs, parameters, output, steps, requiredCapabilities } = approved('palette-extractor')
  assert.equal(output.type, 'local-data')
  assert.equal(inputs.file.maxBytes, BLACK_WHITE_MAX_BYTES)
  assert.equal(inputs.file.maxPixels, BLACK_WHITE_MAX_PIXELS)
  assert.equal(inputs.file.maxDimension, BLACK_WHITE_MAX_SIDE)
  assert.deepEqual(parameters.count.options, colorCounts)
  assert.deepEqual(parameters.format.options, colorFormats)
  for (const [key, value] of Object.entries(paletteDefaults)) assert.equal(parameters[key].default, value)
  assert.equal(parameters.ignoreWhite.minEachChannel, WHITE_THRESHOLD)
  assert.equal(parameters.format.when, 'dataOutput')
  assert.deepEqual(parameters.output, { type: 'enum', options: ['data', ...exportFormats], default: 'data', selectOne: true })
  assert.deepEqual(output.list, { itemType: 'colorText', format: 'format', ordered: true, minItems: 0, maxItems: Math.max(...colorCounts), limit: 'count', pad: false })
  assert.equal(output.clipboard, false)
  assert.equal(output.treatTextAsUntrusted, true)
  assert.equal(steps.at(-6).fileOutputRequiresFormat, 'hex')
  assert.equal(output.sampleMaxDimension, SAMPLE_SIDE)
  assert.deepEqual(output.outcomes, ['palette', 'empty'])
  assert.ok(!requiredCapabilities.includes('downloadEvents'))
  assert.equal(output.fileExports.explicitConsent, true)
  assert.equal(output.fileExports.onEmpty, 'stop')
  assert.deepEqual(output.fileExports.formats, exportFormats)
  assert.deepEqual(output.fileExports.png, palettePngLayout)
  includes(steps.at(-4).matchRoot, 'appliedCount', 'appliedFormat', 'appliedIgnoreWhite', 'resultCount')
  assert.equal(steps.at(-3).length, 'resultCount')
  assert.equal(steps.at(-3).firstId, 1)
  assert.deepEqual(steps.at(-2).targets, exportFormats.map(kind => 'download-' + kind))
})

test('schema 4 requires an exact integer rectangle on the oriented source', () => {
  const { inputs, parameters, steps, requiredCapabilities } = approved('crop-image')
  includes(requiredCapabilities, 'sourcePixelComparison')
  assert.equal(inputs.file.maxDimension, MAX_CROP_DIMENSION)
  assert.equal(inputs.file.maxPixels, MAX_CROP_PIXELS)
  assert.deepEqual(parameters.ratio.options.map(o => [o.value, o.aspect]), cropRatios.map(o => [o.id, o.aspect]))
  assert.deepEqual(parameters.format.options.map(o => [o.value, o.mimeType]), cropFormats.map(o => [o.id, o.mimeType]))
  assert.deepEqual(parameters.quality, { type: 'integer', ...cropQuality, whenMime: ['image/jpeg', 'image/webp'] })
  const rect = parameters.rectangle
  assert.deepEqual(rect.fields, ['x', 'y', 'width', 'height'])
  assert.equal(rect.source, 'decodedOrientedImage')
  assert.equal(rect.minEdge, MIN_CROP_EDGE)
  assert.equal(rect.onConflict, 'stop')
  assert.equal(rect.validateAfter, 'allFields')
  assert.ok(rect.integerOnly && rect.requireExactAspect && rect.explicitRegion)
  includes(steps[5].require, 'explicitSourceRectangle', 'withinSourceBounds', 'matchingAspect', 'noRoundingOrClamping')
  includes(steps.at(-5).require, 'exactSourceRectangle', 'confirmedParameters')
  for (const field of rect.fields) {
    assert.equal(steps.filter(step => step.parameter === 'rectangle.' + field && step.target === 'crop-' + field).length, 1)
    const suffix = field[0].toUpperCase() + field.slice(1)
    includes(steps.at(-5).readBack, 'effective' + suffix)
    includes(steps.at(-2).matchRoot, 'applied' + suffix)
  }
})

test('HEIF selection, preview and fixed JPEG settings match the local decoder and encoder', () => {
  const { parameters, inputs: { file }, steps, requiredCapabilities, output } = approved('heic-to-jpg')
  assert.deepEqual(parameters, {})
  assert.equal(file.selection, 'firstDecoderImage')
  assert.equal(file.allImages, false)
  assert.equal(Object.hasOwn(file, 'maxBytes'), false)
  assert.equal(file.maxPixels, canvasLimits.maxPixels)
  assert.equal(file.maxDimension, canvasLimits.maxDimension)
  assert.deepEqual(file.containers, heifFormats)
  assert.deepEqual(file.mimeTypes, heifFormats.map(format => format.mimeType))
  for (const { brands, mimeType } of heifFormats) {
    for (const brand of brands) assert.equal(heifContainerType(Uint8Array.from(Buffer.from('0000ftyp' + brand)).buffer), mimeType)
  }
  for (const header of ['0000ftyp', '0000ftypavif', '0000xxxxheic']) {
    assert.equal(heifContainerType(Uint8Array.from(Buffer.from(header)).buffer), undefined)
  }
  includes(requiredCapabilities, 'heifDecodeVerification', 'sourcePixelComparison')
  includes(steps[0].budgets, 'bytes', 'pixels', 'memory', 'time', 'outputBytes')
  includes(steps[0].require, 'singleImageIntent', 'knownDecoderSelection', 'knownOrientation')
  includes(steps[5].require, 'matchingOrientedDimensions', 'fixedOutput', 'noResult')
  includes(steps.at(-1).require, 'matchingSelectedImage', 'matchingOrientedSourcePixels', 'matchingAlphaPolicy')
  assert.equal(output.fixedEncoderQuality, transformEncoderQuality)
  assert.equal(output.mimeType, 'image/jpeg')
  assert.equal(output.alpha, 'whiteBackground')
  assert.equal(output.previewOnly, 'image/png')
})

test('slimdeer preserves the frame budget, per-format checks and byte-identical fallback', () => {
  const recipe = approved('compress-image-with-pngdeer')
  const { parameters, inputs: { file }, steps, output } = recipe
  assert.deepEqual(parameters, {})
  assert.deepEqual(file.mimeTypes, ['image/jpeg', 'image/png'])
  assert.equal(file.maxBytes, PNGDEER_MAX_BYTES)
  assert.equal(file.maxDimension, PNGDEER_MAX_SIDE)
  assert.equal(file.maxCanvasFramePixels, PNGDEER_MAX_PIXELS)
  assert.equal(file.pixelBudget, 'widthTimesHeightTimesFrameCount')
  assert.deepEqual(file.jpeg, pngdeerJpeg)
  assert.equal(file.animatedPng, true)
  includes(steps[5].require, 'matchingAnimation', 'formatVerificationAvailable', 'automaticLossyAccepted')
  assert.deepEqual(steps[5].capabilities, { jpeg: ['jpegVerification'], png: ['pngStructure'], apng: ['pngStructure', 'apngFrames'] })
  includes(steps.at(-3).matchRoot, 'savedBytes')
  const verify = steps.at(-1)
  includes(verify.require, 'sameFormat', 'smallerOrByteIdenticalFallback')
  includes(verify.jpeg, 'supportedPrecisionAndComponents', 'matchingOrientation', 'matchingOrientedContent', 'matchingColorMode')
  includes(verify.png, 'validPngStructure', 'staticOnly', 'decodedPixelsAndAlpha')
  includes(verify.apng, 'validPngStructure', 'stillAnimated', 'matchingFrameCount', 'matchingDefaultImage', 'matchingLoopCount',
    'equivalentFrameDurations', 'matchingOrderedCompositedFramesAndAlpha')
  assert.deepEqual(output.outcomes, ['compressed', 'unchanged'])
  assert.equal(output.strategy, 'automaticLossy')
  assert.equal(output.unchanged, 'byteIdenticalOriginal')
})

test('image to PDF requires the full ordered batch and actual page geometry', () => {
  const recipe = approved('image-to-pdf')
  const { files } = recipe.inputs
  assert.equal(files.maxCount, IMAGE_COUNT)
  assert.equal(files.maxBytes, BLACK_WHITE_MAX_BYTES)
  assert.equal(files.maxPixels, BLACK_WHITE_MAX_PIXELS)
  assert.equal(files.maxDimension, BLACK_WHITE_MAX_SIDE)
  assert.equal(files.maxTotalBytes, IMAGE_BATCH_BYTES)
  assert.equal(files.maxTotalPixels, IMAGE_BATCH_PIXELS)
  assert.equal(files.skipInvalid, false)
  assert.deepEqual(files.mimeTypes, compressionMimeTypes)
  assert.deepEqual(recipe.parameters.paper.options, ['a4', 'letter', 'fit'])
  assert.deepEqual(recipe.parameters.margin.options, [0, 10])
  assert.equal(recipe.output.maxBytes, OUTPUT_BYTES)
  includes(recipe.requiredCapabilities, 'orderedFileSelection', 'pdfPageGeometry')
  includes(recipe.steps[5].require, 'noIssues', 'unambiguousIdentity', 'requestedOrder')
  includes(recipe.steps.at(-3).matchRoot, 'appliedOrder', 'appliedPaper', 'appliedMargin', 'outputBytes')
  includes(recipe.steps.at(-1).require, 'pageGeometry', 'imagePlacement', 'sourcePixelsAndOrientation', 'oneImagePerPage', 'matchingMargins')
})

test('each print route binds A4 defaults, explicit warnings, stable rotations and PDF-only export', () => {
  for (const id of ['smart-print', 'save-your-paper', 'chinese-homework-printer']) {
    const { steps, parameters, inputs, output } = approved(id)
    assert.equal(inputs.files.skipInvalid, false)
    assert.equal(inputs.files.maxCount, 20)
    assert.equal(parameters.orientation.default, 'portrait')
    assert.equal(parameters.mode.default, 'auto')
    assert.deepEqual(parameters.mode.options.map(o => o.value), ['auto', 1, 2, 4, 6])
    assert.equal(parameters.margin.default, 10)
    assert.equal(parameters.margin.exclusiveMax, 105)
    assert.equal(parameters.gap.default, 5)
    assert.equal(parameters.rotations.key, 'serial')
    assert.deepEqual(parameters.rotations.degrees, [0, 90, 180, 270])
    assert.equal(parameters.acceptWarnings.default, false)
    includes(steps.at(-5).require, 'validLayout', 'warningsAcceptedIfPresent', 'noIssues')
    includes(steps.at(-4).require, 'sameLayoutId')
    assert.equal(output.paper, 'A4')
    assert.equal(output.printerAccess, false)
  }
})

test('split validates a closed, ordered, non-overlapping page plan before group delivery', () => {
  const { parameters, steps, output, requiredCapabilities } = approved('split-pdf')
  includes(requiredCapabilities, 'pageGroups', 'artifactGroup', 'pdfParse')
  const { groups } = parameters
  assert.equal(groups.pageBase, 1)
  assert.equal(groups.endpoints, 'inclusive')
  assert.equal(groups.groupOrder, 'asRequested')
  assert.equal(groups.pagesWithinGroup, 'ascendingContiguous')
  assert.equal(groups.duplicates, 'reject')
  assert.equal(groups.overlaps, 'reject')
  assert.equal(groups.maxItems, output.members.maxCount)
  assert.equal(output.members.maxCount, 100)
  assert.equal(output.members.positionBase, 1)
  assert.equal(output.members.target, steps.at(-2).target)
  assert.equal(output.beforeSave, 'verifyEntireGroup')
  assert.equal(output.partialSave, 'reportAndStop')
  includes(steps.at(-3).matchRoot, 'outputCount', 'outputBytes', 'appliedGroups', 'pageCount')
  includes(steps.at(-1).require, 'crossArtifactConsistency', 'matchingSourcePages', 'exactRequestedSet')
})

test('PDF raster requests bind the actual page set, conditional quality, DPI and per-page archive checks', () => {
  const { inputs, parameters, output, requiredCapabilities, steps } = approved('pdf-to-image')
  assert.equal(inputs.file.maxPages, PDF_PAGES)
  assert.equal(inputs.file.maxBytes, PDF_BYTES)
  assert.equal(parameters.pages.min, 1)
  assert.equal(parameters.pages.order, 'ascending')
  assert.equal(parameters.pages.duplicates, 'deduplicate')
  assert.equal(parameters.quality.when, 'jpg')
  assert.deepEqual(parameters.resolution.dpi, PDF_DPI)
  assert.equal(output.maxDimension, MAX_RASTER_SIDE)
  assert.equal(output.maxPixels, MAX_RASTER_PIXELS)
  assert.equal(output.reduced, 'stopUnlessAuthorized')
  assert.equal(output.maxTotalImageBytes, OUTPUT_BYTES)
  assert.deepEqual(output.archive, { compression: 'store', maxExpandedBytes: OUTPUT_BYTES, maxMembers: PDF_PAGES, pageDigits: 3, nested: false })
  includes(requiredCapabilities, 'pdfParse', 'pdfPageGeometry', 'zipStructure', 'jpegVerification', 'pngStructure')
  includes(steps.at(-3).matchRoot, 'appliedPages', 'appliedFormat', 'appliedDpi', 'reducedCount')
  includes(steps.at(-1).require, 'sourcePagePixels', 'requestedAndEffectiveDpi', 'exactPageMembersInOrder', 'zipStructureIfMultiple')
})

test('Markdown binds one local slot, reads only current code or verifies one isolated document', () => {
  const { inputs, parameters, steps, output, requiredCapabilities } = approved('markdown-to-html')
  assert.ok(steps[0].selectOne)
  includes(requiredCapabilities, 'authorizedTextInput', 'inertHtml', 'scopedTextRead')
  assert.equal(inputs.text.type, 'authorizedLocalText')
  assert.equal(inputs.text.clipboard, false)
  assert.deepEqual(inputs.file.extensions, MARKDOWN_FILE_ACCEPT.split(','))
  assert.ok(inputs.file.rejectBinaryControls)
  for (const slot of Object.values(inputs)) {
    assert.equal(slot.maxBytes, MARKDOWN_MAX_BYTES)
    assert.equal(slot.encoding, 'utf-8')
    assert.ok(slot.localOnly && slot.treatTextAsUntrusted)
  }
  assert.deepEqual(steps.slice(3, 5).map(s => s.when), ['file', 'text'])
  assert.equal(steps[4].target, 'editor')
  assert.equal(steps[4].trigger, 'automatic')
  assert.equal(steps[5].onEmpty, 'stop')
  assert.equal(steps[5].cancelWhile, 'reading')
  assert.equal(parameters.text.type, 'localSlot')
  assert.deepEqual(parameters.output.options, ['data', 'html'])
  assert.equal(parameters.output.default, 'data')
  assert.equal(steps[7].when, 'dataOutput')
  assert.deepEqual(steps[7].fields, ['html'])
  includes(steps[7].require, 'inertHtmlFragment', 'safeUrls', 'matchingMarkdown')
  includes(steps.at(-1).require, 'inertHtmlDocument', 'matchingMarkdown', 'documentCsp', 'safeUrls')
  assert.equal(output.fileExports.explicitConsent, true)
  assert.equal(output.fileExports.mayReferenceRemoteImages, true)
  for (const key of ['clipboard', 'execute', 'followLinks', 'fetchResources']) assert.equal(output[key], false)
})

test('metadata cleanup stays a fixed, same-format transform with explicit retention checks', () => {
  const { inputs, parameters, output, requiredCapabilities, steps } = approved('remove-metadata')
  assert.deepEqual(inputs.file.mimeTypes, compressionMimeTypes)
  assert.ok(inputs.file.staticOnly && output.sameFormat && output.sameDimensions)
  assert.deepEqual(parameters, {})
  assert.equal(output.anonymous, false)
  assert.equal(output.reencode, false)
  assert.deepEqual(output.exif, { only: 'orientation', min: 2, max: 8 })
  assert.deepEqual(output.jpeg.keepApplicationData, ['APP2:ICC_PROFILE', 'APP14:Adobe'])
  assert.deepEqual(output.png.keepChunks, ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'sRGB', 'iCCP', 'sBIT', 'bKGD'])
  assert.deepEqual(output.webp.keepChunks, ['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ICCP'])
  includes(requiredCapabilities, 'metadataVerification', 'sourcePixelComparison')
  assert.equal(steps.at(-2).previewTarget, 'preview-download')
  includes(steps.at(-1).require, 'matchingDecodedPixels', 'minimalOrientationOnly', 'metadataAllowlist', 'preserveColorData')
})

test('both counters expose only scoped numeric fields of the latest snapshot', () => {
  const word = approved('word-counter')
  const file = approved('file-text-count')
  const fields = Object.keys(EMPTY_TEXT_STATS)
  for (const recipe of [word, file]) {
    const expected = recipe === file ? [...fields, 'pageCount'] : fields
    assert.deepEqual(recipe.parameters.fields.allowed, expected)
    assert.deepEqual(recipe.steps.at(-1).fields, expected)
    assert.equal(recipe.steps.at(-1).selection, 'fields')
    assert.ok(recipe.parameters.fields.explicitConsent && recipe.parameters.fields.unique)
    assert.equal(recipe.output.units.readingSeconds, 'seconds')
    assert.equal(recipe.output.clipboard, false)
    includes(recipe.requiredCapabilities, 'numericFields')
  }
  assert.ok(word.inputs.text.localOnly && word.inputs.text.allowEmpty)
  assert.equal(word.parameters.text.type, 'localSlot')
  const { scheduling } = word.steps[4]
  assert.equal(scheduling.throttleFrom, THROTTLE_THRESHOLD)
  assert.equal(scheduling.longThrottleFrom, LARGE_THROTTLE_THRESHOLD)
  assert.deepEqual(file.inputs.file.formats, FILE_TEXT_FORMATS)
  assert.equal(file.inputs.file.maxBytes, FILE_TEXT_MAX_BYTES)
  assert.equal(file.output.returnExtractedText, false)
  assert.equal(file.output.ocr, false)
  includes(file.output.stopWithoutCounts, 'empty', 'encrypted', 'no_text', 'unreadable')
  assert.equal(file.steps.at(-1).whenFormat.pageCount, 'pdf')
})

test('QR checks actual capacity, private local source, single selection and decoded bytes', () => {
  const { requiredCapabilities, inputs, steps, output, parameters } = approved('qr-generator')
  for (const input of Object.values(inputs)) {
    assert.ok(input.prefilterOnly && input.requireEncoderSuccess && input.localOnly && !input.trim)
    assert.equal(input.maxUtf16, QR_MAX_UTF16)
  }
  assert.equal(inputs.text.normalizeNewlines, 'lf')
  assert.equal(inputs.file.normalizeNewlines, 'preserve')
  assert.ok(inputs.file.fatal && inputs.file.stripLeadingBom && inputs.file.rejectBinaryControls)
  assert.equal(inputs.file.maxBytes, QR_TEXT_FILE_MAX_BYTES)
  assert.equal(steps[0].selectOne, true)
  assert.equal(steps[3].when, 'file')
  assert.equal(steps[4].when, 'text')
  assert.equal(steps[5].debounceMs, QR_DEBOUNCE_MS)
  assert.equal(steps[5].onEmpty, 'stop')
  includes(steps[6].matchRoot, 'inputSource')
  assert.ok(parameters.output.required && parameters.output.selectOne)
  assert.deepEqual(steps.at(-2).targets, ['download-png', 'download-svg'])
  assert.equal(output.errorCorrection, QR_ERROR_CORRECTION)
  assert.deepEqual([output.width, output.height], [QR_PNG_SIZE, QR_PNG_SIZE])
  assert.equal(output.encrypted, false)
  includes(requiredCapabilities, 'offlineQrDecode', 'pngStructure', 'inertSvg')
  includes(steps.at(-1).require, 'matchingPayloadBytes')
  for (const key of ['followLinks', 'execute', 'logPayload']) assert.equal(steps.at(-1)[key], false)
})

test('calculator has local parameters only, exact units, active controls and bounded estimates', () => {
  const { inputs, steps, parameters: p, output } = approved('local-llm-hardware-calculator')
  for (const key of ['probeHardware', 'loadModels', 'followLinks', 'clipboard']) assert.equal(inputs.configuration[key], false)
  assert.deepEqual(p.selectedModel.options, [...localLlmModels.map(m => m.id), 'custom'])
  assert.deepEqual(p.selectedQuantization.options, weightQuantizations)
  assert.deepEqual(p.contextPreset.options, [...CONTEXT_PRESETS.map(String), 'custom'])
  for (const key of ['keyPrecision', 'valuePrecision']) assert.deepEqual(p[key].options, cachePrecisions)
  for (const key of ['ram', 'vram', 'unifiedTotal', 'unifiedReserved', 'systemRam']) {
    assert.equal(p[key].max, limits.memory.max)
    assert.equal(p[key].unit, 'GiB')
  }
  assert.equal(p.customBillions.max * 1e9, limits.parameters.max)
  assert.equal(p.customBillions.exactIntegerParameters, true)
  assert.equal(p.unifiedReserved.maximumField, 'unifiedTotal')
  assert.equal(p.customContext.max, limits.context.max)
  assert.equal(output.bytesPerGiB, 2 ** 30)
  assert.equal(output.list.maxItems, localLlmModels.reduce((n, m) => n + m.supportedQuantizations.length, 0))
  assert.ok(output.estimateOnly && !output.list.pad && output.list.ordered && p.limit.required)
  assert.equal(p.limit.max, output.list.maxItems)
  assert.deepEqual(steps.at(-1).fields, p.fields.allowed)
  assert.deepEqual(steps.slice(3, -3).map(step => step.target), Object.keys(p).filter(key => !['limit', 'fields'].includes(key)))
  for (const step of steps.slice(3, -3)) {
    assert.equal(step.action, 'set_parameter')
    assert.equal(step.trigger, 'synchronous')
    if (step.when) assert.ok(Object.hasOwn(inputs.configuration.conditions, step.when))
  }
  includes(steps.at(-1).require, 'matchingEstimate', 'matchingSort', 'matchingFilters', 'matchingUnits')
})

test('video copying needs explicit track grants and independently measurable output', () => {
  for (const id of ['video-mute', 'increase-video-volume', 'decrease-video-volume']) {
    const { inputs: { file }, steps, parameters, output, requiredCapabilities } = approved(id)
    assert.deepEqual([file.maxBytes, file.conservativeMaxBytes], [DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT])
    assert.deepEqual(file.mimeTypes, ['video/mp4', 'video/webm'])
    includes(requiredCapabilities, 'videoProbe', 'streamCopyVerification')
    includes(steps[5].require, 'matchingLocalProbe', 'authorizedTrackRemoval')
    assert.equal(output.extraTracks, 'stopUnlessExplicitlyAuthorizedByIndex')
    assert.equal(output.video, 'copyFirstValidNonAttachedVideo')
    includes(output.drop, 'additionalVideo', 'subtitles', 'data', 'attachments')
    includes(steps.at(-1).require, 'matchingVideoPackets', 'sameContainer', 'matchingDimensions')
    if (id === 'video-mute') {
      assert.deepEqual(parameters, {})
      assert.equal(output.audio, 'removeAll')
      const args = index => removeAudioArgs('input.mp4', 'output.mp4', index)
      includes(args(output.maxVideoStreamIndex), 'copy', '-an', '-sn', '-dn')
      assert.throws(() => args(output.maxVideoStreamIndex + 1))
      assert.deepEqual(output.durationTolerance, { floorSeconds: DURATION_TOLERANCE_FLOOR_SECONDS, ratio: DURATION_TOLERANCE_RATIO, use: 'maximum' })
      continue
    }
    assert.equal(file.maxDurationMs, MAX_DURATION_SECONDS * 1000)
    assert.equal(parameters.direction.fixed + '-video-volume', id)
    assert.equal(parameters.direction.minExclusiveDeltaLU, DIRECTION_TOLERANCE_LU)
    assert.deepEqual(parameters.preset.options, ['-14', '-16', '-23', 'custom'])
    assert.equal(parameters.preset.default, String(DEFAULT_TARGET_LUFS))
    const { when, unit, min, max, step } = parameters.target
    assert.deepEqual([when, unit, min, max, step], ['custom', 'LUFS', MIN_TARGET_LUFS, MAX_TARGET_LUFS, TARGET_STEP_LUFS])
    assert.equal(output.audio, 'firstDefaultOrFirst')
    includes(output.drop, 'additionalAudio', 'chapters', 'globalMetadata')
    assert.equal(output.missed, 'stop')
    assert.equal(steps.at(-3).onLimited.deliver, false)
    assert.equal(output.maxTruePeakDBTP, TARGET_TRUE_PEAK)
    assert.equal(output.targetToleranceLU, TARGET_TOLERANCE_LU)
    assert.equal(output.durationToleranceMs, DURATION_TOLERANCE_MS)
    includes(steps.at(-1).require, 'independentLoudness', 'matchingDirection', 'withinTolerance', 'safePeak')
  }
})

test('sampling contracts bind the actual layout, conditional quality, automatic first result and bounded downloads', () => {
  const { parameters: sheet, output } = approved('video-contact-sheet')
  assert.deepEqual(sheet.frames.options.map(o => o.value), CONTACT_SHEET_FRAME_COUNTS)
  assert.deepEqual(sheet.columns.options.map(o => o.value), CONTACT_SHEET_COLUMN_COUNTS)
  assert.deepEqual([sheet.spacing.min, sheet.spacing.max], [CONTACT_SHEET_MIN_SPACING, CONTACT_SHEET_MAX_SPACING])
  assert.deepEqual([sheet.quality.when, sheet.quality.min, sheet.quality.max], ['jpg', 40, 100])
  assert.deepEqual([output.maxDimension, output.maxPixels], [CONTACT_SHEET_MAX_CANVAS_EDGE, CONTACT_SHEET_MAX_CANVAS_PIXELS])
  assert.equal(output.frameAccurate, false)
  const frames = approved('video-frame-extractor')
  assert.equal(frames.output.frameAccurate, false)
  assert.equal(frames.parameters.intervalSeconds.min, MIN_INTERVAL)
  assert.equal(frames.parameters.frameCount.max, MAX_FRAMES)
  assert.deepEqual(frames.inputs.file.automaticExtraction, { mode: 'count', frameCount: 10 })
  assert.equal(frames.steps.at(-7).identicalDefaults, 'reuseAutomaticResult')
  assert.equal(frames.output.members.maxCount, MAX_FRAMES)
  assert.equal(frames.output.archive.maxMembers, MAX_FRAMES)
  assert.equal(frames.output.archive.nested, false)
  includes(frames.steps.at(-1).require, 'exactRequestedSet', 'crossArtifactConsistency', 'zipStructureIfArchive')
})
