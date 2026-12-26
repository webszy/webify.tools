import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { compressImageMetadata as metadata } from '../../app/agent/tools/compress-image.ts'
import { supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'
import { origin } from './local-session.mjs'

export const recipe = JSON.parse(await readFile(new URL('./fixtures/compress-image.contract.json', import.meta.url), 'utf8'))
export const tool = tools.find(item => item.id === metadata.toolId)
const [permissions, navigate, idle, source, ready, lossy, png, run, completed, result, download] = recipe.steps
const quality = metadata.parameters.quality
assert.ok(tool.localOnly && tool.status === 'ready' && recipe.fixtureOnly)
assert.equal(recipe.version, '0.2.0-poc')
assert.equal(recipe.toolId, tool.id)
assert.equal(recipe.contractVersion, metadata.contractVersion)
assert.equal(recipe.executionMode, metadata.executionMode)
assert.equal(recipe.scope, `[data-agent-tool='${tool.id}']`)
assert.deepEqual(recipe.requires, metadata.requiredHostCapabilities)
assert.deepEqual(recipe.steps.map(step => step.action), [
  'check_permissions', 'navigate', 'wait_for', 'select_files', 'wait_for', 'set_parameter',
  'verify', 'click', 'wait_for', 'verify', 'download', 'verify_file',
])
assert.deepEqual([source.target, lossy.target, run.target, download.target], ['source-file', 'quality', 'submit', 'download'])
assert.deepEqual(lossy.whenMime, quality.whenMime)
assert.deepEqual(png.whenMime, [metadata.parameters.lossless.whenMime])
assert.deepEqual(result.targets, ['result', 'download'])
assert.deepEqual(result.outcomes, metadata.output.outcomes)
assert.equal(permissions.count, metadata.input.count)
assert.ok(permissions.separate && permissions.syntheticOnly && permissions.writable)
assert.equal(recipe.steps.at(-1).overwrite, false)
assert.doesNotMatch(JSON.stringify(recipe), /https?:|file:|javascript:|data:|[\\`]|\/Users\/|\/tmp\/|eval\(/i)

export const target = id => `[data-agent-id="${id}"]`
export const number = target(lossy.target)
export const slider = target('quality-slider')
export const input = target(source.target)
export const output = target(download.target)
export const submit = target(run.target)
export const cancel = target('cancel')

function inspectContract(root) {
  const attributes = node => Object.fromEntries([...node.attributes]
    .filter(attribute => attribute.name.startsWith('data-agent-'))
    .map(attribute => [attribute.name.slice(11), attribute.value]))
  const nodes = [...root.querySelectorAll('[data-agent-id]'), ...document.querySelectorAll('[data-agent-id="preview-download"]')]
  return { root: attributes(root), nodes: nodes.map(attributes) }
}

const allowed = {
  'tool': /^compress-image$/,
  'version': /^1$/,
  'state': /^(mounting|idle|reading|ready|processing|completed|stale|cancelled|error)$/,
  'error': /^(invalid_input|unsupported_format|input_read_failed|processing_failed|download_start_failed)$/,
  'input-revision': /^\d+$/,
  'execution-id': /^\d+$/,
  'execution-revision': /^\d+$/,
  'input-type': /^image\/(jpeg|png|webp)$/,
  'effective-mode': /^(quality|lossless)$/,
  'effective-quality': /^\d{1,3}$/,
  'applied-mode': /^(quality|lossless)$/,
  'applied-quality': /^\d{1,3}$/,
  'outcome': /^(compressed|unchanged)$/,
  'id': /^(input-panel|output-panel|controls|choose-file|source-file|quality|quality-slider|lossless|preview-source|preview|replace|submit|cancel|result|download|preview-download)$/,
}

export async function inspect(trial) {
  trial.checkSession()
  assert.equal(trial.page.url(), trial.address)
  assert.equal(await trial.page.locator('[data-agent-tool]').count(), 1)
  assert.ok(await trial.workspace.evaluate(node => node.isConnected), 'Replaced workspace')
  const { root, nodes } = await trial.scope.evaluate(inspectContract)
  assert.equal(root.version, recipe.contractVersion, 'Unsupported contract version')
  for (const attributes of [root, ...nodes]) {
    for (const [name, value] of Object.entries(attributes)) assert.ok(Object.hasOwn(allowed, name) && allowed[name].test(value), 'Unexpected agent attribute')
  }
  const controls = Object.fromEntries(nodes.map(node => [node.id, node]))
  assert.equal(Object.keys(controls).length, nodes.length, 'Duplicate control ID')
  for (const id of ['input-panel', 'output-panel', 'controls', 'submit']) assert.ok(controls[id], id)
  assert.equal(root['input-revision'], String(trial.revision))
  assert.equal(root['execution-id'], String(trial.executionId))
  assert.equal(root['execution-revision'], trial.task?.revision.toString())
  if (root.state !== 'error') assert.equal(root.error, undefined)
  if (root.state !== 'completed') {
    assert.equal(root.outcome, undefined)
    for (const id of [...result.targets, 'preview-download']) assert.equal(controls[id], undefined)
  }
  return { root, controls }
}

export async function waitState(trial, state, timeout = 15000) {
  await trial.page.waitForFunction(({ scope, version, state }) => {
    const node = document.querySelector(scope)
    if (!node || node.dataset.agentVersion !== version) return true
    const actual = node.dataset.agentState
    return actual === state || ['error', 'cancelled', 'stale'].includes(actual)
  }, { scope: recipe.scope, version: recipe.contractVersion, state }, { timeout })
  const snapshot = await inspect(trial)
  assert.equal(snapshot.root.state, state)
  return snapshot
}

export async function open(trial, locale = 'en') {
  assert.ok(supportedLocales.some(item => item.code === locale))
  await access(trial.output, constants.W_OK)
  const address = origin + buildLocalePath(locale, tool.url)
  const response = await trial.page.goto(address, { waitUntil: 'domcontentloaded', timeout: navigate.timeoutMs })
  assert.equal(response.status(), 200)
  assert.equal(trial.page.url(), address)
  const { document } = new JSDOM(await response.text()).window
  const root = document.querySelector(recipe.scope)
  assert.equal(document.querySelectorAll('[data-agent-tool]').length, 1)
  assert.equal(root.dataset.agentState, 'mounting')
  assert.equal(root.dataset.agentVersion, recipe.contractVersion)
  assert.equal(root.querySelector('h1'), null)
  assert.equal(root.querySelector(target(run.target)).disabled, true)
  const scope = trial.page.locator(recipe.scope)
  Object.assign(trial, { address, scope, workspace: await scope.elementHandle(), revision: 0, executionId: 0 })
  const { controls } = await waitState(trial, idle.state, idle.timeoutMs)
  assert.ok(controls['choose-file'] && controls['source-file'])
  const picker = trial.scope.locator(input)
  assert.equal(await picker.getAttribute('type'), 'file')
  assert.equal(await picker.getAttribute('accept'), metadata.input.mimeTypes.join(','))
  assert.equal(await picker.getAttribute('multiple'), null)
  assert.ok(await trial.scope.locator(target('choose-file')).isVisible())
}

export async function checkQuality(scope, value) {
  for (const selector of [number, slider]) {
    const control = scope.locator(selector)
    assert.equal(await control.inputValue(), String(value))
    for (const key of ['min', 'max', 'step']) assert.equal(await control.getAttribute(key), String(quality[key]))
  }
  assert.equal(await scope.getAttribute('data-agent-effective-quality'), String(value))
}

export async function setQuality(scope, value) {
  assert.ok(Number.isInteger(value) && value >= quality.min && value <= quality.max)
  await scope.locator(number).fill(String(value))
  await scope.locator(number).blur()
  await checkQuality(scope, value)
}

function checkParameters(root, file, value, applied = false) {
  const mode = file.mime === metadata.parameters.lossless.whenMime ? 'lossless' : 'quality'
  assert.equal(root['input-type'], file.mime)
  assert.equal(root['effective-mode'], mode)
  assert.equal(root['effective-quality'], value?.toString())
  if (applied) {
    assert.equal(root['execution-revision'], root['input-revision'])
    assert.equal(root['applied-mode'], mode)
    assert.equal(root['applied-quality'], value?.toString())
  }
}

export async function select(trial, file, value) {
  const { scope } = trial
  const before = await inspect(trial)
  assert.ok(['idle', 'error'].includes(before.root.state))
  const path = await trial.input(file)
  await scope.locator(input).setInputFiles(path)
  trial.revision++
  trial.file = file
  const { root, controls } = await waitState(trial, ready.state, ready.timeoutMs)
  assert.equal(root['applied-mode'], undefined)
  assert.equal(root['applied-quality'], undefined)
  assert.ok(await scope.locator(submit).isEnabled())
  if (file.mime === metadata.parameters.lossless.whenMime) {
    assert.equal(value, undefined)
    assert.ok(controls.lossless && !controls.quality && !controls['quality-slider'])
    checkParameters(root, file, undefined)
  }
  else {
    await checkQuality(scope, quality.default)
    if (value !== undefined) await setQuality(scope, value)
    checkParameters((await inspect(trial)).root, file, value ?? quality.default)
  }
}

export async function reset(trial) {
  await inspect(trial)
  await trial.scope.locator(target('replace')).click()
  trial.revision++
  trial.file = undefined
  const { root, controls } = await waitState(trial, idle.state)
  assert.ok(controls['source-file'] && !controls.preview && !controls['preview-source'])
  assert.equal(root['applied-mode'], undefined)
  assert.equal(root['effective-mode'], undefined)
  assert.equal(await trial.scope.locator(number).inputValue(), String(quality.default))
}

export async function start(trial, value) {
  const { root } = await inspect(trial)
  assert.ok(['ready', 'cancelled', 'error', 'stale', 'completed'].includes(root.state))
  const file = trial.file
  checkParameters(root, file, value)
  if (value !== undefined) await checkQuality(trial.scope, value)
  await trial.scope.locator(submit).click()
  trial.executionId++
  trial.task = { file, value, revision: trial.revision, id: trial.executionId }
}

export async function outcome(trial, file, value) {
  const { root, controls } = await inspect(trial)
  assert.equal(root.state, completed.state, 'No current completed result')
  assert.equal(trial.task.file, file)
  assert.equal(trial.task.value, value)
  assert.equal(trial.task.id, trial.executionId)
  assert.equal(trial.task.revision, trial.revision)
  checkParameters(root, file, value, true)
  if (value !== undefined) await checkQuality(trial.scope, value)
  assert.ok(result.outcomes.includes(root.outcome))
  const binding = {
    'input-revision': root['input-revision'], 'execution-id': root['execution-id'],
    'applied-mode': root['applied-mode'], 'outcome': root.outcome,
  }
  if (value !== undefined) binding['applied-quality'] = String(value)
  for (const id of result.targets) {
    assert.deepEqual(controls[id], { id, ...binding })
    assert.equal(await trial.scope.locator(target(id)).count(), 1)
  }
  assert.ok(await trial.scope.locator(output).isEnabled())
  return root.outcome
}

export async function finish(trial, file, value) {
  await waitState(trial, completed.state, completed.timeoutMs)
  return outcome(trial, file, value)
}

export async function encode(trial, file, value) {
  await select(trial, file, value)
  if (value === undefined && quality.whenMime.includes(file.mime)) value = quality.default
  await start(trial, value)
  return finish(trial, file, value)
}

export async function requestDownload(trial) {
  await access(trial.output, constants.W_OK)
  const { file, value, revision, id } = trial.task
  const classification = await outcome(trial, file, value)
  const before = trial.downloads.length
  const binding = `[data-agent-execution-id="${id}"][data-agent-input-revision="${revision}"][data-agent-outcome="${classification}"]`
  const current = trial.page.locator(`${recipe.scope}[data-agent-version="${recipe.contractVersion}"][data-agent-state="completed"]${binding}`)
  const [item] = await Promise.all([
    trial.page.waitForEvent('download', { timeout: download.timeoutMs }),
    current.locator(`${output}${binding}`).click(),
  ])
  assert.equal(trial.downloads.length, before + 1)
  assert.equal(await outcome(trial, file, value), classification)
  return item
}

export async function saveCurrent(lab, trial, file, value) {
  const classification = await outcome(trial, file, value)
  const item = await requestDownload(trial)
  const count = trial.downloads.length
  return lab.save(trial, item, file, classification, download.timeoutMs, async () => {
    assert.equal(await outcome(trial, file, value), classification)
    assert.equal(trial.downloads.length, count)
  })
}
