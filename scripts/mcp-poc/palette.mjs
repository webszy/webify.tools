import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { decode, encode } from 'fast-png'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const toolId = 'palette-extractor'
const width = 40, height = 20
const colors = [
  { hex: '#ff0000', rgb: { r: 255, g: 0, b: 0 }, hsl: { h: 0, s: 100, l: 50 } },
  { hex: '#0000ff', rgb: { r: 0, g: 0, b: 255 }, hsl: { h: 240, s: 100, l: 50 } },
]

// Below the sampling limit, with fewer distinct primaries than requested
// slots and strictly decreasing populations. No quantizer approximation needed.
function sample(whiteOnly) {
  const data = new Uint8Array(width * height * 4).fill(255)
  for (let pixel = 0; pixel < width * height; pixel++) {
    const x = pixel % width
    if (whiteOnly) data.set([252, 252, 252], pixel * 4)
    else if (x >= 21) data.set(x < 34 ? [255, 0, 0] : [0, 0, 255], pixel * 4)
  }
  return Buffer.from(encode({ width, height, channels: 4, depth: 8, data }))
}

function validateRequest({ recipe, outputKind }, request) {
  const p = recipe.parameters
  assert.ok(Object.keys(request).every(key => Object.hasOwn(p, key)), 'parameter_mismatch')
  const { count = p.count.default, ignoreWhite = p.ignoreWhite.default, output = p.output.default } = request
  assert.ok(p.count.options.includes(count) && typeof ignoreWhite === 'boolean', 'parameter_mismatch')
  assert.ok(p.output.options.includes(output) && output === outputKind, 'unauthorized_output')
  if (output !== 'data') assert.ok(!Object.hasOwn(request, 'format'), 'parameter_mismatch')
  const format = request.format ?? p.format.default
  assert.ok(request.format !== null && p.format.options.includes(format), 'parameter_mismatch')
  return { count, ignoreWhite, format }
}

function expectedBinding({ count, ignoreWhite, format, revision, execution }, actual) {
  return {
    'input-revision': String(revision), 'execution-id': String(execution),
    'applied-count': String(count), 'applied-ignore-white': String(ignoreWhite), 'applied-format': format,
    'result-count': String(actual), outcome: actual ? 'palette' : 'empty',
  }
}

async function readList(session, task, step) {
  const { recipe, control, binding, root } = session
  const before = await binding()
  const actual = Number(before['result-count'])
  const { minItems, maxItems } = recipe.output.list
  assert.ok(Number.isSafeInteger(actual) && actual >= minItems && actual <= Math.min(task.count, maxItems))
  assert.deepEqual(before, expectedBinding(task, actual))
  await expectAttributes(root, {
    'effective-format': task.format, 'effective-count': task.count, 'effective-ignore-white': task.ignoreWhite,
  })
  const result = control(step.target)
  assert.equal(step.attribute, 'data-agent-member')
  assert.equal(await result.locator('[' + step.attribute + ']').count(), actual)
  const values = []
  for (let index = 0; index < actual; index++) {
    const member = result.locator('[' + step.attribute + '="' + (step.firstId + index) + '"]')
    assert.equal(await member.count(), 1)
    const text = await member.evaluate(node => {
      const child = node.firstChild
      return child?.nodeType === Node.TEXT_NODE && !child.nextSibling && child.length <= 32 ? child.data : null
    })
    assert.ok(text && Buffer.byteLength(text) <= 32)
    values.push(text)
  }
  assert.deepEqual(await binding(), before)
  return { ...task, outcome: before.outcome, actual, values }
}

