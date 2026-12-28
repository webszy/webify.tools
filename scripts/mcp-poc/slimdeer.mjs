import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import exifr from 'exifr'
import { inspectPng, pngSample, verifyPng } from './apng.mjs'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, submitAndCancel, waitForState } from './recipe-dom.mjs'

const toolId = 'compress-image-with-pngdeer'

async function jpegSample(blank, gray) {
  const common = { mime: 'image/jpeg', isAnimated: false, frames: 1 }
  if (gray) {
    // gray.jpg from: swift scripts/fixtures/pngdeer-jpegs.swift <empty-temporary-directory>
    // Keep this synthetic input so a verification host need not run external tools.
    const data = await readFile(new URL('fixtures/slimdeer-gray.jpg', import.meta.url))
    return { ...common, name: 'MCP_SYNTH_gray.jpg', width: 192, height: 128, orientation: 1, components: 1, data }
  }
  // The two perpendicular ramps distinguish rotations and reflections.
  const raw = await blank.evaluate(async () => {
    const canvas = new OffscreenCanvas(224, 144)
    const ctx = canvas.getContext('2d')
    const pixels = ctx.createImageData(canvas.width, canvas.height)
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        pixels.data.set([x, 1.6 * y, 240 - x, 255], 4 * (y * canvas.width + x))
      }
    }
    ctx.putImageData(pixels, 0, 0)
    const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 1 })
    return Array.from(new Uint8Array(await jpeg.arrayBuffer()))
  })
  // Orientation 6: a 90-degree clockwise display rotation.
  const app1 = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  const data = Buffer.concat([Buffer.from(raw.slice(0, 2)), app1, Buffer.from(raw.slice(2))])
  return { ...common, name: 'MCP_SYNTH_oriented.jpg', width: 144, height: 224, orientation: 6, components: 3, data }
}

// Only these bounded baseline/progressive JPEG fixtures are admitted. Read SOF
// independently of the page, then check actual display orientation by decoding.
export async function inspectJpeg(data, jpeg) {
  assert.equal(data.readUInt16BE(0), 0xffd8)
  assert.equal(data.readUInt16BE(data.length - 2), 0xffd9)
  for (let offset = 2; offset + 4 < data.length;) {
    assert.equal(data[offset], 255)
    const marker = data[offset + 1]
    assert.notEqual(marker, 0xda)
    const size = data.readUInt16BE(offset + 2)
    assert.ok(size >= 2 && offset + size + 2 <= data.length)
    if (marker === 0xc0 || marker === 0xc2) {
      const components = data[offset + 9]
      assert.equal(size, 8 + components * 3)
      assert.equal(data[offset + 4], jpeg.precision)
      assert.ok(jpeg.components.includes(components))
      const orientation = (await exifr.orientation(data)) ?? 1
      const h = data.readUInt16BE(offset + 5)
      const w = data.readUInt16BE(offset + 7)
      return { width: orientation >= 5 ? h : w, height: orientation >= 5 ? w : h, components, orientation, frames: 1, animated: false }
    }
    offset += size + 2
  }
  assert.fail('missing_host_capability')
}

async function verifyJpeg(blank, file, bytes, source, jpeg) {
  const info = await inspectJpeg(bytes, jpeg)
  assert.deepEqual(info, source)
  const error = await blank.evaluate(async ({ original, output, width, height, components }) => {
    async function decode(base64) {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))]))
      try {
        if (bitmap.width !== width || bitmap.height !== height) throw new Error('Orientation mismatch')
        const ctx = new OffscreenCanvas(width, height).getContext('2d')
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(0, 0, width, height).data
      }
      finally { bitmap.close() }
    }
    const source = await decode(original)
    const result = await decode(output)
    let sum = 0, max = 0
    for (let i = 0; i < result.length; i += 4) {
      if (components === 1 && (result[i] !== result[i + 1] || result[i] !== result[i + 2])) throw new Error('Grayscale changed')
      for (let channel = 0; channel < 3; channel++) {
        const delta = Math.abs(result[i + channel] - source[i + channel])
        sum += delta
        max = Math.max(max, delta)
      }
    }
    return { max, mean: sum / (width * height * 3) }
  }, { original: file.data.toString('base64'), output: bytes.toString('base64'), ...info })
  // Smooth gradients and the grayscale sawtooth have different block-edge
  // errors under automatic lossy recompression. Bounds apply to these samples.
  assert.ok(error.mean <= 5 && error.max <= (info.components === 1 ? 30 : 24), JSON.stringify(error))
  return { ...info, error }
}

function confirmPolicy(recipe, format, capabilities, request) {
  assert.deepEqual(recipe.parameters, {})
  assert.deepEqual(request, { strategy: recipe.output.strategy }, 'parameter_mismatch')
  const required = recipe.steps.find(step => step.capabilities).capabilities[format]
  assert.ok(required.every(name => capabilities.has(name)), 'missing_host_capability')
}

