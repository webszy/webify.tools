import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { metadataFixture, verifyMetadata } from './metadata-verify.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const id = 'remove-metadata'

// Compare all displayed RGBA samples in the isolated offline context. The
// orientation-6 fixture also has the same encoded scan without rotation.
async function comparePixels(blank, source, output) {
  const { orientation, width, height, encodedWidth, encodedHeight } = source
  assert.ok(orientation === 1 || orientation === 6)
  assert.deepEqual([width, height], orientation === 6 ? [encodedHeight, encodedWidth] : [encodedWidth, encodedHeight])
  if (orientation === 6) assert.ok(source.referenceData && encodedWidth !== encodedHeight)
  const pixels = await blank.evaluate(async ({ width, height, input, result, reference }) => {
    async function decode(bytes, w, h) {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))]), { imageOrientation: 'from-image' })
      try {
        if (image.width !== w || image.height !== h) throw new Error('Unexpected oriented dimensions')
        const ctx = new OffscreenCanvas(w, h).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, w, h).data
      }
      finally { image.close() }
    }
    const original = await decode(input, width, height)
    const cleaned = await decode(result, width, height)
    const unrotated = reference && await decode(reference, height, width)
    let varied = false
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = 4 * (y * width + x)
        const rotated = 4 * ((width - 1 - x) * height + y)
        for (let c = 0; c < 4; c++) {
          const sample = cleaned[offset + c]
          if (sample !== original[offset + c]) throw new Error('Display pixels changed')
          if (unrotated && sample !== unrotated[rotated + c]) throw new Error('Unexpected rotation')
          if (sample !== cleaned[c]) varied = true
        }
      }
    }
    if (!varied) throw new Error('Expected an asymmetric test image')
    return width * height
  }, {
    width, height, input: source.data.toString('base64'), result: output.toString('base64'),
    reference: orientation === 6 ? source.referenceData.toString('base64') : null,
  })
  assert.equal(pixels, width * height)
  return pixels
}

async function replacementProbe(session, button, path, input) {
  const { page, recipe, control, files } = session
  const [select, ready, submit, complete] = recipe.steps.slice(3)
  const previous = await button.elementHandle()
  try {
    await control('replace').click()
    await expectNoResult(session, { state: 'idle', 'input-revision': 2, 'execution-id': 1, 'input-type': null, 'applied-format': null })
    assert.equal(await page.locator('[data-agent-id="preview-download"]').count(), 0)
    await previous.evaluate(node => node.click())
    const bad = { name: 'MCP_SYNTH_truncated.png', data: files.lossless.data.subarray(0, 8) }
    await control(select.target).setInputFiles(await fixture(session, bad))
    await waitForState(session, ready, { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 3, 'execution-id': 1, 'input-type': null, 'applied-format': null })
    assert.ok(await control(submit.target).isDisabled())
    await control(select.target).setInputFiles(path)
    await waitForState(session, ready)
    await expectNoResult(session, { ...input, 'input-revision': 4, 'execution-id': 1, 'applied-format': null })
    await previous.evaluate(node => node.click())
  }
  finally { await previous.dispose() }
  // Cancel the new request at the first Vue update, before the small synthetic
  // image can finish processing. No sleeps or interception of the processor.
  const started = await control(submit.target).evaluate(async (node, cancel) => {
    node.click()
    await Promise.resolve()
    const root = node.closest('[data-agent-tool]')
    const { agentState, agentExecutionId, agentExecutionRevision } = root.dataset
    root.querySelector('[data-agent-id="' + cancel + '"]').click()
    return [agentState, agentExecutionId, agentExecutionRevision]
  }, complete.cancelTarget)
  assert.deepEqual(started, ['processing', '2', '4'])
  await expectNoResult(session, { ...input, state: 'cancelled', 'input-revision': 4, 'execution-id': 2, error: null })
  assert.ok(await control(submit.target).isEnabled())
  return { oldResultRevoked: true, damagedRejected: true, sameFileReselected: true, cancelled: true }
}

