import assert from 'node:assert/strict'

export async function expectAttributes(locator, expected) {
  const actual = await locator.evaluate((node, keys) => keys.map(key => node.getAttribute('data-agent-' + key)), Object.keys(expected))
  assert.deepEqual(actual, Object.values(expected).map(value => value === null ? null : String(value)), JSON.stringify(expected))
}

export async function expectNoResult({ root, control }, extra = {}) {
  await expectAttributes(root, { ...extra, outcome: null })
  for (const id of ['result', 'download']) assert.equal(await control(id).count(), 0)
}

// Only the original workspace may finish a wait. A host budget can shorten
// the recipe deadline, never disable it or cause a second submit.
export async function waitForState({ page, root, workspace, control, identity }, step, { error = null, remainingMs = step.timeoutMs } = {}) {
  const pending = [step.whileState ?? (step.state === 'ready' ? 'reading' : undefined)].flat()
  const timeout = Math.min(step.timeoutMs, remainingMs)
  try {
    assert.ok(Number.isFinite(timeout) && timeout > 0, 'Expected a bounded Playwright timeout')
    const finished = await page.waitForFunction(({ node, pending }) => !node.isConnected || !pending.includes(node.dataset.agentState),
      { node: workspace, pending }, { timeout })
    await finished.dispose()
  }
  catch (cause) {
    await identity()
    if (step.cancelTarget) {
      const state = await root.getAttribute('data-agent-state')
      if (pending.includes(state) && (!step.cancelWhile || state === step.cancelWhile)) {
        await control(step.cancelTarget).click({ timeout: 2000 })
      }
    }
    throw cause
  }
  await identity()
  await expectAttributes(root, { state: error ? 'error' : step.state, error })
}

// The HEIF preview has already finished. Observe only the next Worker and
// use the real cancel button without pausing network requests or the engine.
export async function submitAndCancel({ page, control }, submit, wait) {
  // Establish document idle before cancelling an in-flight Worker import.
  // Chromium can omit its final request event once the Worker is terminated.
  await page.waitForLoadState('networkidle', { timeout: 15000 })
  const [worker] = await Promise.all([
    page.waitForEvent('worker', { timeout: 10000 }),
    control(submit.target).click({ timeout: 5000 }),
  ])
  const [, pending] = await Promise.all([
    worker.waitForEvent('close', { timeout: 10000 }),
    control(wait.cancelTarget).evaluate((button, submitId) => {
      const root = button.closest('[data-agent-tool]')
      const { agentState, agentInputRevision, agentExecutionId, agentExecutionRevision } = root.dataset
      const old = root.querySelectorAll('[data-agent-id="result"], [data-agent-id="download"]').length
      const disabled = root.querySelector('[data-agent-id="' + submitId + '"]').disabled
      button.click()
      return [agentState, agentInputRevision, agentExecutionId, agentExecutionRevision, old, disabled]
    }, submit.target, { timeout: 5000 }),
  ])
  assert.deepEqual(pending, ['processing', '1', '1', '1', 0, true])
}
