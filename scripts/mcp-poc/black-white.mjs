import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { encode } from 'fast-png'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, waitForState } from './recipe-dom.mjs'

const toolId = 'make-picture-black-and-white'

// Known sRGB primaries, the two sides of the inclusive cutoff, and alpha controls.
// Large, block-aligned stripes let us check JPEG as well as PNG without using the processor.
const stripes = [
  [255, 0, 0, 255, 127], [0, 255, 0, 255, 220], [0, 0, 255, 255, 76],
  [159, 159, 159, 255, 159], [160, 160, 160, 255, 160],
  [0, 0, 0, 128, 0], [0, 0, 0, 0, 0], [255, 255, 255, 255, 255],
]

function sample() {
  const width = 1536
  const height = 64
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data.set(stripes[Math.floor(i % width * stripes.length / width)].slice(0, 4), i * 4)
  }
  return {
    width, height, mime: 'image/png', name: 'MCP_SYNTH_bw.png',
    data: Buffer.from(encode({ width, height, channels: 4, data })),
  }
}

function resolveParameters({ parameters }, request) {
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'parameter_mismatch')
  const option = key => {
    const { options, default: initial } = parameters[key]
    const match = options.find(item => item.value === (Object.hasOwn(request, key) ? request[key] : initial))
    assert.ok(match, 'parameter_mismatch')
    return match
  }
  const mode = option('mode')
  const format = option('format')
  const rule = parameters.threshold
  let threshold = null
  if (mode.value === rule.when) {
    threshold = Object.hasOwn(request, 'threshold') ? request.threshold : rule.default
    assert.ok(Number.isSafeInteger(threshold) && threshold >= rule.min && threshold <= rule.max
      && (threshold - rule.min) % rule.step === 0, 'parameter_mismatch')
  }
  else assert.ok(!Object.hasOwn(request, 'threshold'), 'parameter_mismatch')
  return { mode, format, threshold }
}

async function verifyPixels(blank, bytes, file, { format, threshold }) {
  const image = await verifyImage(blank, file, bytes, { width: file.width, height: file.height, mime: format.value })
  const expected = stripes.map(([, , , a, gray]) => {
    const channel = threshold === null ? gray : Number(gray >= threshold) * 255
    return format.alpha === 'preserve'
      ? [channel, a]
      : [Math.round(channel * a / 255 + 255 - a), 255]
  })
  const maxError = await blank.evaluate(async ({ buffer, expected }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(buffer), c => c.charCodeAt(0))]))
    try {
      const { width, height } = bitmap
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const { data } = ctx.getImageData(0, 0, width, height)
      let max = 0
      for (let i = 0; i < width * height; i++) {
        const [channel, alpha] = expected[Math.floor(i % width * expected.length / width)]
        if (data[i * 4 + 3] !== alpha) throw new Error('Wrong alpha')
        if (alpha) for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(data[i * 4 + c] - channel))
      }
      return max
    }
    finally { bitmap.close() }
  }, { buffer: bytes.toString('base64'), expected })
  assert.ok(maxError <= (format.value === 'image/png' ? 0 : 4), 'Unexpected grayscale, threshold or background')
  return { ...image, alpha: format.alpha, maxError }
}

