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
  const pending = step.state === 'ready' ? 'reading' : step.whileState
  const timeout = Math.min(step.timeoutMs, remainingMs)
  try {
    assert.ok(Number.isFinite(timeout) && timeout > 0, 'Expected a bounded Playwright timeout')
    const finished = await page.waitForFunction(({ node, pending }) => !node.isConnected || node.dataset.agentState !== pending,
      { node: workspace, pending }, { timeout })
    await finished.dispose()
  }
  catch (cause) {
    await identity()
    if (step.cancelTarget && await root.getAttribute('data-agent-state') === pending) await control(step.cancelTarget).click({ timeout: 2000 })
    throw cause
  }
  await identity()
  await expectAttributes(root, { state: error ? 'error' : step.state, error })
}
