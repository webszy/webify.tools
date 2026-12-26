import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { compressImageMetadata as metadata } from '../../app/agent/tools/compress-image.ts'
import { getExecutionRecipe } from '../../app/agent/recipe.ts'
import { tools } from '../../app/data/tools.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'
import { origin } from './local-session.mjs'

const lookup = getExecutionRecipe(metadata.toolId, 'en')
assert.ok(lookup.ok)
export const recipe = lookup.recipe
export const tool = tools.find(item => item.id === metadata.toolId)
export const workspaceSelector = `[data-agent-tool='${tool.id}']`
const [, navigate, idle, source, ready, lossy, , run, completed, result, download] = recipe.steps
const quality = recipe.parameters.quality

export function requireContract(condition, stopCode, message = stopCode, pageError = null) {
  if (!condition) throw Object.assign(new Error(message), { stopCode, pageError })
}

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
  'mode': /^(agent|normal)$/,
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
  requireContract(trial.page.url() === trial.address, 'unexpected_navigation')
  requireContract(await trial.page.locator('[data-agent-tool]').count() === 1, 'ambiguous_target')
  requireContract(await trial.workspace.evaluate(node => node.isConnected), 'unexpected_navigation', 'Replaced workspace')
  const { root, nodes } = await trial.workspace.evaluate(inspectContract)
  assert.equal(root.tool, recipe.toolId)
  requireContract(root.version === recipe.contractVersion, 'contract_version_mismatch', 'Unsupported contract version')
  requireContract(root.mode === trial.mode, 'agent_mode_mismatch', 'Unexpected document mode')
  for (const attributes of [root, ...nodes]) {
    for (const [name, value] of Object.entries(attributes)) assert.ok(Object.hasOwn(allowed, name) && allowed[name].test(value), 'Unexpected agent attribute')
  }
  const controls = Object.fromEntries(nodes.map(node => [node.id, node]))
  requireContract(Object.keys(controls).length === nodes.length, 'ambiguous_target', 'Duplicate control ID')
  for (const id of ['input-panel', 'output-panel', 'controls', 'submit']) assert.ok(controls[id], id)
  requireContract(root['input-revision'] === String(trial.revision), 'input_revision_changed')
  requireContract(root['execution-id'] === String(trial.executionId)
    && root['execution-revision'] === trial.task?.revision.toString(), 'execution_mismatch')
  if (root.state !== 'error') assert.equal(root.error, undefined)
  if (root.state !== 'completed') {
    assert.equal(root.outcome, undefined)
    for (const id of [...result.targets, 'preview-download']) assert.equal(controls[id], undefined)
  }
  return { root, controls }
}

export async function waitState(trial, state, timeout = 15000) {
  await trial.page.waitForFunction(({ scope, version, mode, state }) => {
    const node = document.querySelector(scope)
    if (!node || node.dataset.agentVersion !== version || node.dataset.agentMode !== mode) return true
    const actual = node.dataset.agentState
    return actual === state || ['error', 'cancelled', 'stale'].includes(actual)
  }, { scope: workspaceSelector, version: recipe.contractVersion, mode: trial.mode, state }, { timeout })
  const snapshot = await inspect(trial)
  if (snapshot.root.state !== state) {
    const { state: actual, error } = snapshot.root
    const failure = actual === 'cancelled' ? 'cancelled' : actual === 'stale' ? 'stale_result'
      : error === 'download_start_failed' ? 'download_failed'
        : ['invalid_input', 'unsupported_format', 'input_read_failed'].includes(error) ? 'invalid_input' : 'processing_failed'
    requireContract(false, failure, failure, error)
  }
  return snapshot
}

export async function open(trial, locale = 'en') {
  const selected = getExecutionRecipe(tool.id, locale)
  assert.ok(selected.ok)
  await navigateToTool(trial, selected.recipe.page, navigate.timeoutMs)
  const { controls } = await waitState(trial, idle.state, idle.timeoutMs)
  await checkPicker(trial, controls)
}

