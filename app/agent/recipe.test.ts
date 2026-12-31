import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { supportedLocales } from '../config/locales'
import { tools } from '../data/tools'
import { compressionMimeTypes, compressionQuality } from '../processing/image-compression/constraints'
import { buildLocalePath } from '../utils/locale'
import { agentContractVersion } from './contract'
import { resolveAgentMode } from './mode'
import { getExecutionRecipe, resolveQuality, validateExecutionRecipe } from './recipe'
import { registeredTools, registration } from './registry'
import { compressImageMetadata as metadata } from './tools/compress-image'

function lookup(locale = 'en') {
  const result = getExecutionRecipe(metadata.toolId, locale)
  assert.ok(result.ok)
  assert.equal(result.recipe.toolId, 'compress-image')
  return result.recipe
}

test('lookup binds a single local tool to the canonical Agent Mode URL in each locale', () => {
  const tool = tools.find(item => item.id === metadata.toolId)
  assert.ok(tool?.localOnly && tool.status === 'ready')
  assert.equal(metadata.compatibility.localAgentMode, 'implemented')
  for (const { code } of supportedLocales) {
    const recipe = lookup(code)
    assert.equal(recipe.toolId, tool.id)
    assert.equal(recipe.executionMode, 'local-browser')
    assert.equal(recipe.page.locale, code)
    assert.equal(recipe.page.path, buildLocalePath(code, tool.url))
    assert.equal(recipe.page.mode, 'agent')
    const url = new URL(recipe.page.path, 'https://webify.tools')
    url.searchParams.set('mode', recipe.page.mode)
    assert.equal(resolveAgentMode(url), 'agent')
    const serialized = JSON.stringify(recipe)
    assert.deepEqual(validateExecutionRecipe(JSON.parse(serialized)), { ok: true, recipe })
  }
  for (const id of [...tools.map(item => item.id), '', 'missing', '__proto__']) {
    if (!registration(id)) assert.deepEqual(getExecutionRecipe(id, 'en'), { ok: false, error: 'unsupported_tool' }, id)
  }
  for (const code of ['', 'fr', 'en?mode=agent', '../en', '//example.invalid']) {
    assert.deepEqual(getExecutionRecipe(tool.id, code), { ok: false, error: 'unsupported_locale' })
  }
})

test('recipe and published JSON example agree with the reviewed v1 execution contract', async () => {
  const recipe = lookup()
  assert.equal(recipe.schemaVersion, '1')
  assert.equal(recipe.recipeVersion, '1.0.0')
  assert.equal(recipe.contractVersion, agentContractVersion)
  assert.deepEqual(recipe.page.locales, supportedLocales.map(item => item.code))
  assert.deepEqual(recipe.requiredCapabilities, metadata.requiredHostCapabilities)
  assert.deepEqual(recipe.inputs.file, { type: 'authorizedLocalFile', ...metadata.input })
  assert.deepEqual(recipe.inputs.file.mimeTypes, compressionMimeTypes)
  assert.deepEqual(recipe.parameters, metadata.parameters)
  assert.deepEqual(recipe.output, { ...metadata.output, overwrite: false })
  assert.deepEqual(recipe.steps.map(step => step.action), [
    'check_permissions', 'navigate', 'wait_for', 'select_files', 'wait_for', 'set_parameter',
    'verify', 'click', 'wait_for', 'verify', 'download', 'verify_file',
  ])
  const example = await readFile(new URL('../../docs/mcp/compress-image.recipe.json', import.meta.url), 'utf8')
  assert.deepEqual(JSON.parse(example), recipe)
})

test('mutating returned data cannot grant capabilities or change the reviewed definition', () => {
  const recipe = lookup()
  const original = structuredClone(recipe)
  const result = validateExecutionRecipe(Object.fromEntries(Object.entries(recipe).reverse()))
  assert.ok(result.ok)
  Reflect.set(recipe.parameters.quality, 'max', compressionQuality.max + 1)
  Reflect.set(recipe.requiredCapabilities, 0, 'unknown')
  assert.deepEqual(result.recipe, original)
  assert.equal(result.recipe.toolId, 'compress-image')
  Reflect.set(result.recipe.output.outcomes, 0, 'unknown')
  assert.deepEqual(lookup(), original)
  assert.deepEqual(metadata.parameters, original.parameters)
  assert.deepEqual(metadata.requiredHostCapabilities, original.requiredCapabilities)
})

