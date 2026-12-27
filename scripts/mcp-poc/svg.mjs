import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { hostile, icon } from '../../app/processing/svg/fixtures.ts'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { inspectSvg } from './svg-inert.mjs'

const toolId = 'svg-optimizer'
const sizedIcon = icon.replace('viewBox=', 'width="24" height="24" viewBox=')
const minimal = '<svg xmlns="http://www.w3.org/2000/svg"/>'

function settings({ parameters }, request) {
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'parameter_mismatch')
  return Object.fromEntries(Object.entries(parameters).map(([key, rule]) => {
    const value = Object.hasOwn(request, key) ? request[key] : rule.default
    assert.ok(rule.type === 'boolean' ? typeof value === 'boolean' : rule.options.some(o => o.value === value), 'parameter_mismatch')
    return [key, value]
  }))
}

// These are exact assertions for the known fixtures, not a visual equivalence
// check. External anchors must match the input and are inspected as text only.
function verifyMarkup(bytes, source, options) {
  const href = 'https://example.com/about'
  const root = inspectSvg(bytes, { anchors: source === hostile ? [href] : [] })
  for (const attr of ['width', 'height']) assert.equal(root.getAttribute(attr), source === sizedIcon ? '24' : null)
  assert.equal(root.getAttribute('viewBox'), source === minimal ? null : '0 0 24 24')
  if (source === minimal) {
    assert.equal(root.childNodes.length, 0)
    return
  }
  if (source === hostile) {
    assert.equal(root.querySelector('a[href]').getAttribute('href'), href)
    assert.ok(root.querySelector('use[href^="#"]'))
    assert.doesNotMatch(bytes.toString('utf8'), /evil\.test|alert\(1\)/)
    return
  }
  assert.equal(source, sizedIcon)
  const comments = Array.from(root.childNodes).filter(n => n.nodeType === 8).map(n => n.data.trim())
  assert.deepEqual(comments, options.removeComments ? ['! Copyright'] : ['generator', '! Copyright'])
  assert.equal(root.querySelector('metadata')?.textContent, options.removeMetadata ? undefined : 'CC-BY')
  const path = Array.from(root.querySelectorAll('path'), p => p.getAttribute('d')).join(' ')
  if (options.precision === 'preserve') {
    assert.equal(root.querySelector('rect').getAttribute('width'), '10.123456')
    assert.match(path, /1\.123456789 2\.987654321/)
  }
  else {
    assert.equal(options.precision, 2)
    assert.match(path, /1\.12 2\.99/)
    assert.doesNotMatch(path, /\.\d{3}/)
  }
}