export async function navigateToTool(trial, page, timeout) {
  await access(trial.output, constants.W_OK)
  assert.equal(page.path, buildLocalePath(page.locale, tool.url))
  const address = origin + page.path + (trial.mode === 'agent' ? '?mode=' + page.mode : '')
  const response = await trial.page.goto(address, { waitUntil: 'domcontentloaded', timeout })
  assert.equal(response.status(), 200)
  assert.equal(trial.page.url(), address)
  const { document } = new JSDOM(await response.text()).window
  const root = document.querySelector(workspaceSelector)
  requireContract(root && document.querySelectorAll('[data-agent-tool]').length === 1, 'ambiguous_target')
  assert.equal(root.dataset.agentState, 'mounting')
  requireContract(root.dataset.agentVersion === recipe.contractVersion, 'contract_version_mismatch')
  requireContract(root.dataset.agentMode === trial.mode, 'agent_mode_mismatch')
  assert.equal(root.querySelector('h1'), null)
  assert.equal(root.querySelector(target(run.target)).disabled, true)
  const scope = trial.page.locator(workspaceSelector)
  Object.assign(trial, { address, scope, workspace: await scope.elementHandle(), revision: 0, executionId: 0, task: undefined, file: undefined })
}

export async function checkPicker(trial, controls) {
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

export async function setQuality(scope, value, step = lossy) {
  assert.ok(Number.isInteger(value) && value >= quality.min && value <= quality.max)
  requireContract(step.commit === 'blur', 'invalid_recipe')
  const editor = scope.locator(target(step.target))
  await editor.fill(String(value))
  await editor.blur()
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

export async function bindFile(trial, file, id = source.target) {
  const { scope } = trial
  const before = await inspect(trial)
  assert.ok(['idle', 'error'].includes(before.root.state))
  const path = await trial.input(file)
  await scope.locator(target(id)).setInputFiles(path)
  trial.revision++
  trial.file = file
}

export async function select(trial, file, value) {
  const { scope } = trial
  await bindFile(trial, file)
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

export async function start(trial, value, action) {
  const { root } = await inspect(trial)
  assert.ok(['ready', 'cancelled', 'error', 'stale', 'completed'].includes(root.state))
  const file = trial.file
  checkParameters(root, file, value)
  if (value !== undefined) await checkQuality(trial.scope, value)
  const button = trial.scope.locator(action ? target(action.target) : submit)
  if (action) {
    requireContract(root.state === ready.state && !trial.task && action.count === 1, 'execution_mismatch')
    requireContract(await button.count() === 1 && await button.isEnabled(), 'ambiguous_target')
  }
  await button.click()
  trial.executionId++
  trial.task = { file, value, revision: trial.revision, id: trial.executionId }
}

export async function outcome(trial, file, value, rule = result) {
  const { root, controls } = await inspect(trial)
  requireContract(root.state === completed.state, 'stale_result', 'No current completed result')
  assert.equal(trial.task.file, file)
  assert.equal(trial.task.value, value)
  assert.equal(trial.task.id, trial.executionId)
  assert.equal(trial.task.revision, trial.revision)
  checkParameters(root, file, value, true)
  if (value !== undefined) await checkQuality(trial.scope, value)
  assert.ok(recipe.output.outcomes.includes(root.outcome))
  const binding = {
    'input-revision': root['input-revision'], 'execution-id': root['execution-id'],
    'applied-mode': root['applied-mode'], 'outcome': root.outcome,
  }
  if (value !== undefined) binding['applied-quality'] = String(value)
  for (const id of rule.targets) {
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

export async function requestDownload(trial, step = download) {
  await access(trial.output, constants.W_OK)
  const { file, value, revision, id } = trial.task
  const classification = await outcome(trial, file, value)
  const before = trial.downloads.length
  const binding = `[data-agent-execution-id="${id}"][data-agent-input-revision="${revision}"][data-agent-outcome="${classification}"]`
  const current = trial.page.locator(`${workspaceSelector}[data-agent-version="${recipe.contractVersion}"][data-agent-mode="${trial.mode}"][data-agent-state="completed"]${binding}`)
  const [item] = await Promise.all([
    trial.page.waitForEvent('download', { timeout: step.timeoutMs }),
    current.locator(`${target(step.target)}${binding}`).click(),
  ])
  assert.equal(trial.downloads.length, before + step.count)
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
