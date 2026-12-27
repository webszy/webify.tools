import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { authorizeTracks, inspectVideo, verifyVideo, videoFixture } from './video-verify.mjs'

function reading(value) {
  assert.ok(typeof value === 'string' && value.trim().length && Number.isFinite(Number(value)))
  return Number(value)
}

function checkTarget(parameters, preset, custom, original) {
  const rule = parameters.target
  assert.ok(parameters.preset.options.includes(preset))
  if (preset !== rule.when) assert.equal(custom, undefined)
  const target = preset === rule.when ? custom : Number(preset)
  assert.ok(Number.isFinite(target) && rule.min <= target && target <= rule.max)
  assert.ok(Number.isInteger(target * (1 / rule.step)))
  const sign = parameters.direction.fixed === 'increase' ? 1 : -1
  assert.ok(sign * (target - original) > parameters.direction.minExclusiveDeltaLU)
  return target
}

// One shared negative path. All replacements enter through the real file input.
async function limits(session, ready, submit, complete, deadline) {
  const { input, root, control, recipe } = session
  const [preset, custom] = recipe.steps.filter(step => step.action === 'set_parameter')
  const choose = control(preset.target)
  await choose.selectOption('custom')
  const field = control(custom.target)
  for (const value of ['-4.9', '-16.25']) {
    await field.fill(value)
    await expectNoResult(session, { state: 'error', error: 'invalid_input', issue: 'target-invalid', 'effective-target': null })
    assert.ok(await control(submit.target).isDisabled())
  }
  const original = reading(await root.getAttribute('data-agent-original-lufs'))
  await field.fill(original.toFixed(1))
  await expectNoResult(session, { issue: 'at-target' })
  assert.ok(await control(submit.target).isDisabled())
  await choose.selectOption('-23')
  await expectNoResult(session, { issue: 'direction' })
  assert.ok(await control(submit.target).isDisabled())
  await choose.selectOption('-14')
  await expectNoResult(session, { state: 'stale', 'execution-id': 1, 'effective-target': -14 })
  let revision = 1
  for (const [kind, issue] of [['none', 'no-audio'], ['silent', 'silent'], ['peak', null]]) {
    const media = await videoFixture(input, kind)
    await control('replace-input').setInputFiles(media.path)
    await waitForState(session, ready, { error: issue ? 'invalid_input' : null, remainingMs: deadline - performance.now() })
    await expectNoResult(session, { issue, 'input-revision': ++revision, 'execution-id': 1, 'applied-target': null })
    assert.ok(media.data.equals(await readFile(media.path)))
  }
  const peakSource = reading(await root.getAttribute('data-agent-original-lufs'))
  const target = checkTarget(recipe.parameters, 'custom', -5, peakSource)
  await choose.selectOption('custom')
  await field.fill(String(target))
  await expectAttributes(root, { state: 'ready', 'effective-target': target, issue: null })
  await control(submit.target).click()
  await waitForState(session, complete, { remainingMs: deadline - performance.now() })
  const limited = await session.binding()
  assert.equal(limited.outcome, 'limited')
  const actual = reading(limited['output-lufs'])
  const truePeak = reading(limited['true-peak'])
  assert.ok(actual > peakSource && target - actual > recipe.output.targetToleranceLU && truePeak <= recipe.output.maxTruePeakDBTP)
  await expectAttributes(root, { 'execution-id': 2, 'execution-revision': revision, 'applied-target': target, issue: 'target-missed' })
  assert.equal(await control('download').count(), 0)
  assert.equal(await root.locator('a[download]').count(), 0)
  await control('reset').click()
  await expectNoResult(session, { state: 'idle', 'input-revision': revision + 1, 'original-lufs': null, 'output-lufs': null })
  return { directionRejected: true, noAudio: true, silent: true, limited: { target, actual, truePeak, delivered: false } }
}

