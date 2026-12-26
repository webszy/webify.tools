import assert from 'node:assert/strict'
import { validateExecutionRecipe } from '../../app/agent/recipe.ts'
import { setQuality, waitState } from './compress-image-contract.mjs'
import { createLab } from './local-session.mjs'
import { exerciseRecipe, sdkCapabilities } from './recipe-host.mjs'

// The official MCP client supplies only the recipe. Reject invalid or missing
// data before launching Chrome, and never fall back to the local-only scenario.
export async function verifyRemoteRecipe(value, { testStale = false } = {}) {
  const checked = validateExecutionRecipe(value)
  assert.ok(checked.ok, 'Unapproved MCP recipe')
  const remoteRecipe = checked.recipe
  assert.equal(remoteRecipe.toolId, 'compress-image')
  assert.equal(remoteRecipe.page.locale, 'en')

  const lab = await createLab()
  try {
    const file = lab.files.normal
    const quality = 65
    const grant = { browser: true, output: true, files: [file], capabilities: sdkCapabilities }
    let stale = false
    const { result, trace } = await exerciseRecipe(lab, { remoteRecipe, locale: 'en', file, quality, grant }, {
      async afterStep(step, trial) {
        if (!testStale || step.action !== 'verify_file') return
        for (const next of [quality + 1, quality]) {
          await setQuality(trial.scope, next)
          const { root, controls } = await waitState(trial, 'stale')
          assert.equal(root['execution-id'], '1')
          assert.ok(!controls.download && !controls.result && !controls['preview-download'])
        }
        stale = true
      },
    })
    assert.equal(stale, testStale)
    if (testStale) trace.staleAfterRestore = stale
    assert.equal(result.status, 'delivered', result.errorCode ?? 'Delivery failed')
    assert.equal(result.recipeVersion, remoteRecipe.recipeVersion)
    assert.equal(result.outcome, 'compressed')
    assert.equal(result.format, 'image/jpeg')
    assert.deepEqual(result.dimensions, { width: file.width, height: file.height })
    assert.equal(result.inputSize, file.data.length)
    assert.ok(result.verified && result.outputCount === 1 && result.outputSize > 0 && result.outputSize < result.inputSize)
    assert.deepEqual(trace.binding, { inputRevision: 1, executionId: 1, executionRevision: 1, appliedMode: 'quality', appliedQuality: quality })
    assert.equal(trace.downloadEvents, 1)
    assert.ok(trace.closed)
    assert.equal(trace.network.httpAttempts, trace.network.local)
    assert.equal(trace.network.uploads + trace.network.markerHits + trace.network.rejected + trace.network.errors, 0)
    const originalPreserved = await lab.preserved(file)
    assert.ok(originalPreserved)
    return { browser: lab.browser.version(), result, trace, originalPreserved }
  }
  finally { await lab.close() }
}