function verifyExport(kind, bytes, values, layout) {
  assert.deepEqual(values, colors.map(color => color.hex))
  if (kind === 'png') {
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200, 220])
    const png = decode(bytes, { checkCrc: true })
    assert.deepEqual([png.width, png.height, png.depth], [layout.width, layout.height, 8])
    assert.ok([3, 4].includes(png.channels))
    // Read a complete scanline through the swatches, including both margins.
    const y = layout.top + Math.floor(layout.swatchHeight / 2)
    const spans = []
    for (let x = 0; x < png.width; x++) {
      const offset = (y * png.width + x) * png.channels
      const color = '#' + Buffer.from(png.data.subarray(offset, offset + 3)).toString('hex')
      if (png.channels === 4) assert.equal(png.data[offset + 3], 255)
      if (color !== spans.at(-1)?.color) spans.push({ x, color })
    }
    assert.deepEqual(spans, [
      { x: 0, color: '#ffffff' }, { x: layout.inset, color: values[0] },
      { x: 600, color: values[1] }, { x: 1200 - layout.inset, color: '#ffffff' },
    ])
    return
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (kind === 'json') {
    assert.deepEqual(JSON.parse(text), { colors, dominantColor: colors[0] })
    return
  }
  assert.equal(kind, 'css')
  // Strict inert text grammar, never apply this as a stylesheet.
  const lines = text.split('\n')
  assert.equal(lines.shift(), ':root {')
  assert.deepEqual(lines.splice(-2), ['}', ''])
  assert.deepEqual(lines.map((line, i) => {
    const match = /^ {2}--palette-(\d+): (#[0-9a-f]{6});$/.exec(line)
    assert.equal(match?.[1], String(i + 1))
    return match[2]
  }), values)
}

