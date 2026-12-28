import assert from 'node:assert/strict'
import { imagePageLayout } from '../../app/processing/pdf-image/geometry.ts'
import { checkImages, checkSources, prepareImages, syntheticImage, verifyImagePdf } from './ordered-images.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const id = 'image-to-pdf'

async function convert(session, ordered, revision, previous, settings) {
  const { recipe, root, control, deliver, binding } = session
  const steps = recipe.steps
  const [paperStep, marginStep, confirm, submit, complete, result, download, verify] = steps.slice(6)
  assert.deepEqual(Object.keys(settings).sort(), Object.keys(recipe.parameters).sort())
  for (const { action, parameter, target, commit } of [paperStep, marginStep]) {
    assert.equal(action, 'set_parameter')
    assert.equal(commit, 'select')
    assert.ok(recipe.parameters[parameter].options.includes(settings[parameter]), 'parameter_mismatch')
    await control(target).selectOption(String(settings[parameter]))
  }
  const { paper, margin } = settings
  const current = async (execution) => {
    await checkImages(session, ordered, revision, execution)
    await expectAttributes(root, { 'effective-paper': paper, 'effective-margin': margin })
    assert.equal(await control(paperStep.target).inputValue(), paper)
    assert.equal(await control(marginStep.target).inputValue(), String(margin))
    await checkSources(ordered)
  }
  assert.ok(confirm.require.includes('allInputsAccepted') && submit.count === 1)
  await current(previous)
  await expectNoResult(session, { state: 'ready' })
  assert.ok(await control(submit.target).isEnabled())
  await control(submit.target).click()
  await waitForState(session, complete)
  const execution = previous + 1
  await current(execution)
  const button = control(download.target)
  const applied = {
    'input-revision': revision, 'execution-id': execution, 'page-count': ordered.length, outcome: recipe.output.outcome,
    'applied-paper': paper, 'applied-margin': margin, 'applied-order': ordered.map(file => file.serial).join(','),
  }
  await expectAttributes(root, { ...applied, 'execution-revision': revision })
  for (const target of result.targets) await expectAttributes(control(target), applied)
  const task = await binding(button)
  const expected = ordered.map(source => {
    const { pageSize: [width, height], drawing } = imagePageLayout(source.width, source.height, paper, margin)
    return { width, height, items: [{ source, ...drawing, y: height - drawing.y - drawing.height }] }
  })
  let checked
  await deliver(button, 'images-' + execution + '.pdf', download, async bytes => {
    assert.ok(verify.require.includes('oneImagePerPage') && verify.require.includes('matchingMargins'))
    assert.ok(bytes.length <= recipe.output.maxBytes)
    assert.equal(bytes.length, Number(task['output-bytes']))
    checked = await verifyImagePdf(bytes, expected)
    await current(execution)
  })
  await current(execution)
  return { revision, execution, paper, marginMm: margin, ...checked }
}

async function exercise(session, normal = false) {
  const { recipe, root, control } = session
  const [select, ready, order] = recipe.steps.slice(3)
  const files = await prepareImages(session, normal ? [syntheticImage(1, 128, 180)] : [
    syntheticImage(1, 176, 96), syntheticImage(2, 176, 96), syntheticImage(3, 96, 176),
  ])
  assert.equal(select.order, 'asRequested')
  assert.equal(order.action, 'confirm_order')
  const picker = control(select.target)
  await picker.setInputFiles(files.map(file => file.path))
  await waitForState(session, ready)
  await checkImages(session, files, 1, 0)
  await expectNoResult(session, {
    'effective-paper': recipe.parameters.paper.default, 'effective-margin': recipe.parameters.margin.default,
  })
  if (normal) return convert(session, files, 1, 0, { paper: 'a4', margin: 0 })

  const first = await convert(session, files, 1, 0, { paper: 'letter', margin: 10 })
  const previous = await control('download').elementHandle()
  const reordered = [files[1], files[0], files[2]]
  try {
    await control(order.moveUpPrefix + files[1].serial).click({ timeout: order.timeoutMs })
    await expectNoResult(session, { state: 'ready', 'applied-order': null })
    await checkImages(session, reordered, 2, 1)
    // Probe even a retained handle after moving two identically sized inputs.
    await previous.evaluate(node => node.click())
  }
  finally { await previous.dispose() }
  const second = await convert(session, reordered, 2, 1, { paper: 'fit', margin: 0 })
  for (const margin of ['10', '0']) {
    await control('margin').selectOption(margin)
    await expectNoResult(session, { state: 'ready', 'applied-order': null })
    await checkImages(session, reordered, 2, 2)
  }

  await control(order.removePrefix + files[0].serial).click()
  const remaining = [files[1], files[2]]
  await expectNoResult(session, { state: 'ready' })
  await checkImages(session, remaining, 3, 2)
  await picker.setInputFiles(files[0].path)
  await waitForState(session, ready)
  await checkImages(session, [...remaining, { ...files[0], serial: 4 }], 4, 2)
  await expectNoResult(session)

  // Cancel in the first Vue update after submission, before a page can finish.
  const [submit, complete] = recipe.steps.slice(9)
  const started = await control(submit.target).evaluate(async (button, target) => {
    button.click()
    await Promise.resolve()
    const workspace = button.closest('[data-agent-tool]')
    const { agentState, agentExecutionId, agentExecutionRevision } = workspace.dataset
    workspace.querySelector('[data-agent-id="' + target + '"]').click()
    return [agentState, agentExecutionId, agentExecutionRevision]
  }, complete.cancelTarget)
  assert.deepEqual(started, ['processing', '3', '4'])
  await expectNoResult(session, { state: 'cancelled', 'execution-id': 3 })
  await root.locator('[data-agent-id="' + complete.cancelTarget + '"]').waitFor({ state: 'detached', timeout: complete.timeoutMs })

  // Negative page probe outside the authorized generation flow. A valid
  // subset plus a bad item can never count as a complete successful input.
  await picker.setInputFiles([
    { name: files[0].name, mimeType: files[0].mime, buffer: files[0].data },
    { name: 'MCP_SYNTH_bad.png', mimeType: 'image/png', buffer: files[0].data.subarray(0, 12) },
  ])
  await waitForState(session, ready, { error: 'invalid_input' })
  await expectNoResult(session, { 'input-revision': 5, 'execution-id': 3, 'issue-count': 1 })
  assert.ok(await control('submit').isDisabled())
  await control('clear').click()
  await expectNoResult(session, { state: 'idle', 'input-revision': 6, 'file-count': 0 })
  await checkSources(files)
  return { outputs: [first, second], invalidatedOnReorder: true, removedAndReselected: true, cancelled: true, partialRejected: true, sourcesIntact: true }
}

export async function runImagePdf(trial) {
  await trial(id, exercise)
  await trial(id, session => exercise(session, true), { normal: true })
}