test('schema, recipe and contract versions are independently required', () => {
  const recipe = lookup()
  for (const [key, value, error] of [
    ['schemaVersion', '2', 'unsupported_schema_version'],
    ['recipeVersion', '0.2.0-poc', 'unsupported_recipe_version'],
    ['recipeVersion', '1.0.1', 'unsupported_recipe_version'],
    ['contractVersion', '2', 'contract_version_mismatch'],
  ] as const) {
    assert.deepEqual(validateExecutionRecipe({ ...recipe, [key]: value }), { ok: false, error })
  }
})

test('runtime validation rejects missing and extra keys, coercion and untrusted resources', () => {
  const recipe = lookup()
  for (const key of Object.keys(recipe)) {
    const incomplete = Object.fromEntries(Object.entries(recipe).filter(([name]) => name !== key))
    assert.equal(validateExecutionRecipe(incomplete).ok, false, key)
  }
  for (const invalid of [
    null, false, [], JSON.stringify(recipe), { ...recipe, schemaVersion: 1 },
    { ...recipe, toolId: 'resize-image' }, { ...recipe, executionMode: 'remote' },
    { ...recipe, $ref: 'https://example.invalid/schema.json' },
    { ...recipe, code: 'javascript:alert(1)' },
    { ...recipe, page: { ...recipe.page, origin: 'https://example.invalid' } },
    { ...recipe, inputs: { ...recipe.inputs, second: recipe.inputs.file } },
    { ...recipe, requiredCapabilities: recipe.requiredCapabilities.slice(1) },
    { ...recipe, parameters: { ...recipe.parameters, quality: { ...recipe.parameters.quality, max: compressionQuality.max + 1 } } },
    { ...recipe, output: { ...recipe.output, overwrite: true } },
    { ...recipe, stopOn: [] }, { ...recipe, onStop: { ...recipe.onStop, retry: true } },
  ]) assert.equal(validateExecutionRecipe(invalid).ok, false)
  for (const path of ['//example.invalid', 'https://example.invalid/', 'file:///tmp/input', '/en/image-tools/resize-image', recipe.page.path + '?mode=agent']) {
    assert.equal(validateExecutionRecipe({ ...recipe, page: { ...recipe.page, path } }).ok, false, path)
  }
})

test('non-JSON data, sparse arrays and cycles are rejected without invoking accessors', () => {
  const recipe = lookup()
  const cycle = { ...recipe }
  Reflect.set(cycle, 'page', cycle)
  const steps = [...recipe.steps]
  Reflect.deleteProperty(steps, 1)
  const getter = Object.defineProperty({ ...recipe }, 'page', { get: () => assert.fail('getter ran') })
  for (const candidate of [cycle, getter, { ...recipe, steps }, { ...recipe, [Symbol('extra')]: true }]) {
    assert.equal(validateExecutionRecipe(candidate).ok, false)
  }
})

test('closed actions reject instructions, arbitrary conditions, unsafe waits and weakened delivery checks', () => {
  const recipe = lookup()
  const { steps } = recipe
  const invalidSteps = (candidate: unknown) => assert.equal(validateExecutionRecipe({ ...recipe, steps: candidate }).ok, false)
  for (const [index, patch] of [
    [0, { action: 'shell', command: 'echo test' }],
    [1, { action: 'fetch', url: 'https://example.invalid/' }], [1, { redirects: true }],
    [2, { timeoutMs: 0 }], [2, { timeoutMs: Infinity }], [2, { timeoutMs: Number.MAX_SAFE_INTEGER }],
    [3, { target: 'input[type=file]' }], [3, { path: '/tmp/input.jpg' }], [3, { input: 'second' }],
    [5, { whenMime: ['image/png'] }], [5, { when: 'true' }], [5, { action: 'evaluate', script: 'alert(1)' }],
    [7, { count: 2 }], [8, { state: 'ready' }], [8, { next: 0 }],
    [9, { targets: ['download'] }], [10, { listenBeforeClick: false }], [11, { require: steps[11].require.slice(1) }],
  ] as const) {
    invalidSteps(steps.map((step, i) => i === index ? { ...step, ...patch } : step))
  }
  for (let index = 0; index < steps.length; index++) invalidSteps(steps.filter((_, i) => i !== index))
  invalidSteps([...steps, ...steps])
  invalidSteps([...steps].reverse())
})

