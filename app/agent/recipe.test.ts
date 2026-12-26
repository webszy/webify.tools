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
    if (!['compress-image', 'resize-image', 'convert-image', 'merge-pdf', 'exif-viewer', 'video-trimmer'].includes(id)) assert.deepEqual(getExecutionRecipe(id, 'en'), { ok: false, error: 'unsupported_tool' }, id)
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

test('schema 2 binds each ordered program and explicitly rejects unsupported host versions', async () => {
  assert.equal(validateExecutionRecipe(lookup(), ['1']).ok, true)
  for (const id of ['resize-image', 'convert-image', 'merge-pdf', 'exif-viewer', 'video-trimmer']) {
    const found = getExecutionRecipe(id, 'en')
    assert.ok(found.ok)
    const { recipe } = found
    const example = await readFile(new URL('../../docs/mcp/' + id + '.recipe.json', import.meta.url), 'utf8')
    assert.deepEqual(JSON.parse(example), recipe)
    assert.equal(recipe.schemaVersion, '2')
    assert.equal(recipe.recipeVersion, '1.0.0')
    assert.equal(recipe.contractVersion, '1')
    assert.deepEqual(validateExecutionRecipe(recipe, ['1']), { ok: false, error: 'unsupported_schema_version' })
    assert.deepEqual(validateExecutionRecipe({ ...recipe, schemaVersion: '1' }), { ok: false, error: 'unsupported_schema_version' })
    assert.deepEqual(validateExecutionRecipe(JSON.parse(JSON.stringify(recipe)), ['2']), found)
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

test('schema 2 rejects changes to tool-specific business and privacy constraints', () => {
  for (const [id, from, to] of [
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
    ['video-trimmer', '"milliseconds"', '"seconds"'],
    ['video-trimmer', '"cancelTarget":"cancel"', '"cancelTarget":"submit"'],
    ['video-trimmer', '"frameAccurate":false', '"frameAccurate":true'],
  ] as const) {
    const found = getExecutionRecipe(id, 'en')
    assert.ok(found.ok)
    const text = JSON.stringify(found.recipe)
    assert.ok(text.includes(from))
    assert.deepEqual(validateExecutionRecipe(JSON.parse(text.replace(from, to))), { ok: false, error: 'invalid_recipe' })
  }
})
