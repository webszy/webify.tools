import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { compressionQuality } from '../../app/processing/image-compression/constraints.ts'
import { createLab, labLimits } from './local-session.mjs'
import { exerciseRecipe, sdkCapabilities } from './recipe-host.mjs'
import { number, recipe, setQuality, target, waitState } from './compress-image-contract.mjs'

const cache = '.cache/mcp-phase4'
await mkdir(cache, { recursive: true })
const evidence = await mkdtemp(join(cache, 'sdk-'))
console.log(evidence)
const lab = await createLab()
const { normal, optimized, replacement, lossless, broken } = lab.files
const report = { browser: lab.browser.version(), scenarios: [], passed: false }
const sentinel = Buffer.from('prior synthetic output')

// Only the lab can grant access. Negative probes are local tests, never recipe inputs.
async function scenario(id, { file = normal, quality, locale = 'en', denied, missing, limits, holdWorker, acceptDownloads, inject } = {}, expected = 'compressed') {
  const grant = { browser: true, files: [file], output: true, capabilities: sdkCapabilities.filter(item => item !== missing) }
  if (denied) grant[denied] = false
  let session, injected = false
  const { result, trace } = await exerciseRecipe(lab, { file, locale, quality, grant, limits }, {
    holdWorker, acceptDownloads,
    async afterStep(step, trial) {
      session = trial
      if (inject && !injected) {
        if (step.state === 'idle') await trial.page.waitForLoadState('networkidle')
        injected = await inject(step, trial)
      }
    },
  })
  report.scenarios.push({ id, locale, quality: quality ?? null, result, trace })
  console.log(id, result.status, result.errorCode ?? result.outcome, result.outputSize, trace.actions.at(-1))
  if (inject) assert.ok(injected, id)
  assert.equal(result.toolId, recipe.toolId)
  assert.equal(result.recipeVersion, recipe.recipeVersion)
  assert.ok(await lab.preserved(file))
  if (session) {
    assert.ok(trace.closed)
    assert.equal(trace.network.markerHits + trace.network.uploads + trace.network.analyticsBlocked + trace.network.adsBlocked
      + trace.network.pixelBlocked + trace.network.popularityBlocked, 0)
    assert.equal(trace.network.rejected, ['unexpected_network_request', 'unexpected_navigation'].includes(expected) ? 1 : 0)
    if (!trace.network.rejected) {
      assert.equal(trace.network.errors, 0)
      assert.equal(trace.network.httpAttempts, trace.network.local)
    }
  }
  const entries = session ? await readdir(session.output) : []
  if (!recipe.output.outcomes.includes(expected)) {
    assert.equal(result.status, 'stopped')
    assert.equal(result.errorCode, expected, id)
    assert.ok(recipe.stopOn.includes(result.errorCode))
    assert.equal(result.pageError, file === broken ? 'unsupported_format' : null)
    assert.equal(result.outputCount, 0)
    assert.equal(result.outcome, null)
    assert.equal(result.verified, false)
    assert.equal(trace.downloadEvents, ['download_failed', 'output_collision', 'output_verification_failed'].includes(expected) ? 1 : 0)
    if (expected === 'timeout') assert.ok(trace.cancelRequested)
    if (expected === 'output_collision') {
      assert.deepEqual(entries, [file.compressed])
      assert.deepEqual(await readFile(join(session.output, file.compressed)), sentinel)
    }
    else assert.deepEqual(entries, [])
    if (['resource_limit', 'permission_denied', 'parameter_mismatch', 'quality_not_applicable', 'missing_host_capability'].includes(expected)) {
      assert.equal(session, undefined)
      assert.deepEqual(trace.actions, ['check_permissions'])
    }
    return
  }
  assert.equal(result.status, 'delivered', id)
  assert.equal(result.outcome, expected)
  assert.equal(result.outputCount, 1)
  assert.equal(result.inputSize, file.data.length)
  assert.equal(result.format, file.mime)
  assert.deepEqual(result.dimensions, { width: file.width, height: file.height })
  assert.ok(result.verified && !result.errorCode && !result.pageError)
  assert.equal(trace.downloadEvents, 1)
  assert.deepEqual(trace.actions, recipe.steps.filter(step => !step.whenMime || step.whenMime.includes(file.mime)).map(step => step.action))
  assert.deepEqual(trace.binding, { inputRevision: 1, executionId: 1, executionRevision: 1,
    appliedMode: file === lossless ? 'lossless' : 'quality', appliedQuality: file === lossless ? null : quality ?? compressionQuality.default })
  assert.equal(trace.pngPixelsMatch, file === lossless ? true : null)
  assert.deepEqual(trace.interactions, ['navigate', 'source-file', ...quality === undefined ? [] : ['quality', 'blur'], 'submit', 'download'])
  assert.equal(entries.length, 1)
  const bytes = await readFile(join(session.output, entries[0]))
  assert.equal(result.outputSize, bytes.length)
  if (expected === 'unchanged') assert.deepEqual(bytes, file.data)
  else assert.ok(bytes.length > 0 && bytes.length < file.data.length)
  await writeFile(join(evidence, id + '.' + file.name.split('.').at(-1)), bytes, { flag: 'wx' })
}