export async function exerciseLoudness(session) {
  const { control, input, root, recipe, binding, deliver, page } = session
  const deadline = performance.now() + labLimits.time
  const [select, ready, probe, preset, custom, confirm, submit, complete, result, download, verify] = recipe.steps.slice(3)
  const direction = recipe.parameters.direction.fixed
  assert.equal(recipe.toolId, direction + '-video-volume')
  const increase = direction === 'increase'
  const choice = increase ? '-14' : 'custom'
  const media = await videoFixture(input)
  const source = await inspectVideo(media.data)
  const rule = recipe.inputs[select.input]
  const limit = reading(await root.getAttribute('data-agent-byte-limit'))
  assert.ok([rule.maxBytes, rule.conservativeMaxBytes].includes(limit))
  assert.ok(media.data.length >= rule.minBytes && media.data.length <= Math.min(limit, labLimits.bytes))
  const mime = 'video/' + source.container
  assert.ok(rule.mimeTypes.includes(mime) && rule.videoCodecs[source.container].includes(source.codec))
  assert.ok(source.audioCount && source.duration * 1000 <= rule.maxDurationMs && source.width * source.height <= labLimits.pixels)
  assert.ok(probe.require.includes('authorizedTrackRemoval'))
  authorizeTracks(source)
  const intact = async () => assert.ok(media.data.equals(await readFile(media.path)))
  await intact()
  await control(select.target).setInputFiles(media.path)
  await waitForState(session, ready, { remainingMs: deadline - performance.now() })
  const originalLufs = reading(await root.getAttribute('data-agent-original-lufs'))
  const expected = {
    'input-revision': 1, 'input-type': mime, 'input-width': source.width, 'input-height': source.height,
    'duration-ms': Math.round(source.duration * 1000), 'video-count': source.videoCount, 'audio-count': source.audioCount,
    'subtitle-count': source.subtitleCount, 'data-count': source.dataCount, 'video-stream-index': source.videoStreamIndex,
    'audio-stream-index': source.primaryAudioStreamIndex, 'original-lufs': originalLufs, 'effective-direction': direction,
  }
  await expectNoResult(session, { ...expected, 'execution-id': 0, 'applied-target': null })
  const target = checkTarget(recipe.parameters, choice, increase ? undefined : -24.5, originalLufs)
  const selectPreset = control(preset.target)
  assert.equal(await selectPreset.inputValue(), recipe.parameters.preset.default)
  assert.deepEqual(await selectPreset.locator('option').evaluateAll(nodes => nodes.map(node => node.value)), recipe.parameters.preset.options)
  await selectPreset.selectOption(choice)
  if (choice === custom.when) {
    await control(custom.target).fill(String(target))
    assert.equal(await control(custom.target).inputValue(), String(target))
  } else assert.equal(await control(custom.target).count(), 0)
  assert.equal(await selectPreset.inputValue(), choice)
  assert.ok(confirm.require.includes('noIssue') && submit.count === 1)
  await expectNoResult(session, { ...expected, 'execution-id': 0, 'effective-target': target, state: 'ready', issue: null })
  await control(submit.target).click()
  await waitForState(session, complete, { remainingMs: deadline - performance.now() })
  const button = control(download.target)
  const task = await binding(button)
  await expectAttributes(root, {
    ...expected, 'execution-id': 1, 'execution-revision': 1, 'applied-direction': direction, 'applied-target': target,
    'effective-target': target, outcome: recipe.output.outcome, issue: null,
  })
  assert.equal(result.onLimited.deliver, false)
  assert.equal(recipe.output.missed, 'stop')
  const outputLufs = reading(task['output-lufs'])
  const truePeak = reading(task['true-peak'])
  assert.ok(Math.abs(outputLufs - target) <= recipe.output.targetToleranceLU && truePeak <= recipe.output.maxTruePeakDBTP)
  assert.ok(increase ? outputLufs > originalLufs : outputLufs < originalLufs)
  assert.ok(verify.require.includes('independentLoudness'))
  let checked
  await deliver(button, direction + '.' + source.container, download, async bytes => {
    assert.equal(bytes.length, reading(task['output-bytes']))
    checked = await verifyVideo(media.data, bytes, { direction, target, originalLufs, outputLufs, truePeak })
    assert.deepEqual(await binding(button), task)
    await intact()
  })
  assert.ok(checked)
  const probes = {}
  if (increase) Object.assign(probes, await limits(session, ready, submit, complete, deadline))
  else {
    // Reuse the loaded Worker. Cancel at the first Vue update of a different request.
    await selectPreset.selectOption('-23')
    await expectNoResult(session, { state: 'stale', 'execution-id': 1, 'effective-target': -23 })
    const [worker] = page.workers()
    const [, state] = await Promise.all([
      worker.waitForEvent('close', { timeout: 10000 }),
      control(submit.target).evaluate(async (node, cancel) => {
        node.click()
        await Promise.resolve()
        const root = node.closest('[data-agent-tool]')
        const state = root.dataset.agentState
        root.querySelector('[data-agent-id="' + cancel + '"]').click()
        return state
      }, complete.cancelTarget),
    ])
    assert.equal(state, 'processing')
    await expectNoResult(session, { state: 'cancelled', 'execution-id': 2, 'execution-revision': 1, error: null })
    probes.cancelled = true
  }
  await intact()
  return { ...checked, direction, sourceIntact: true, staleRevoked: true, ...probes }
}

// Disposable profile with the real root-scope worker. Never select a file in
// this profile, and do not unregister the controller or clear an existing cache.
export async function rejectControlledProfile(browser, origin, recipe, checkIsolation) {
  const context = await browser.newContext({ acceptDownloads: false })
  try {
    const page = await context.newPage()
    const id = JSON.parse(await readFile('.output/public/_nuxt/builds/latest.json', 'utf8')).id
    assert.match(id, /^[\w-]+$/)
    await page.goto(origin + '/robots.txt')
    await page.evaluate(async (build) => {
      await navigator.serviceWorker.register('/video-loudness-sw.js?build=' + build, { scope: '/' })
    }, id)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 })
    const before = await page.evaluate(async () => {
      await caches.open('synthetic-preserved')
      return navigator.serviceWorker.controller.scriptURL
    })
    await page.goto(origin + recipe.page.path + '?mode=agent')
    await page.locator('[data-agent-mode="agent"][data-agent-state="idle"]').waitFor({ timeout: recipe.steps[2].timeoutMs })
    await assert.rejects(checkIsolation(page), /Existing service worker requires a new context/)
    assert.deepEqual(await page.evaluate(async () => [
      navigator.serviceWorker.controller?.scriptURL, (await navigator.serviceWorker.getRegistrations()).length,
      await caches.keys(), document.querySelector('[data-agent-tool]').dataset.agentInputRevision,
    ]), [before, 1, ['synthetic-preserved'], '0'])
    return { rejected: true, controllerPreserved: true, cachePreserved: true, filesSelected: 0 }
  }
  finally { await context.close() }
}
