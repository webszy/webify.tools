import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, inflateSync } from 'node:zlib'
import { decode, encode } from 'fast-png'
import { normalizeOpaqueHex } from '../../app/processing/png/composite.ts'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const toolId = 'app-icon-alpha-remover'
const iconName = 'MCP_SYNTH_icon.png'
const pixels = [[25, 75, 125, 0], [255, 0, 0, 128], [0, 80, 255, 255], [128, 165, 203, 64]]
const size = { width: 2, height: 2 }
const icon = Buffer.from(encode({ ...size, depth: 8, channels: 4, data: Uint8Array.from(pixels.flat()) }))

function background({ parameters }, request) {
  const option = parameters.background.options.find(item => item.value === request.background)
  assert.ok(option, 'parameter_mismatch')
  const custom = option.value === 'custom'
  assert.deepEqual(Object.keys(request).sort(), custom ? ['background', 'hex'] : ['background'], 'parameter_mismatch')
  if (!custom) return { option, color: option.color }
  assert.equal(typeof request.hex, 'string', 'parameter_mismatch')
  const color = normalizeOpaqueHex(request.hex)
  assert.ok(color && parameters.hex.digits.includes(request.hex.trim().replace(/^#/, '').length), 'parameter_mismatch')
  return { option, color }
}

// Check this synthetic fixture and the output independently of the site's PNG
// inspector and encoder. Accept only a header, contiguous IDAT and empty IEND.
export function structure(bytes, colorType, dimensions = size) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const chunks = []
  const idat = []
  for (let start = 8; start < bytes.length;) {
    const length = bytes.readUInt32BE(start)
    const end = start + 8 + length
    assert.ok(end + 4 <= bytes.length)
    assert.equal(crc32(bytes.subarray(start + 4, end)), bytes.readUInt32BE(end))
    const type = bytes.toString('latin1', start + 4, start + 8)
    if (type === 'IHDR') assert.equal(length, 13)
    if (type === 'IDAT') idat.push(bytes.subarray(start + 8, end))
    if (type === 'IEND') assert.equal(length, 0)
    chunks.push(type)
    start = end + 4
  }
  assert.match(chunks.join(','), /^IHDR,(IDAT,)+IEND$/)
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [dimensions.width, dimensions.height])
  assert.deepEqual([...bytes.subarray(24, 29)], [8, colorType, 0, 0, 0])
  return idat
}

// Only the known RGBA8, non-interlaced profile. Bound the actual scanlines
// and reject trailing streams before invoking the independent image decoder.
export function boundedRgbaDecode(bytes, { width, height }) {
  assert.ok(Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0)
  assert.ok(width * height <= labLimits.pixels && bytes.length <= labLimits.outputBytes, 'resource_limit')
  const compressed = Buffer.concat(structure(bytes, 6, { width, height }))
  const expected = height * (4 * width + 1)
  const { buffer, engine } = inflateSync(compressed, { maxOutputLength: expected, info: true })
  assert.equal(engine.bytesWritten, compressed.length)
  assert.equal(buffer.length, expected)
  const png = decode(bytes, { checkCrc: true })
  assert.deepEqual([png.width, png.height, png.channels, png.depth], [width, height, 4, 8])
  return png
}

async function verifyPixels(blank, bytes, color) {
  structure(bytes, 2)
  const decoded = await blank.evaluate(async data => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]))
    const { width, height } = bitmap
    try {
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      return { width, height, rgba: [...ctx.getImageData(0, 0, width, height).data] }
    }
    finally { bitmap.close() }
  }, bytes.toString('base64'))
  assert.deepEqual([decoded.width, decoded.height], [size.width, size.height])
  const matte = Buffer.from(color.slice(1), 'hex')
  for (const [index, pixel] of pixels.entries()) {
    const alpha = pixel[3]
    assert.equal(decoded.rgba[index * 4 + 3], 255)
    for (let c = 0; c < 3; c++) {
      const expected = Math.round((pixel[c] * alpha + matte[c] * (255 - alpha)) / 255)
      const delta = Math.abs(decoded.rgba[index * 4 + c] - expected)
      assert.ok(delta <= (alpha > 0 && alpha < 255 ? 1 : 0), 'unexpected composited channel')
    }
  }
}