async function exercise(session, file, { cancel = false, preview = false, fallback = false } = {}) {
  const { recipe, root, blank, page, control, capabilities, network, binding, deliver } = session
  const [select, ready, confirm, submit, wait, verify, download, verifyFile] = recipe.steps.slice(3)
  const slot = recipe.inputs[select.input]
  assert.ok(file.data.length >= slot.minBytes && file.data.length <= Math.min(slot.maxBytes, labLimits.bytes))
  assert.ok(slot.mimeTypes.includes(file.mime))
  const jpeg = file.mime === 'image/jpeg'
  const source = jpeg ? await inspectJpeg(file.data, slot.jpeg) : inspectPng(file.data)
  assert.deepEqual([source.width, source.height, source.frames, source.animated], [file.width, file.height, file.frames, file.isAnimated])
  if (jpeg) assert.deepEqual([source.components, source.orientation], [file.components, file.orientation])
  assert.ok(Math.max(source.width, source.height) <= slot.maxDimension)
  assert.ok(source.width * source.height * source.frames <= Math.min(slot.maxCanvasFramePixels, labLimits.pixels))
  const format = jpeg ? 'jpeg' : source.animated ? 'apng' : 'png'
  const request = { strategy: 'automaticLossy' }
  for (const params of [{ quality: 80 }, { format: 'webp' }, { strategy: 'lossless' }]) {
    assert.throws(() => confirmPolicy(recipe, format, capabilities, { ...request, ...params }), /parameter_mismatch/)
  }
  for (const name of confirm.capabilities[format]) {
    const missing = new Set(capabilities)
    missing.delete(name)
    assert.throws(() => confirmPolicy(recipe, format, missing, request), /missing_host_capability/)
  }
  confirmPolicy(recipe, format, capabilities, request)
  await verifyImage(blank, file, file.data, file)
  const path = await fixture(session, file)
  const intact = async () => assert.ok((await readFile(path)).equals(file.data))
  const input = {
    'input-type': file.mime, 'input-animated': file.isAnimated, 'input-width': file.width,
    'input-height': file.height, 'input-bytes': file.data.length, 'input-revision': 1,
  }
  session.check()
  await control(select.target).setInputFiles(path)
  await waitForState(session, ready)
  await expectNoResult(session, { ...input, 'execution-id': 0, 'execution-revision': null })
  assert.equal(confirm.action, 'verify')
  confirmPolicy(recipe, format, capabilities, request)
  assert.equal(network.workersStarted, 0)
  assert.equal(submit.count, 1)
  const task = { 'execution-id': 1, 'execution-revision': 1 }
  if (cancel) {
    await submitAndCancel(session, submit, wait)
    assert.equal(network.workersStarted, 1)
    await expectNoResult(session, { ...input, ...task, state: 'cancelled' })
    await control('replace').click()
    await expectNoResult(session, { state: 'idle', 'input-revision': 2 })
    await control(select.target).setInputFiles(await fixture(session, session.files.broken))
    await waitForState(session, ready, { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 3, 'input-type': null })
    assert.ok(await control(submit.target).isDisabled())
    await control(select.target).setInputFiles(path)
    await waitForState(session, ready)
    await expectNoResult(session, { ...input, 'input-revision': 4, ...task })
    await intact()
    return { cancelled: true, workerClosed: true, invalidRejected: true, recovered: true }
  }

  await control(submit.target).click()
  await waitForState(session, wait)
  assert.equal(network.workersStarted, 1)
  const button = control(download.target)
  const expected = {
    'input-revision': 1, 'execution-id': 1, 'applied-width': file.width, 'applied-height': file.height,
    'applied-format': file.mime, outcome: fallback ? 'unchanged' : 'compressed',
  }
  await expectAttributes(root, { ...input, ...task, ...expected })
  for (const id of verify.targets) await expectAttributes(control(id), expected)
  const current = await binding(button)
  const size = Number(current['output-bytes'])
  assert.ok(size > 0 && (fallback ? size === file.data.length : size < file.data.length))
  assert.equal(current['saved-bytes'], String(file.data.length - size))

  let action = button
  if (preview) {
    await control('preview').click()
    action = page.getByRole('dialog').locator('[data-agent-id="preview-download"]')
    await action.waitFor({ state: 'visible' })
    assert.deepEqual(await binding(action), current)
  }
  assert.equal(verifyFile.action, 'verify_file')
  assert.ok(verifyFile[format].length)
  let verified
  const output = await deliver(action, file.name, download, async bytes => {
    assert.deepEqual(await binding(action), current)
    assert.equal(bytes.length, size)
    if (fallback) assert.ok(bytes.equals(file.data), 'Original fallback must be byte-identical')
    else assert.ok(bytes.length < file.data.length)
    await verifyImage(blank, file, bytes, file)
    verified = jpeg ? await verifyJpeg(blank, file, bytes, source, slot.jpeg) : verifyPng(file.data, bytes)
    await intact()
  })
  if (preview) {
    await page.keyboard.press('Escape')
    await action.waitFor({ state: 'hidden' })
  }
  await control('replace').click()
  await expectNoResult(session, { state: 'idle', 'input-revision': 2, ...task, 'applied-format': null, 'output-bytes': null })
  assert.equal(await page.locator('[data-agent-id="preview-download"]').count(), 0)
  await intact()
  return { format, outcome: current.outcome, inputBytes: file.data.length, outputBytes: output.length, preview, verified }
}

export async function runSlimdeer(trial) {
  for (const kind of ['png', 'apng', 'poster', 'tiny']) {
    await trial(toolId, session => exercise(session, pngSample(kind), { fallback: kind === 'tiny' }))
  }
  for (const gray of [false, true]) {
    await trial(toolId, async session => exercise(session, await jpegSample(session.blank, gray)))
  }
  await trial(toolId, session => exercise(session, pngSample('png'), { cancel: true }))
  await trial(toolId, session => exercise(session, pngSample('png'), { preview: true }), { normal: true })
}
