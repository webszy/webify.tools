import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { decode } from 'fast-png'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, submitAndCancel, waitForState } from './recipe-dom.mjs'

const toolId = 'heic-to-jpg'
// Apple ImageIO, public.heic, quality .95, 128x80 sRGB, four 64x40 gray
// blocks (30,85,145,215). Right adds alpha (255,255,128,0), orientation
// 6 and a mif1 major brand. Pair adds gray (210,110,70,20) and sets pitm
// to item 3, leaving item 1 first. Only these reviewed inputs may run here.
const grid = { name: 'heic-grid.heic', sha: '02df305f43bf111b1b91553882e1204ed1f5b65ac21b50b5efd5d5e37277e2fe' }
const right = { name: 'heic-right.heif', sha: '073ce781b0482619e97011dd95becb305d59326348071adf263572e6c271df58' }
const pair = { name: 'heic-pair.heic', sha: 'ce14e15c18b63ca5be742778b43654527f91b665e235c686417033f5cf60f2de' }

function authorize({ recipe, capabilities }, request) {
  assert.ok(recipe.requiredCapabilities.every(key => capabilities.has(key)), 'missing_host_capability')
  assert.deepEqual(recipe.parameters, {})
  assert.equal(recipe.inputs.file.selection, 'firstDecoderImage')
  assert.equal(recipe.inputs.file.allImages, false)
  assert.deepEqual(request, { selection: recipe.inputs.file.selection }, 'parameter_mismatch')
}

async function source(session, sample) {
  const slot = session.recipe.inputs.file
  const url = new URL('./fixtures/' + sample.name, import.meta.url)
  const { size } = await stat(url)
  assert.ok(size >= slot.minBytes && size <= labLimits.bytes)
  const data = await readFile(url)
  assert.equal(createHash('sha256').update(data).digest('hex'), sample.sha)
  const images = sample === pair ? 2 : 1
  const pixels = 128 * 80 * images
  assert.ok(128 <= slot.maxDimension && pixels <= Math.min(slot.maxPixels, labLimits.pixels))
  // Bound the lab's input/output buffers and working surfaces before decoding.
  assert.ok(size + labLimits.outputBytes + pixels * 4 * 8 <= 16 * 1024 * 1024, 'resource_limit')
  assert.equal(data.toString('ascii', 4, 8), 'ftyp')
  const brand = data.toString('ascii', 8, 12)
  const mime = slot.containers.find(format => format.brands.includes(brand))?.mimeType
  assert.equal(mime, sample === right ? 'image/heif' : 'image/heic')
  assert.ok(slot.mimeTypes.includes(mime))
  const rotation = sample === right ? 3 : 0
  assert.ok(data.indexOf('irot') > 0 && data.indexOf('pitm') > 0)
  assert.equal(data[data.indexOf('irot') + 4], rotation)
  assert.equal(data.readUInt16BE(data.indexOf('pitm') + 8), sample === pair ? 3 : 1)
  const path = await fixture(session, { name: 'MCP_SYNTH_' + sample.name, data })
  const reference = join(session.input, 'reference.png')
  // macOS system ImageIO decodes the first image in storage orientation.
  // This is an independent reference only, never the tool output.
  try {
    await promisify(execFile)('/usr/bin/sips', ['-s', 'format', 'png', path, '--out', reference], { timeout: 10000, maxBuffer: 4096 })
  }
  catch { assert.fail('missing_host_capability: HEIF reference decoder') }
  assert.ok((await stat(reference)).size <= labLimits.outputBytes)
  const png = decode(await readFile(reference), { checkCrc: true })
  await unlink(reference)
  assert.deepEqual([png.width, png.height, png.depth, png.channels], [128, 80, 8, rotation ? 4 : 3])
  const width = rotation ? 80 : 128, height = rotation ? 128 : 80
  const expected = new Uint8Array(width * height)
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const block = Number(x >= 64) + 2 * Number(y >= 40)
      const index = y * png.width + x
      const offset = index * png.channels
      const alpha = png.channels === 4 ? png.data[offset + 3] : 255
      assert.equal(alpha, rotation ? [255, 255, 128, 0][block] : 255)
      const gray = png.data[offset]
      // Guard against a host selecting the second image or silently rotating.
      if (alpha) assert.ok(Math.abs(gray - [30, 85, 145, 215][block]) <= 1)
      const target = rotation ? x * width + (width - 1 - y) : index
      expected[target] = Math.round(gray * alpha / 255 + 255 - alpha)
    }
  }
  return { path, data, expected, width, height, mime, images, rotation }
}

async function verifyJpeg(blank, file, bytes, output) {
  const { width, height } = file
  const info = await verifyImage(blank, file, bytes, { width, height, mime: output.mimeType })
  assert.equal(info.mime, 'image/jpeg')
  const maxError = await blank.evaluate(async ({ encoded, reference }) => {
    const unpack = value => Uint8Array.from(atob(value), c => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([unpack(encoded)]))
    try {
      const { width, height } = bitmap
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const pixels = ctx.getImageData(0, 0, width, height).data
      const expected = unpack(reference)
      let max = 0
      for (let i = 0; i < expected.length; i++) {
        if (pixels[i * 4 + 3] !== 255) throw new Error('Expected opaque JPEG')
        for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(pixels[4 * i + c] - expected[i]))
      }
      return max
    }
    finally { bitmap.close() }
  }, { encoded: bytes.toString('base64'), reference: Buffer.from(file.expected).toString('base64') })
  // Only for these JPEG-block-aligned, flat gray fixtures at fixed quality .92.
  assert.ok(maxError <= 4, 'Wrong selected image, orientation, matte or pixels')
  return { ...info, maxError, inputType: file.mime, irot: file.rotation, images: file.images }
}

