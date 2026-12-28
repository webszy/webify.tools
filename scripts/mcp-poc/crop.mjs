import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { encode } from 'fast-png'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const toolId = 'crop-image'

function grid() {
  const width = 160
  const height = 128
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Distinguishable 16px blocks, with transparent and half-opaque bands.
      const shade = Math.floor(x / 16) * 19 + Math.floor(y / 16) * 8
      data.set([shade, shade, shade, x < 32 ? 0 : x < 64 ? 128 : 255], 4 * (y * width + x))
    }
  }
  return { name: 'MCP_SYNTH_grid.png', width, height, mime: 'image/png', data: Buffer.from(encode({ data, width, height, channels: 4 })) }
}

function oriented({ width, height, data, mime }) {
  // EXIF APP1 Orientation 6: clockwise quarter turn, width and height swap.
  const header = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  return {
    name: 'MCP_SYNTH_oriented.jpg', mime, width: height, height: width,
    data: Buffer.concat([data.subarray(0, 2), header, data.subarray(2)]),
  }
}

function resolveParameters({ parameters }, file, request) {
  function requireMatch(valid) { assert.ok(valid, 'parameter_mismatch') }
  requireMatch(Object.keys(request).every(key => Object.hasOwn(parameters, key)))
  const option = key => {
    const rule = parameters[key]
    const value = Object.hasOwn(request, key) ? request[key] : rule.default
    const choice = rule.options.find(item => item.value === value)
    requireMatch(choice)
    return choice
  }
  const ratio = option('ratio')
  const format = option('format')
  const { rectangle: rect } = request
  const { fields, minEdge, minOffset } = parameters.rectangle
  requireMatch(rect && Object.keys(rect).length === fields.length && fields.every(key => Object.hasOwn(rect, key) && Number.isSafeInteger(rect[key])))
  const { x, y, width, height } = rect
  requireMatch(x >= minOffset && y >= minOffset && Math.min(width, height) >= Math.min(minEdge, file.width, file.height))
  requireMatch(x + width <= file.width && y + height <= file.height && (ratio.aspect === null || width / height === ratio.aspect))
  const rule = parameters.quality
  let quality = null
  if (rule.whenMime.includes(format.mimeType)) {
    quality = Object.hasOwn(request, 'quality') ? request.quality : rule.default
    requireMatch(Number.isSafeInteger(quality) && quality >= rule.min && quality <= rule.max && (quality - rule.min) % rule.step === 0)
  }
  else requireMatch(!Object.hasOwn(request, 'quality'))
  return { ratio, format, rect, quality }
}

async function verifyRegion(blank, bytes, file, { rect, format }) {
  const image = await verifyImage(blank, file, bytes, { ...rect, mime: format.mimeType })
  // Decode both *whole* files off-page. Index directly into the oriented source
  // array, independent of the page's preview, geometry and drawing operation.
  const maxError = await blank.evaluate(async ({ input, output, rect, matte }) => {
    async function decode(encoded) {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))]))
      try {
        const { width, height } = bitmap
        const ctx = new OffscreenCanvas(width, height).getContext('2d')
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(0, 0, width, height)
      }
      finally { bitmap.close() }
    }
    // Respect the editor's source decode semantics: in Chrome, ImageBitmap
    // can differ by 1 from HTMLImageElement for a JPEG before any crop.
    const image = new Image()
    image.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(input), c => c.charCodeAt(0))]))
    let source
    try {
      await image.decode()
      const { naturalWidth: width, naturalHeight: height } = image
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(image, 0, 0)
      source = ctx.getImageData(0, 0, width, height)
    }
    finally { URL.revokeObjectURL(image.src) }
    const result = await decode(output)
    let max = 0
    for (let y = 0; y < rect.height; y++) {
      for (let x = 0; x < rect.width; x++) {
        const src = 4 * ((y + rect.y) * source.width + x + rect.x)
        const dst = 4 * (y * result.width + x)
        const alpha = source.data[src + 3]
        if (result.data[dst + 3] !== (matte ? 255 : alpha)) throw new Error('Wrong alpha')
        for (let c = 0; c < 3; c++) {
          const value = source.data[src + c]
          const expected = matte ? Math.round(value * alpha / 255 + 255 - alpha) : value
          max = Math.max(max, Math.abs(result.data[dst + c] - expected))
        }
      }
    }
    return max
  }, { input: file.data.toString('base64'), output: bytes.toString('base64'), rect, matte: format.alpha === 'whiteBackground' })
  // The sole JPEG sample has aligned, flat grayscale blocks and quality 100.
  assert.ok(maxError <= (image.mime === 'image/png' ? 0 : 3), 'Unexpected source region or matte')
  return { ...image, alpha: format.alpha, maxError }
}