test('quality uses real codec limits and never coerces or silently drops caller values', () => {
  const { min, max, step, default: fallback } = compressionQuality
  for (const mime of compressionMimeTypes) {
    if (mime === 'image/png') {
      assert.deepEqual(resolveQuality(mime), { ok: true, value: undefined })
      assert.deepEqual(resolveQuality(mime, fallback), { ok: false, error: 'quality_not_applicable' })
      continue
    }
    assert.deepEqual(resolveQuality(mime), { ok: true, value: fallback })
    for (const value of [min, max, fallback]) assert.deepEqual(resolveQuality(mime, value), { ok: true, value })
    for (const value of [min - step, max + step, min + step / 2, NaN, Infinity, String(fallback), null, false, [fallback]]) {
      assert.deepEqual(resolveQuality(mime, value), { ok: false, error: 'parameter_mismatch' })
    }
  }
  assert.deepEqual(resolveQuality('image/gif'), { ok: false, error: 'invalid_input' })
})

test('extended recipes bind each ordered program and explicitly reject unsupported host versions', async () => {
  assert.equal(validateExecutionRecipe(lookup(), ['1']).ok, true)
  for (const { entry: { toolId: id, schemaVersion } } of registeredTools) {
    if (schemaVersion === '1') continue
    const found = getExecutionRecipe(id, 'en')
    assert.ok(found.ok)
    const { recipe } = found
    const example = await readFile(new URL('../../docs/mcp/' + id + '.recipe.json', import.meta.url), 'utf8')
    assert.deepEqual(JSON.parse(example), recipe)
    assert.equal(recipe.schemaVersion, schemaVersion)
    assert.equal(recipe.recipeVersion, '1.0.0')
    assert.equal(recipe.contractVersion, '1')
    assert.deepEqual(validateExecutionRecipe(recipe, ['1']), { ok: false, error: 'unsupported_schema_version' })
    assert.deepEqual(validateExecutionRecipe({ ...recipe, schemaVersion: '1' }), { ok: false, error: 'unsupported_schema_version' })
    // Check the host support boundary and every possible downgrade separately.
    const previous = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].slice(0, Number(schemaVersion) - 1)
    assert.deepEqual(validateExecutionRecipe(recipe, previous), { ok: false, error: 'unsupported_schema_version' })
    for (const older of previous) {
      assert.deepEqual(validateExecutionRecipe({ ...recipe, schemaVersion: older }), { ok: false, error: 'unsupported_schema_version' })
    }
    assert.deepEqual(validateExecutionRecipe(JSON.parse(JSON.stringify(recipe)), [schemaVersion]), found)
    for (const change of [
      { page: { ...recipe.page, path: '/en/image-tools/compress-image' } },
      { inputs: { ...recipe.inputs, path: '/private' } },
      { parameters: { ...recipe.parameters, command: 'unsafe' } },
      { requiredCapabilities: recipe.requiredCapabilities.slice(1) },
      { steps: recipe.steps.slice(1) }, { steps: [...recipe.steps].reverse() },
      { steps: recipe.steps.map(step => step.action === 'navigate' ? { ...step, redirects: true } : step) },
      { steps: recipe.steps.map(step => step.action === 'wait_for' ? { ...step, timeoutMs: 0 } : step) },
      { steps: recipe.steps.map(step => step.action === 'verify' ? { action: 'evaluate' } : step) },
      { output: { ...recipe.output, overwrite: true } }, { onStop: { ...recipe.onStop, retry: true } },
    ]) assert.equal(validateExecutionRecipe({ ...recipe, ...change }).ok, false, id)
  }
})