async function exercise(session, format, { orientation = 1, preview = false, replace = false } = {}) {
  const { recipe, control, root, page, blank, binding, deliver } = session
  const [select, ready, submit, complete, result, download, verify] = recipe.steps.slice(3)
  assert.deepEqual(recipe.parameters, {})
  assert.equal(submit.count, 1)
  assert.ok(submit.require.includes('fixedPolicy') && recipe.output.sameFormat && recipe.output.sameDimensions)
  assert.ok(!recipe.output.reencode && !recipe.output.anonymous)
  assert.ok(download.selectOne && download.count === 1 && download.recheckCurrentResult)
  for (const check of ['preserveEncodedImage', 'matchingOrientedDimensions', 'matchingDecodedPixels', 'minimalOrientationOnly', 'metadataAllowlist', 'preserveColorData']) {
    assert.ok(verify.require.includes(check))
  }

  const source = await metadataFixture(format, { orientation })
  const { mime, width, height, data } = source
  const slot = recipe.inputs[select.input]
  assert.ok(slot.count === 1 && slot.staticOnly && slot.mimeTypes.includes(mime))
  assert.ok(data.length >= slot.minBytes && data.length <= labLimits.bytes && width * height <= labLimits.pixels, 'resource_limit')
  await verifyImage(blank, source, data, source)
  const path = await fixture(session, source)
  const intact = async () => assert.ok(data.equals(await readFile(path)), 'source_changed')
  await intact()
  await control(select.target).setInputFiles(path)
  await waitForState(session, ready)
  const input = {
    'input-type': mime, 'input-width': width, 'input-height': height,
    'effective-format': mime, 'effective-width': width, 'effective-height': height,
  }
  await expectNoResult(session, { ...input, 'input-revision': 1, 'execution-id': 0, 'applied-format': null })
  await control(submit.target).click()
  await waitForState(session, complete)
  const applied = {
    'input-revision': 1, 'execution-id': 1, 'applied-width': width, 'applied-height': height,
    'applied-format': mime, outcome: recipe.output.outcome,
  }
  await expectAttributes(root, { ...input, ...applied, 'execution-revision': 1 })
  for (const target of result.targets) await expectAttributes(control(target), applied)
  const main = control(download.target)
  const task = await binding(main)
  let button = main
  if (preview) {
    await control('preview').click()
    button = page.getByRole('dialog').locator('[data-agent-id="' + download.previewTarget + '"]')
    await button.waitFor({ state: 'visible' })
    assert.deepEqual(await binding(button), task)
  }

  let verified, pixels
  const name = 'cleaned.' + (format === 'jpeg' ? 'jpg' : format)
  const output = await deliver(button, name, download, async bytes => {
    verified = await verifyMetadata(source, bytes)
    assert.deepEqual([verified.mime, verified.orientation, verified.width, verified.height], [mime, orientation, width, height])
    pixels = await comparePixels(blank, source, bytes)
    await intact()
    assert.deepEqual(await binding(button), task)
    assert.deepEqual(await binding(main), task)
  })
  if (preview) {
    await page.keyboard.press('Escape')
    await button.waitFor({ state: 'hidden' })
  }
  const recovery = replace ? await replacementProbe(session, main, path, input) : {}
  await intact()
  return { format, outcome: task.outcome, inputBytes: data.length, outputBytes: output.length, preview, verified, pixels, sourceIntact: true, ...recovery }
}

export async function runRemoveMetadata(trial) {
  await trial(id, session => exercise(session, 'jpeg', { orientation: 6, replace: true }))
  await trial(id, session => exercise(session, 'png', { preview: true }))
  await trial(id, session => exercise(session, 'webp'))
  await trial(id, session => exercise(session, 'jpeg', { preview: true }), { normal: true })
}