async function exercise(session, request) {
  const { recipe, root, control, check, deliver, blank } = session
  const { option, color } = background(recipe, request)
  const { file } = recipe.inputs
  assert.ok(file.count === 1 && file.mimeTypes.includes('image/png') && file.staticOnly && file.checkCrc)
  assert.ok(icon.length >= file.minBytes && icon.length <= Math.min(labLimits.bytes, file.maxBytes))
  assert.ok(size.width * size.height <= Math.min(file.maxPixels, labLimits.pixels) && Math.max(size.width, size.height) <= file.maxDimension)
  structure(icon, 6)
  const path = await fixture(session, { name: iconName, data: icon })
  const [select, inspection, choice, custom, verify, encoded, binding, download, independent] = recipe.steps.slice(3)
  assert.deepEqual(recipe.steps.slice(3).map(step => step.action), [
    'select_files', 'wait_for', 'set_parameter', 'set_parameter', 'verify', 'wait_for', 'verify', 'download', 'verify_file',
  ])
  assert.equal(select.trigger, 'automatic')
  assert.ok((await readFile(path)).equals(icon))
  await control(select.target).setInputFiles(path)
  await waitForState(session, inspection)
  const source = {
    'input-revision': 1, 'input-type': 'image/png', 'input-width': size.width, 'input-height': size.height,
    'alpha-status': 'detected', 'execution-revision': 1,
  }
  await expectAttributes(root, { ...source, 'execution-id': 1, 'effective-color': '#FFFFFF', 'applied-color': '#FFFFFF' })
  assert.equal(choice.commit, 'clickOption')
  await control(option.target).click()
  assert.equal(custom.when, 'customBackground')
  if (option.value === 'custom') {
    await control(custom.target).fill(request.hex)
    await control(custom.target).blur()
    assert.equal(await control(custom.target).inputValue(), color)
  } else assert.equal(await control(custom.target).count(), 0)

  assert.ok(verify.require.includes('confirmedParameters'))
  const effective = { ...source, 'effective-background': option.value, 'effective-color': color }
  await expectAttributes(root, effective)
  const execution = Number(await root.getAttribute('data-agent-execution-id'))
  assert.equal(execution, color === '#FFFFFF' ? 1 : 2)
  await waitForState(session, encoded)
  async function confirmResult() {
    check()
    assert.ok(await control(option.readBack).isChecked())
    const applied = {
      'input-revision': 1, 'execution-id': execution, 'applied-color': color, 'applied-format': recipe.output.mimeType,
      'applied-width': size.width, 'applied-height': size.height, outcome: recipe.output.outcome,
    }
    await expectAttributes(root, { ...effective, ...applied, state: 'completed', error: null })
    for (const id of binding.targets) await expectAttributes(control(id), applied)
  }
  await confirmResult()
  const bytes = await deliver(control(download.target), 'opaque.png', download, async buffer => {
    assert.ok(independent.require.includes('pngStructureAndCrc') && independent.require.includes('compositePixels'))
    await expectAttributes(root, { 'output-bytes': buffer.length })
    await verifyPixels(blank, buffer, color)
    assert.ok((await readFile(path)).equals(icon))
    await confirmResult()
  })
  assert.ok((await readFile(path)).equals(icon))
  return { ...size, color, execution, bytes: bytes.length, colorType: 2, depth: 8, transparencyChunk: false, pixelsChecked: pixels.length, sourceIntact: true }
}

export async function runAlphaIcon(trial) {
  await trial(toolId, session => exercise(session, { background: 'white' }), { normal: true })
  await trial(toolId, session => exercise(session, { background: 'black' }))
  await trial(toolId, async session => {
    const { recipe, control } = session
    for (const bad of [{ background: 'white', hex: '#abc' }, { background: 'custom' }, { background: 'custom', hex: 'url(x)' },
      { background: 'custom', hex: '#ff0000ff' }, { background: 'custom', hex: 'red' }]) {
      assert.throws(() => background(recipe, bad), /parameter_mismatch/)
    }
    const result = await exercise(session, { background: 'custom', hex: '#aBc' })
    assert.equal(result.color, '#AABBCC')
    const hex = control('background-hex')
    const previous = await control('download').elementHandle()
    await hex.fill('#12')
    await expectNoResult(session, { state: 'error', error: 'invalid_input', 'effective-color': null, 'applied-color': null })
    assert.ok(await previous.isDisabled())
    await previous.evaluate(button => button.click())
    await previous.dispose()
    // One event loop turn: only the last effective color may survive debounce.
    const pending = await hex.evaluate(async input => {
      for (const color of ['#123', '#abc', '#456']) {
        input.value = color
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      // Observe the Vue update before yielding control to the debounce timer.
      await Promise.resolve()
      const root = input.closest('[data-agent-tool]')
      const { agentState, agentExecutionId, agentEffectiveColor } = root.dataset
      const controls = root.querySelectorAll('[data-agent-id="result"], [data-agent-id="download"]')
      return [agentState, agentExecutionId, agentEffectiveColor, controls.length]
    })
    const latest = result.execution + 3
    const finalColor = '#445566'
    assert.deepEqual(pending, ['processing', String(latest), finalColor, 0])
    await waitForState(session, recipe.steps.at(-4))
    const download = recipe.steps.at(-2)
    const button = control(download.target)
    const bound = await session.binding(button)
    assert.equal(bound['execution-id'], String(latest))
    assert.equal(bound['applied-color'], finalColor)
    await session.deliver(button, 'latest.png', download, async bytes => {
      assert.equal(bound['output-bytes'], String(bytes.length))
      await verifyPixels(session.blank, bytes, finalColor)
      assert.ok((await readFile(join(session.input, iconName))).equals(icon))
    })
    const corrupt = Buffer.from(icon)
    corrupt[32] ^= 1
    await control('replace-input').setInputFiles(await fixture(session, { name: 'MCP_SYNTH_bad.png', data: corrupt }))
    await waitForState(session, recipe.steps[4], { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 2, 'input-type': null, 'execution-id': latest })
    return { ...result, invalidDraftRejected: true, latest, finalColor, invalidReplacementRejected: true }
  })
}