test('schemas 2–10 reject changes to tool-specific business and privacy constraints', () => {
  for (const [id, from, to] of [
    ['heic-to-jpg', '"firstDecoderImage"', '"primaryImage"'],
    ['heic-to-jpg', '"allImages":false', '"allImages":true'],
    ['heic-to-jpg', '"matchingOrientedSourcePixels"', '"matchingDimensions"'],
    ['heic-to-jpg', '"heifDecodeVerification"', '"imageDecode"'],
    ['heic-to-jpg', '"previewOnly":"image/png"', '"previewOnly":"image/jpeg"'],
    ['heic-to-jpg', '"whiteBackground"', '"preserve"'],
    ['compress-image-with-pngdeer', '"apngFrames"', '"imageDecode"'],
    ['compress-image-with-pngdeer', '"matchingDefaultImage"', '"ignorePoster"'],
    ['compress-image-with-pngdeer', '"matchingLoopCount"', '"ignoreLoop"'],
    ['compress-image-with-pngdeer', '"equivalentFrameDurations"', '"sameTotalDuration"'],
    ['compress-image-with-pngdeer', '"matchingOrderedCompositedFramesAndAlpha"', '"firstFrameOnly"'],
    ['compress-image-with-pngdeer', '"widthTimesHeightTimesFrameCount"', '"widthTimesHeight"'],
    ['compress-image-with-pngdeer', '"matchingOrientation"', '"matchingDimensions"'],
    ['compress-image-with-pngdeer', '"byteIdenticalOriginal"', '"sameSize"'],
    ['compress-image-with-pngdeer', '"automaticLossy"', '"lossless"'],
    ['local-llm-hardware-calculator', '"probeHardware":false', '"probeHardware":true'],
    ['local-llm-hardware-calculator', '"estimateOnly":true', '"estimateOnly":false'],
    ['local-llm-hardware-calculator', '"GiB"', '"GB"'],
    ['local-llm-hardware-calculator', '"orderedPrefix"', '"all"'],
    ['qr-generator', '"logPayload":false', '"logPayload":true'],
    ['qr-generator', '"offlineQrDecode"', '"fileExists"'],
    ['qr-generator', '"prefilterOnly":true', '"prefilterOnly":false'],
    ['word-counter', '"latestAuthorizedRevision"', '"previousRevision"'],
    ['word-counter', '"data-agent-value"', '"innerText"'],
    ['file-text-count', '"returnExtractedText":false', '"returnExtractedText":true'],
    ['file-text-count', '"no_text"', '"zeroWords"'],
    ['remove-metadata', '"metadataVerification"', '"imageDecode"'],
    ['remove-metadata', '"preserveEncodedImage"', '"reencode"'],
    ['remove-metadata', '"anonymous":false', '"anonymous":true'],
    ['markdown-to-html', '"authorizedLocalText"', '"remoteText"'],
    ['markdown-to-html', '"data-agent-field"', '"innerHTML"'],
    ['markdown-to-html', '"fetchResources":false', '"fetchResources":true'],
    ['markdown-to-html', '"inertHtmlDocument"', '"fileExists"'],
    ['split-pdf', '"ascendingContiguous"', '"arbitrary"'],
    ['split-pdf', '"verifyEntireGroup"', '"saveFirst"'],
    ['pdf-to-image', '"zipStructure"', '"fileExists"'],
    ['pdf-to-image', '"decodedDimensions"', '"assumeDpi"'],
    ['smart-print', '"printerAccess":false', '"printerAccess":true'],
    ['save-your-paper', '"warningsAcceptedIfPresent"', '"continue"'],
    ['chinese-homework-printer', '"serial"', '"index"'],
    ['image-to-pdf', '"skipInvalid":false', '"skipInvalid":true'],
    ['image-to-pdf', '"oneImagePerPage"', '"fileExists"'],
    ['sprite-normal-map-generator', '"step":0.05', '"step":0.01'],
    ['sprite-normal-map-generator', '"requestedMember"', '"all"'],
    ['sprite-normal-map-generator', '"crossArtifactConsistency"', '"fileExists"'],
    ['favicon-generator', '"maxLength":120', '"maxLength":121'],
    ['favicon-generator', '"maxCompressionRatio":1', '"maxCompressionRatio":1000'],
    ['favicon-generator', '"execute":false', '"execute":true'],
    ['svg-optimizer', '"inertSvg"', '"imageDecode"'],
    ['svg-optimizer', '"followLinks":false', '"followLinks":true'],
    ['svg-optimizer', '"signedByteSavings"', '"assumeSmaller"'],
    ['resize-image', '"onConflict":"stop"', '"onConflict":"ignore"'],
    ['convert-image', '"whiteBackground"', '"preserve"'],
    ['convert-image', '"image/webp"', '"image/gif"'],
    ['merge-pdf', '"ordered":true', '"ordered":false'],
    ['merge-pdf', '"encrypted":false', '"encrypted":true'],
    ['merge-pdf', '"expandDirectories":false', '"expandDirectories":true'],
    ['merge-pdf', '"everyPageInRequestedOrder"', '"pageCount"'],
    ['exif-viewer', '"snapshots":false', '"snapshots":true'],
    ['exif-viewer', '"Model"', '"GPSLatitude"'],
    ['exif-viewer', '"read_result"', '"download"'],
    ['video-mute', '"stopUnlessExplicitlyAuthorizedByIndex"', '"discard"'],
    ['video-mute', '"matchingVideoPackets"', '"matchingFilename"'],
    ['video-mute', '"noServiceWorkerController"', '"anyController"'],
    ['video-contact-sheet', '"equalSliceMidpoints"', '"firstFrame"'],
    ['video-contact-sheet', '"when":"jpg"', '"when":"png"'],
    ['video-frame-extractor', '"reuseAutomaticResult"', '"alwaysSubmit"'],
    ['video-frame-extractor', '"maxFrames":100', '"maxFrames":101'],
    ['video-frame-extractor', '"allFramesAuthorized"', '"anyFrameAuthorized"'],
    ['increase-video-volume', '"fixed":"increase"', '"fixed":"decrease"'],
    ['increase-video-volume', '"missed":"stop"', '"missed":"deliver"'],
    ['decrease-video-volume', '"maxTruePeakDBTP":-1.5', '"maxTruePeakDBTP":0'],
    ['decrease-video-volume', '"independentLoudness"', '"matchingFilename"'],
    ['audio-trimmer', '"matchingRetainedAudio"', '"matchingDuration"'],
    ['audio-trimmer', '"pcm_s16le"', '"pcm_u8"'],
    ['audio-trimmer', '"cancelTarget":"cancel"', '"cancelTarget":"submit"'],
    ['video-trimmer', '"milliseconds"', '"seconds"'],
    ['video-trimmer', '"cancelTarget":"cancel"', '"cancelTarget":"submit"'],
    ['video-trimmer', '"frameAccurate":false', '"frameAccurate":true'],
    ['make-picture-black-and-white', '"generate":true', '"generate":false'],
    ['make-picture-black-and-white', '"listenBeforeClick":true', '"listenBeforeClick":false'],
    ['make-picture-black-and-white', '"when":"binary"', '"when":"grayscale"'],
    ['app-icon-alpha-remover', '"digits":[3,6]', '"digits":[3,6,8]'],
    ['app-icon-alpha-remover', '"latestExecutionId"', '"sameExecutionId"'],
    ['app-icon-alpha-remover', '"colorType":2', '"colorType":6'],
    ['compress-image-to-target-size', '"missed":"stop"', '"missed":"deliver"'],
    ['compress-image-to-target-size', '"kb":1000', '"kb":1024'],
    ['compress-image-to-target-size', '"explicitConsent":true', '"explicitConsent":false'],
    ['palette-extractor', '"clipboard":false', '"clipboard":true'],
    ['palette-extractor', '"treatTextAsUntrusted":true', '"treatTextAsUntrusted":false'],
    ['palette-extractor', '"ordered":true', '"ordered":false'],
    ['palette-extractor', '"pad":false', '"pad":true'],
    ['palette-extractor', '"when":"fileOutput"', '"when":"dataOutput"'],
    ['palette-extractor', '"selectOne":true', '"selectOne":false'],
    ['palette-extractor', '"data-agent-member"', '"innerHTML"'],
    ['palette-extractor', '"explicitConsent":true', '"explicitConsent":false'],
    ['crop-image', '"validateAfter":"allFields"', '"validateAfter":"eachInput"'],
    ['crop-image', '"origin":"topLeft"', '"origin":"viewport"'],
    ['crop-image', '"requireExactAspect":true', '"requireExactAspect":false'],
    ['crop-image', '"integerOnly":true', '"integerOnly":false'],
    ['crop-image', '"matchingOrientedSourcePixels"', '"dimensionsOnly"'],
    ['crop-image', '"generate":true', '"generate":false'],
    ['crop-image', '"lossyOutput"', '"always"'],
  ] as const) {
    const found = getExecutionRecipe(id, 'en')
    assert.ok(found.ok)
    const text = JSON.stringify(found.recipe)
    assert.ok(text.includes(from))
    assert.deepEqual(validateExecutionRecipe(JSON.parse(text.replace(from, to))), { ok: false, error: 'invalid_recipe' })
  }
})