async function exercise(session, sample, cancel = false) {
  const { page, control, recipe, root, binding, blank, deliver, network } = session
  const [select, ready, confirm, submit, complete, result, download, verify] = recipe.steps.slice(3)
  assert.deepEqual(recipe.steps.slice(3).map(step => step.action),
    ['select_files', 'wait_for', 'verify', 'click', 'wait_for', 'verify', 'download', 'verify_file'])
  const intent = { selection: 'firstDecoderImage' }
  authorize(session, intent)
  for (const bad of [{ selection: 'all' }, { selection: 'primary' }, { quality: 50 }, { background: 'black' }, { format: 'png' }]) {
    assert.throws(() => authorize(session, { ...intent, ...bad }), /parameter_mismatch/)
  }
  const missing = new Set(session.capabilities)
  missing.delete('heifDecodeVerification')
  assert.throws(() => authorize({ recipe, capabilities: missing }, intent), /missing_host_capability/)
  const start = performance.now()
  const remainingMs = () => labLimits.time - (performance.now() - start)
  const file = await source(session, sample)
  const intact = async () => assert.ok((await readFile(file.path)).equals(file.data))
  const { output } = recipe
  const effective = {
    'input-type': file.mime, 'input-width': file.width, 'input-height': file.height, 'preview-format': output.previewOnly,
    'effective-width': file.width, 'effective-height': file.height,
    'effective-format': output.mimeType, 'effective-quality': output.fixedEncoderQuality,
  }
  async function choose(revision, previous) {
    await intact()
    session.check()
    await control(select.target).setInputFiles(file.path)
    await waitForState(session, ready, { remainingMs: remainingMs() })
    await expectNoResult(session, { ...effective, 'input-revision': revision, 'execution-id': previous, 'applied-format': null })
    for (const target of confirm.targets) assert.ok(await control(target).isVisible())
    for (const target of confirm.absent) assert.equal(await control(target).count(), 0)
    assert.ok(await control(submit.target).isEnabled())
  }
  await choose(1, 0)
  assert.equal(network.workersStarted, 1)
  assert.equal(submit.count, 1)
  const identity = { 'input-revision': 1, 'execution-id': 1, 'execution-revision': 1 }
  if (cancel) {
    await submitAndCancel(session, submit, complete)
    assert.equal(network.workersStarted, 2)
    await expectNoResult(session, { ...identity, state: 'cancelled', error: null })
    await intact()
    return { cancelled: true, workerClosed: true }
  }
  await control(submit.target).click()
  await waitForState(session, complete, { remainingMs: remainingMs() })
  assert.equal(network.workersStarted, 2)
  const expected = {
    'input-revision': 1, 'execution-id': 1, outcome: output.outcome, 'applied-format': output.mimeType,
    'applied-quality': output.fixedEncoderQuality, 'applied-width': file.width, 'applied-height': file.height,
  }
  await expectAttributes(root, { ...effective, ...identity, ...expected })
  for (const id of result.targets) await expectAttributes(control(id), expected)
  const snapshot = await binding(control(download.target))
  if (sample === grid) {
    await control('preview').click()
    const button = page.locator('[role="dialog"] [data-agent-id="preview-download"]')
    await button.waitFor()
    assert.deepEqual(await binding(button), snapshot)
    await page.keyboard.press('Escape')
    await button.waitFor({ state: 'hidden' })
  }
  let evidence
  await deliver(control(download.target), 'converted.jpg', download, async bytes => {
    assert.equal(verify.action, 'verify_file')
    assert.equal(snapshot['output-bytes'], String(bytes.length))
    evidence = await verifyJpeg(blank, file, bytes, output)
    await intact()
    assert.deepEqual(await binding(control(download.target)), snapshot)
    assert.ok(remainingMs() > 0)
  })
  if (sample === grid) {
    await control('replace').click()
    await expectNoResult(session, { state: 'idle', 'input-revision': 2, 'input-type': null })
    const bad = await fixture(session, { name: 'MCP_SYNTH_broken.heic', data: Buffer.from('invalid') })
    await control(select.target).setInputFiles(bad)
    await waitForState(session, ready, { error: 'input_read_failed', remainingMs: remainingMs() })
    await expectNoResult(session, { 'input-revision': 3, 'input-type': null, 'execution-id': 1 })
    if (await root.getAttribute('data-agent-mode') === 'agent') assert.ok(await control(submit.target).isDisabled())
    await control('replace').click()
    await choose(5, 1)
  }
  await intact()
  return evidence
}

export async function runHeic(trial) {
  for (const sample of [grid, right, pair]) await trial(toolId, session => exercise(session, sample))
  await trial(toolId, session => exercise(session, grid, true))
  await trial(toolId, session => exercise(session, grid), { normal: true })
}