async function exercise(session, file, request, name) {
  const { recipe, page, blank, root, control, identity, deliver } = session
  const agent = await root.getAttribute('data-agent-mode') === 'agent'
  const [select, initial, validate, ...rest] = recipe.steps.slice(3)
  const [confirm, download, complete, verify, verifyFile] = rest.slice(-5)
  const actions = rest.slice(0, -5)
  const slot = recipe.inputs[select.input]
  assert.ok(slot.mimeTypes.includes(file.mime) && file.data.length >= slot.minBytes && file.data.length <= labLimits.bytes)
  assert.ok(Math.max(file.width, file.height) <= slot.maxDimension && file.width * file.height <= Math.min(labLimits.pixels, slot.maxPixels))
  await verifyImage(blank, file, file.data, file)
  const path = await fixture(session, file)
  await control(select.target).setInputFiles(path)
  await waitForState(session, initial)
  const input = { 'input-revision': 1, 'input-type': file.mime, 'input-width': file.width, 'input-height': file.height }
  await expectAttributes(root, { ...input, 'execution-id': 0, 'execution-revision': null, outcome: null })
  assert.equal(validate.action, 'verify')
  const plan = resolveParameters(recipe, file, request)
  const { ratio, format, rect, quality } = plan
  const attributes = prefix => Object.fromEntries(Object.entries({
    ...rect, ratio: ratio.value, format: format.mimeType, quality,
  }).map(([key, value]) => [prefix + '-' + key, value]))
  const confirmed = { ...input, ...attributes('effective'), 'execution-id': 0 }
  const fields = actions.filter(step => step.commit === 'fill')
  assert.equal(recipe.parameters.rectangle.validateAfter, 'allFields')
  for (const step of actions) {
    assert.equal(step.action, 'set_parameter')
    if (step.commit === 'clickOption') {
      const option = plan[step.parameter]
      await control(option.target).click()
      assert.ok(await control(option.readBack).isChecked())
      assert.equal(await control(option.readBack).inputValue(), option.value)
    }
    else if (step.commit === 'fill') {
      if (!agent) assert.equal(await control(step.target).count(), 0)
      else {
        await control(step.target).fill(String(rect[step.parameter.split('.')[1]]))
        if (step === fields.at(-1)) {
          await expectAttributes(root, { ...input, state: 'ready', error: null, 'execution-id': 0 })
          for (const field of fields) {
            const key = field.parameter.split('.')[1]
            assert.equal(await control(field.target).inputValue(), String(rect[key]))
            await expectAttributes(root, { ['effective-' + key]: rect[key] })
          }
        }
      }
    }
    else {
      assert.equal(step.commit, 'rangeInput')
      const slider = control(step.target)
      if (quality === null) assert.equal(await slider.count(), 0)
      else {
        for (const key of ['min', 'max', 'step']) assert.equal(await slider.getAttribute(key), String(recipe.parameters.quality[key]))
        if (Object.hasOwn(request, 'quality')) {
          const delta = quality - Number(await slider.inputValue())
          for (let i = 0; i < Math.abs(delta); i++) await slider.press(delta > 0 ? 'ArrowRight' : 'ArrowLeft')
        }
        assert.equal(await slider.inputValue(), String(quality))
      }
    }
  }
  assert.equal(confirm.action, 'verify')
  for (const id of confirm.targets) await control(id).waitFor({ state: 'visible' })
  assert.equal(await control('crop-region').locator('[data-agent-handle]').count(), 8)
  assert.equal(await control('result').count(), 0)
  await expectAttributes(root, { ...confirmed, state: 'ready', 'preview-zoom': 100 })
  if (agent) {
    await control('zoom').press('End')
    await page.setViewportSize({ width: 390, height: 844 })
    await expectAttributes(root, { ...confirmed, 'preview-zoom': 400 })
  }
  assert.ok(download.generate)
  let image
  const expected = { ...attributes('applied'), 'input-revision': 1, 'execution-id': 1, outcome: recipe.output.outcome }
  await deliver(control(download.target), name, download, async bytes => {
    await waitForState(session, complete)
    expected['output-bytes'] = bytes.length
    await expectAttributes(root, { ...input, ...attributes('effective'), ...expected, 'execution-revision': 1 })
    for (const id of verify.targets) await expectAttributes(control(id), expected)
    assert.equal(verifyFile.action, 'verify_file')
    image = await verifyRegion(blank, bytes, file, plan)
    assert.deepEqual(await readFile(path), file.data)
    await identity()
    await expectAttributes(root, expected)
  }, confirmed)
  if (agent) {
    await control('zoom').press('Home')
    await expectAttributes(root, { ...expected, 'preview-zoom': 100 })
    assert.ok(await control(download.target).isDisabled())
    if (quality !== null) await control('quality').press('ArrowLeft')
    else if (ratio.aspect) await control('format-jpg').click()
    else await control('crop-x').fill(String(rect.x - 1))
    await expectAttributes(root, { state: 'ready', outcome: null, 'applied-x': null })
    await expectAttributes(control(download.target), { 'execution-id': null, outcome: null })
    assert.equal(await control('result').count(), 0)
    if (quality !== null) await control('quality').press('ArrowRight')
    else if (ratio.aspect) await control(format.target).click()
    else await control('crop-x').fill(String(rect.x))
    await expectAttributes(root, { ...attributes('effective'), state: 'ready', outcome: null })
    for (const [key, invalid] of [['x', -1], ['y', 0.5], ['width', 0], ['height', file.height - rect.y + 1],
      ...(ratio.aspect ? [['width', rect.width - 1]] : [])]) {
      await control('crop-' + key).fill(String(invalid))
      await expectNoResult(session, { state: 'error', error: 'invalid_input', 'effective-x': null })
      await control('crop-' + key).fill(String(rect[key]))
      await expectAttributes(root, { ...attributes('effective'), state: 'ready', outcome: null })
    }
    await control('replace-input').setInputFiles(await fixture(session, session.files.broken))
    await waitForState(session, initial, { error: 'unsupported_format' })
    await expectNoResult(session, { 'input-revision': 2, 'input-width': null })
    await control('replace-input').setInputFiles(path)
    await waitForState(session, initial)
    await expectAttributes(root, { ...input, 'input-revision': 3, outcome: null, 'execution-id': 1 })
  }
  return { rect, ratio: ratio.value, quality, source: [file.width, file.height], dpr: await page.evaluate(() => devicePixelRatio), ...image }
}

