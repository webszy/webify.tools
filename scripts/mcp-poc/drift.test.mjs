import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { agentContractVersion } from '../../app/agent/contract.ts'
import { agentPageUrl, getExecutionRecipe } from '../../app/agent/recipe.ts'
import { agentRegistry } from '../../app/agent/registry.ts'
import { defaultLocale, supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { compressionMimeTypes, compressionQuality } from '../../app/processing/image-compression/constraints.ts'
import { canvasLimits, transformEncoderQuality } from '../../app/processing/image-transform/constraints.ts'
import { minimumMergeFiles } from '../../app/processing/merge-pdf/constraints.ts'
import { DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT } from '../../app/processing/video-mute/byte-limits.ts'
import { preciseTrimOutput, trimSourceLimits } from '../../app/processing/video-trimmer/constraints.ts'
import { MAX_TIME_MS } from '../../app/processing/video-trimmer/range.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'

// Strict wire validation compares against the template. Audit the template itself
// independently, even when someone updates the JSON example at the same time.
const v1 = ['check_permissions', 'navigate', 'wait_for', 'select_files', 'set_parameter', 'verify', 'click', 'download', 'verify_file']
const actions = { 1: v1, 2: [...v1, 'confirm_order', 'read_result'] }

function includes(actual, ...required) {
  for (const key of required) assert.ok(actual.includes(key), 'missing ' + key)
}

function audit({ schemaVersion, inputs, steps, requiredCapabilities, output, stopOn, onStop }) {
  const names = steps.map(step => step.action)
  for (const step of steps) {
    includes(actions[schemaVersion], step.action)
    if (['navigate', 'wait_for', 'confirm_order', 'download'].includes(step.action)) {
      assert.ok(Number.isSafeInteger(step.timeoutMs) && step.timeoutMs > 0)
    }
  }
  const data = output.type === 'local-data'
  const many = Boolean(inputs.files)
  const input = many ? 'files' : 'file'
  assert.deepEqual(Object.keys(inputs), [input])
  assert.equal(inputs[input].type, many ? 'authorizedLocalFileList' : 'authorizedLocalFile')
  if (many) {
    assert.equal(inputs.files.ordered, true)
    assert.equal(inputs.files.expandDirectories, false)
    includes(names, 'confirm_order')
  } else assert.equal(inputs.file.count, 1)
  includes(requiredCapabilities, 'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes')
  assert.deepEqual(names.slice(0, 4), ['check_permissions', 'navigate', 'wait_for', 'select_files'])
  assert.equal(steps[0].input, input)
  assert.equal(steps[0].output, data ? 'requestedFieldsOnly' : 'separateDirectory')
  assert.equal(steps[1].redirects, false)
  assert.equal(steps[2].state, 'idle')
  includes(steps[2].require, 'uniqueRoot', 'knownVersion', 'agentMode', 'noResult')
  includes(steps[2].remember, 'workspace', 'inputRevision', 'executionId')
  assert.equal(steps[3].input, input)
  assert.equal(names.filter(name => name === 'select_files').length, 1)
  if (!data) {
    assert.equal(steps[4].state, 'ready')
    includes(steps[4].require, 'nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult')
  }
  const end = data ? -3 : -4
  const [wait, verify, deliver, file] = steps.slice(end)
  assert.deepEqual(names.slice(end), data ? ['wait_for', 'verify', 'read_result'] : ['wait_for', 'verify', 'download', 'verify_file'])
  assert.equal(wait.state, 'completed')
  includes(wait.require, data ? 'nextInputRevision' : 'sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision')
  includes(verify.matchRoot, 'inputRevision', 'executionId', 'outcome')
  assert.equal(deliver.recheckCurrentResult, true)
  assert.equal(names.filter(name => name === 'click').length, data ? 0 : 1)
  assert.equal(names.filter(name => name === 'download').length, data ? 0 : 1)
  if (data) {
    assert.equal(steps[3].trigger, 'automatic')
    assert.ok(output.requestedFieldsOnly && deliver.textOnly && deliver.snapshots === false)
  } else {
    assert.equal(output.type, schemaVersion === '1' ? 'file' : 'local-file')
    assert.equal(output.overwrite, false)
    includes(requiredCapabilities, 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack')
    const submit = steps.at(end - 1)
    assert.equal(submit.action, 'click')
    assert.equal(submit.count, 1)
    includes(submit.require, 'sameInputRevision', 'sameExecutionId')
    assert.equal(deliver.listenBeforeClick, true)
    assert.equal(deliver.count, 1)
    includes(file.require, 'downloadCompleted', 'exclusiveSave', 'diskReadBack', many ? 'sourcesIntact' : 'sourceIntact')
    if (requiredCapabilities.includes('imageDecode')) includes(file.require, 'decodedDimensions')
    if (requiredCapabilities.includes('pdfParse')) includes(file.require, 'parsedPdf', 'sumOfPages', 'everyPageInRequestedOrder')
    if (requiredCapabilities.includes('videoDecode')) includes(file.require, 'decodedAudioVideo', 'matchingTracks', 'matchingDuration', 'matchingSourceRange')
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