function after(action, change) {
  return async (step, trial) => {
    if (step.action !== action || (action === 'verify' && !step.targets)) return false
    await change(trial)
    return true
  }
}

try {
  for (const missing of sdkCapabilities) await scenario('missing-' + missing, { missing }, 'missing_host_capability')
  for (const denied of ['browser', 'files', 'output']) await scenario('denied-' + denied, { denied }, 'permission_denied')
  for (const key of Object.keys(labLimits)) {
    await scenario('limit-' + key, { limits: { ...labLimits, [key]: key === 'time' ? 0 : 1 } }, 'resource_limit')
  }
  await scenario('png-quality', { file: lossless, quality: compressionQuality.default }, 'quality_not_applicable')
  await scenario('out-of-range', { quality: compressionQuality.max + 1 }, 'parameter_mismatch')

  await scenario('jpeg', { quality: 65 })
  await scenario('webp-default', { file: replacement, locale: 'zh-cn' })
  await scenario('png', { file: lossless, locale: 'ja' })
  await scenario('original', { file: optimized, quality: compressionQuality.max }, 'unchanged')
  await scenario('corrupt', { file: broken }, 'invalid_input')
  await scenario('wrong-version', { inject: after('wait_for', trial => trial.scope.evaluate(root => { root.dataset.agentVersion = '999' })) }, 'contract_version_mismatch')
  await scenario('wrong-mode', { inject: after('wait_for', trial => trial.scope.evaluate(root => { root.dataset.agentMode = 'normal' })) }, 'agent_mode_mismatch')
  await scenario('input-changed', { inject: after('set_parameter', trial => trial.scope.evaluate(root => { root.dataset.agentInputRevision = '2' })) }, 'input_revision_changed')
  await scenario('duplicate-control', { inject: after('set_parameter', trial => trial.scope.locator(number).evaluate(node => node.after(node.cloneNode()))) }, 'ambiguous_target')
  await scenario('changed-during-processing', { holdWorker: true, inject: after('click', async trial => {
    await trial.waitForWorker()
    await waitState(trial, 'processing')
    const editor = trial.scope.locator(number)
    assert.ok(await editor.isDisabled())
    // The UI locks during processing. Simulate a concurrent edit solely in this negative test.
    await editor.evaluate(node => {
      node.value = '73'
      node.dispatchEvent(new Event('input', { bubbles: true }))
    })
    trial.releaseWorker()
    const { root } = await waitState(trial, 'cancelled')
    assert.equal(root['effective-quality'], '73')
    assert.equal(root['applied-quality'], String(compressionQuality.default))
  }) }, 'cancelled')
  await scenario('deadline', { limits: { ...labLimits, time: 5000 }, holdWorker: true, inject: after('click', async trial => {
    await trial.waitForWorker()
    await waitState(trial, 'processing')
  }) }, 'timeout')
  await scenario('stale', { inject: after('verify', async trial => {
    await setQuality(trial.scope, 73)
    await waitState(trial, 'stale')
  }) }, 'stale_result')
  await scenario('wrong-output', { inject: after('verify', trial => trial.scope.locator(target('download')).evaluate(node => { node.dataset.agentExecutionId = '2' })) }, 'execution_mismatch')
  await scenario('download-refused', { acceptDownloads: false }, 'download_failed')
  await scenario('corrupt-output', { inject: after('download', async trial => {
    // Fault injection in this trial's private Playwright artifact, before staging.
    const artifact = await trial.downloads[0].path()
    const bytes = await readFile(artifact)
    bytes[0] = 0
    await writeFile(artifact, bytes)
  }) }, 'output_verification_failed')
  await scenario('collision', { inject: after('verify', trial => writeFile(join(trial.output, normal.compressed), sentinel, { flag: 'wx' })) }, 'output_collision')
  await scenario('unexpected-request', { inject: after('set_parameter', async trial => {
    await trial.page.evaluate(async () => {
      try { await fetch('/forbidden-recipe-probe') }
      catch { return }
      throw new Error('Unapproved request succeeded')
    })
    assert.equal(trial.network.rejected, 1)
  }) }, 'unexpected_network_request')
  await scenario('unexpected-navigation', { inject: after('set_parameter', async trial => {
    await assert.rejects(trial.page.goto(new URL('/en/', trial.address).href))
    assert.equal(trial.network.navigationBlocked, true)
  }) }, 'unexpected_navigation')
  report.passed = true
}
finally {
  await lab.close()
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n')
}