export async function runCrop(trial) {
  await trial(toolId, async session => {
    const file = grid()
    const request = { rectangle: { x: 13, y: 29, width: 147, height: 99 }, format: 'png' }
    for (const bad of [{ rectangle: undefined }, { format: 'gif' }, { ratio: 'square' }, { quality: 80 }, { format: 'jpg', quality: 101 },
      { selector: 'subject' }, ...[{ x: -1 }, { width: 7 }, { height: 100 }, { y: 0.5 }, { scale: 2 }].map(delta => ({ rectangle: { ...request.rectangle, ...delta } }))]) {
      assert.throws(() => resolveParameters(session.recipe, file, { ...request, ...bad }), /parameter_mismatch/)
    }
    return exercise(session, file, request, 'free.png')
  }, { deviceScaleFactor: 2 })
  await trial(toolId, session => exercise(session, oriented(session.files.normal), {
    ratio: 'square', rectangle: { x: 16, y: 48, width: 144, height: 144 }, format: 'png',
  }, 'oriented.png'))
  await trial(toolId, session => exercise(session, grid(), {
    ratio: 'fourThree', rectangle: { x: 16, y: 16, width: 128, height: 96 }, format: 'jpg', quality: 100,
  }, 'matte.jpg'))
  await trial(toolId, session => exercise(session, grid(), {
    rectangle: { x: 0, y: 0, width: 160, height: 128 }, format: 'png',
  }, 'normal.png'), { normal: true })
}