async function exercise(session) {
  const { recipe, outputKind, control, root, binding, deliver } = session
  const [select, initial, size, filter, notation, verify, settled, linked, read, download, checkFile] = recipe.steps.slice(3)
  assert.deepEqual(recipe.steps.slice(3).map(step => step.action), [
    'select_files', 'wait_for', 'set_parameter', 'set_parameter', 'set_parameter', 'verify',
    'wait_for', 'verify', 'read_result', 'download', 'verify_file',
  ])
  assert.equal(select.trigger, 'automatic')
  assert.equal(notation.when, 'dataOutput')
  assert.deepEqual(verify.readBack, ['effectiveCount', 'effectiveIgnoreWhite', 'effectiveFormat'])
  assert.deepEqual(linked.targets, [read.target])
  assert.ok(read.textOnly && read.recheckCurrentResult && !read.snapshots && recipe.output.treatTextAsUntrusted)
  assert.ok([download, checkFile].every(step => step.when === 'fileOutput'))
  const dataOnly = outputKind === 'data'
  const request = { output: outputKind, count: 8, ignoreWhite: true }
  const params = validateRequest(session, request)
  for (const invalid of [{ count: 7 }, { ignoreWhite: 1 }, { output: ['json', 'css'] }, { output: 'zip' },
    { format: dataOnly ? 'lab' : 'rgb' }, { output: dataOnly ? 'png' : 'data' }, { clipboard: true }]) {
    assert.throws(() => validateRequest(session, { ...request, ...invalid }), /parameter_mismatch|unauthorized_output/)
  }
  const { file } = recipe.inputs
  const original = sample(false)
  assert.ok(file.count === 1 && file.staticOnly && file.mimeTypes.includes('image/png'))
  assert.ok(original.length >= file.minBytes && original.length <= Math.min(file.maxBytes, labLimits.bytes))
  assert.ok(Math.max(width, height) <= Math.min(file.maxDimension, recipe.output.sampleMaxDimension))
  assert.ok(width * height <= Math.min(file.maxPixels, labLimits.pixels))
  const path = await fixture(session, { name: 'MCP_SYNTH_palette.png', data: original })
  const intact = async () => assert.deepEqual(await readFile(path), original)
  await intact()
  const choose = async (target, filePath) => {
    session.check()
    await control(target).setInputFiles(filePath)
  }
  await choose(select.target, path)
  await waitForState(session, initial)
  await expectAttributes(root, {
    'input-revision': 1, 'execution-id': 1, 'input-type': 'image/png', 'input-width': width, 'input-height': height,
  })
  if (dataOnly) {
    assert.equal(deliver, undefined)
    const defaults = await readList(session, { ...validateRequest(session, {}), revision: 1, execution: 1 }, read)
    assert.deepEqual(defaults.values, ['#ffffff', '#ff0000', '#0000ff'])
  }
  await control(size.target).selectOption(String(params.count))
  await expectAttributes(root, { 'execution-id': 2, 'effective-count': params.count })
  await control(filter.target).setChecked(params.ignoreWhite)
  const task = { ...params, revision: 1, execution: 3 }
  if (dataOnly) await control(notation.target).selectOption(params.format)
  else {
    assert.equal(params.format, read.fileVerificationOnly)
    assert.equal(await control(notation.target).inputValue(), verify.fileOutputRequiresFormat)
  }
  await expectAttributes(root, {
    'input-revision': task.revision, 'execution-id': task.execution, 'effective-count': params.count,
    'effective-ignore-white': params.ignoreWhite, 'effective-format': params.format,
  })
  await waitForState(session, settled)
  const result = await readList(session, task, read)
  assert.deepEqual(result.values, ['#ff0000', '#0000ff'])
  if (!dataOnly) {
    const { fileExports } = recipe.output
    const button = control(download.targets[fileExports.formats.indexOf(outputKind)])
    assert.ok(result.actual > 0)
    const current = await binding(button)
    assert.deepEqual(current, expectedBinding(result, result.actual))
    await expectAttributes(root, { 'effective-format': verify.fileOutputRequiresFormat })
    await deliver(button, 'palette.' + outputKind, download, async bytes => {
      assert.deepEqual(await binding(button), current)
      verifyExport(outputKind, bytes, result.values, fileExports.png)
      await intact()
    })
    return { output: outputKind, actual: result.actual, verified: checkFile[outputKind] }
  }

  const representations = [result]
  for (const [format, expected] of [
    ['rgb', ['rgb(255, 0, 0)', 'rgb(0, 0, 255)']],
    ['hsl', ['hsl(0, 100%, 50%)', 'hsl(240, 100%, 50%)']],
  ]) {
    validateRequest(session, { ...request, format })
    await control(notation.target).selectOption(format)
    await expectAttributes(root, { 'effective-format': format, 'execution-id': task.execution })
    const displayed = await readList(session, { ...task, format }, read)
    assert.deepEqual(displayed.values, expected)
    representations.push(displayed)
  }
  const white = sample(true)
  const replacement = await fixture(session, { name: 'MCP_SYNTH_white.png', data: white })
  await choose('replace-input', replacement)
  await waitForState(session, initial)
  const empty = await readList(session, { ...task, format: 'hsl', revision: 2, execution: 4 }, read)
  assert.deepEqual(empty.values, [])
  assert.equal(await control('empty').count(), 1)
  for (const id of download.targets) assert.equal(await control(id).count(), 0)
  assert.deepEqual(await readFile(replacement), white)
  const invalid = await fixture(session, { name: 'MCP_SYNTH_bad.png', data: Buffer.from('bad') })
  await choose('replace-input', invalid)
  await waitForState(session, initial, { error: 'invalid_input' })
  await expectNoResult(session, { 'input-revision': 3, 'execution-id': 4, 'result-count': null })
  await choose(select.target, path)
  await waitForState(session, initial)
  const recovered = await readList(session, { ...task, format: 'hsl', revision: 4, execution: 5 }, read)
  assert.deepEqual(recovered.values, representations.at(-1).values)
  await intact()
  return { output: 'local-data', representations, empty, recovered: true }
}

export async function runPalette(trial) {
  await trial(toolId, exercise)
  for (const outputKind of ['css', 'json', 'png']) await trial(toolId, exercise, { outputKind })
  await trial(toolId, exercise, { normal: true })
}