async function setRange(range, values) {
  await range.evaluate((input, values) => {
    for (const value of values) {
      input.value = String(value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }, values)
}

async function exercise(session, request, name) {
  const { root, control, recipe, blank, deliver, identity } = session
  const plan = resolveParameters(recipe, request)
  const { mode, format, threshold } = plan
  const file = sample()
  const [select, initial, setMode, setThreshold, setFormat, confirm, settle, preview, download, completed, result, verify] = recipe.steps.slice(3)
  const slot = recipe.inputs[select.input]
  assert.ok(slot.mimeTypes.includes(file.mime) && file.data.length >= slot.minBytes && file.data.length <= Math.min(labLimits.bytes, slot.maxBytes))
  assert.ok(file.width > recipe.output.previewMaxDimension && file.width <= slot.maxDimension && file.height <= slot.maxDimension)
  assert.ok(file.width * file.height <= Math.min(labLimits.pixels, slot.maxPixels))
  const path = await fixture(session, file)
  await verifyImage(blank, file, file.data, file)
  const input = { 'input-revision': 1, 'execution-revision': 1, 'input-type': file.mime, 'input-width': file.width, 'input-height': file.height }
  const applied = { 'applied-mode': mode.value, 'applied-format': format.value, 'applied-threshold': threshold }
  const execution = async () => Number(await root.getAttribute('data-agent-execution-id'))
  const matches = async () => {
    await expectAttributes(root, { ...input, 'effective-mode': mode.value, 'effective-format': format.value, 'effective-threshold': threshold })
    for (const option of [mode, format]) {
      assert.ok(await control(option.readBack).isChecked())
      assert.equal(await control(option.readBack).inputValue(), option.value)
    }
    if (threshold === null) assert.equal(await control(setThreshold.target).count(), 0)
    else assert.equal(await control(setThreshold.target).inputValue(), String(threshold))
  }

  await control(select.target).setInputFiles(path)
  await waitForState(session, initial)
  await expectAttributes(root, { ...input, 'execution-id': 1, outcome: null })
  for (const step of [setMode, setThreshold, setFormat]) {
    if (step.when && step.when !== mode.value) continue
    const option = plan[step.parameter]
    if (step.commit === 'rangeInput') {
      const slider = control(step.target)
      for (const key of ['min', 'max', 'step']) assert.equal(await slider.getAttribute(key), String(recipe.parameters.threshold[key]))
      await setRange(slider, [option])
    }
    else {
      assert.equal(step.commit, 'clickOption')
      assert.equal(await control(option.target).count(), 1, 'unsupported_format')
      await control(option.target).click()
    }
  }
  assert.equal(confirm.action, 'verify')
  await matches()
  await waitForState(session, settle)
  await matches()
  const previewId = await execution()
  assert.ok(previewId > 1 || (mode.value === recipe.parameters.mode.default && format.value === recipe.parameters.format.default))
  for (const id of preview.targets) assert.equal(await control(id).count(), 1)
  assert.equal(await control('result').count(), 0)
  const confirmed = { ...input, ...applied, 'execution-id': previewId, 'preview-state': 'ready' }
  await expectAttributes(root, { ...confirmed, outcome: null })

  assert.ok(download.generate)
  let image
  await deliver(control(download.target), name, download, async bytes => {
    await waitForState(session, completed)
    await matches()
    const expected = {
      ...applied, 'input-revision': 1, 'execution-id': previewId + 1,
      'applied-width': file.width, 'applied-height': file.height, outcome: recipe.output.outcome,
    }
    await expectAttributes(root, expected)
    for (const id of result.targets) await expectAttributes(control(id), expected)
    assert.equal(verify.action, 'verify_file')
    image = await verifyPixels(blank, bytes, file, plan)
    assert.deepEqual(await readFile(path), file.data)
    await identity()
    await expectAttributes(root, expected)
  }, confirmed)
  const evidence = { mode: mode.value, threshold, previewId, exportId: previewId + 1, ...image }
  if (threshold !== null) {
    // Reverting a rapid change must not reinstate the previous full-resolution file.
    await setRange(control(setThreshold.target), [threshold + 1, threshold - 1, threshold])
    await waitForState(session, settle)
    await matches()
    await expectAttributes(root, { ...input, ...applied, outcome: null })
    assert.equal(await control('result').count(), 0)
    await expectAttributes(control(download.target), { outcome: null, 'execution-id': null })
    evidence.recomputedId = await execution()
    assert.ok(evidence.recomputedId > evidence.exportId)
  }
  return evidence
}

export async function runBlackWhite(trial) {
  await trial(toolId, async session => {
    for (const bad of [{ mode: 'grayscale', threshold: 0 }, { mode: 'gray' }, { format: 'image/gif' }, { quality: 80 },
      ...[-1, 256, 1.5, '128', null].map(threshold => ({ mode: 'binary', threshold }))]) {
      assert.throws(() => resolveParameters(session.recipe, bad), /parameter_mismatch/)
    }
    return exercise(session, { mode: 'binary', threshold: 160, format: 'image/png' }, 'binary.png')
  })
  await trial(toolId, session => exercise(session, { mode: 'grayscale', format: 'image/jpeg' }, 'gray.jpg'))
  await trial(toolId, session => exercise(session, {}, 'gray.png'), { normal: true })
}