async function exercise(session, source, request = {}) {
  const { recipe, control, root, binding, deliver } = session
  const options = settings(recipe, request)
  const data = Buffer.from(source)
  const { file } = recipe.inputs
  assert.ok(data.length >= file.minBytes && data.length <= Math.min(file.maxBytes, labLimits.bytes))
  assert.deepEqual(file.mimeTypes, ['image/svg+xml'])
  const path = await fixture(session, { name: 'MCP_SYNTH_input.svg', data })
  const [select, first, ...remaining] = recipe.steps.slice(3)
  assert.deepEqual([select.action, select.trigger, first.action], ['select_files', 'automatic', 'wait_for'])
  const steps = remaining.slice(0, -5)
  const [verify, latest, result, download, independent] = remaining.slice(-5)
  assert.deepEqual(remaining.slice(-5).map(step => step.action), ['verify', 'wait_for', 'verify', 'download', 'verify_file'])
  assert.equal(steps.length, Object.keys(options).length)
  assert.ok((await readFile(path)).equals(data))
  await control(select.target).setInputFiles(path)
  const deadline = performance.now() + labLimits.time
  await waitForState(session, first)
  const input = { 'input-type': file.mimeTypes[0], 'input-revision': 1, 'execution-revision': 1, 'input-bytes': data.length }
  let execution = 1
  await expectAttributes(root, { ...input, 'execution-id': execution })
  const warning = await root.getAttribute('data-agent-warning')
  assert.ok(warning === null || warning === recipe.output.warning)
  if (source === hostile) assert.equal(warning, recipe.output.warning)
  const effective = {}
  const applied = {}
  for (const step of steps) {
    assert.equal(step.action, 'set_parameter')
    assert.equal(step.trigger, 'onEffectiveChange')
    const rule = recipe.parameters[step.parameter]
    const value = options[step.parameter]
    const suffix = step.parameter.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
    await expectAttributes(root, { ['effective-' + suffix]: rule.default })
    if (step.commit === 'clickOption') {
      const selected = rule.options.find(option => option.value === value)
      await control(selected.target).click()
      assert.ok(await control(selected.readBack).isChecked())
    }
    else {
      assert.equal(step.commit, 'check')
      await control(step.target).setChecked(value)
      assert.equal(await control(step.target).isChecked(), value)
    }
    effective['effective-' + suffix] = value
    applied['applied-' + suffix] = value
    if (value !== rule.default) execution++
    // The form is disabled while SVGO runs. Each real edit starts a new
    // execution, so stop on any intermediate error before the next edit.
    await waitForState(session, latest, { remainingMs: deadline - performance.now() })
    await expectAttributes(root, { ...input, ...effective, ...applied, 'execution-id': execution, warning })
  }
  assert.equal(verify.readBack.length, steps.length)
  const button = control(download.target)
  const task = await binding(button)
  assert.ok(result.targets.includes('result') && result.targets.includes(download.target))
  assert.ok(independent.require.includes('inertSvg') && independent.require.includes('signedByteSavings'))
  const bytes = await deliver(button, 'optimized.svg', download, async candidate => {
    verifyMarkup(candidate, source, options)
    const saved = data.length - candidate.length
    const outcome = saved > 0 ? 'smaller' : saved < 0 ? 'larger' : 'same_size'
    assert.ok(recipe.output.outcomes.includes(outcome))
    await expectAttributes(root, {
      ...input, ...effective, ...applied, 'execution-id': execution, 'output-bytes': candidate.length, 'saved-bytes': saved, outcome, warning,
    })
    assert.deepEqual(await binding(button), task)
    assert.ok((await readFile(path)).equals(data))
  })
  assert.ok((await readFile(path)).equals(data))
  return {
    execution, options, warning, inputBytes: data.length, outputBytes: bytes.length, savedBytes: data.length - bytes.length,
    outcome: task.outcome, inert: true, sourceIntact: true, preservedExternalAnchor: source === hostile,
  }
}

export async function runSvg(trial) {
  await trial(toolId, session => exercise(session, sizedIcon), { normal: true })
  await trial(toolId, session => exercise(session, minimal))
  await trial(toolId, session => exercise(session, hostile))
  await trial(toolId, async session => {
    const { recipe, control } = session
    for (const invalid of [{ precision: 1 }, { precision: '2' }, { multipass: 1 }, { plugins: [] }, { strictVisualEquivalence: true }]) {
      assert.throws(() => settings(recipe, invalid), /parameter_mismatch/)
    }
    const checked = await exercise(session, sizedIcon, { precision: 2, multipass: true, removeMetadata: true, removeComments: true })
    // Negative probe: inspect invalidation before the next worker message and
    // cancel this execution. The formal recipe never automatically retries.
    const pending = await control('multipass').evaluate(async toggle => {
      toggle.click()
      await Promise.resolve()
      const node = toggle.closest('[data-agent-tool]')
      const { agentState, agentExecutionId } = node.dataset
      const old = node.querySelectorAll('[data-agent-id="result"], [data-agent-id="download"]').length
      node.querySelector('[data-agent-id="cancel"]').click()
      return [agentState, agentExecutionId, old]
    })
    const next = checked.execution + 1
    assert.deepEqual(pending, ['processing', String(next), 0])
    await expectNoResult(session, { state: 'cancelled', 'execution-id': next })
    // Explicit separate manual recovery and invalid replacement.
    await control('retry').click()
    await waitForState(session, recipe.steps.at(-4))
    const previous = await control('download').elementHandle()
    const invalid = await fixture(session, { name: 'MCP_SYNTH_invalid.svg', data: Buffer.from('<svg><rect></svg>') })
    await control('replace-input').setInputFiles(invalid)
    await waitForState(session, recipe.steps[4], { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 2, 'input-type': null, 'execution-id': next + 1, 'output-bytes': null })
    await previous.evaluate(button => button.click())
    await previous.dispose()
    return { ...checked, cancelled: true, retryChecked: true, invalidReplacementRejected: true }
  })
}
