import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { encode } from 'fast-png'
import { exceedsPixelBudget, sheetDimensions } from '../../app/processing/sprite-normal-map/settings.ts'
import { boundedRgbaDecode, structure } from './alpha-icon.mjs'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const toolId = 'sprite-normal-map-generator'
const size = { width: 32, height: 32 }
// Identical top tiles share an edge but have different neighbors below.
// Their normals must agree even at the boundary when sheet mode is enabled.
const pixels = new Uint8Array(size.width * size.height * 4)
for (let y = 0; y < size.height; y++) {
  const value = (y < 16 ? y : 31 - y) * 16
  for (let x = 0; x < size.width; x++) {
    if (x < 16 || y < 16) pixels.set([value, value, value, 255], (y * size.width + x) * 4)
  }
}
const png = Buffer.from(encode({ ...size, data: pixels, depth: 8, channels: 4 }))

export function spriteRequest({ parameters, output }, dimensions, request) {
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'parameter_mismatch')
  const values = {}
  for (const [key, rule] of Object.entries(parameters)) {
    const value = Object.hasOwn(request, key) ? request[key] : rule.default
    if (rule.type === 'decimal') {
      assert.ok(Number.isFinite(value) && value >= rule.min && value <= rule.max, 'parameter_mismatch')
      // Do not round a different user task onto the HTML range control.
      const scale = 10 ** rule.precision
      const ticks = Math.round(value * scale)
      assert.ok(ticks / scale === value && (ticks - Math.round(rule.min * scale)) % Math.round(rule.step * scale) === 0, 'parameter_mismatch')
    } else if (rule.type === 'boolean') assert.equal(typeof value, 'boolean', 'parameter_mismatch')
    else if (rule.type === 'integer') {
      if (!request.sheet) {
        assert.ok(!Object.hasOwn(request, key), 'parameter_mismatch')
        continue
      }
      assert.ok(Number.isSafeInteger(value) && value >= rule.min, 'parameter_mismatch')
    } else {
      assert.equal(key, 'members')
      assert.ok(Array.isArray(value) && value.length >= rule.minItems && value.length <= rule.maxItems && new Set(value).size === value.length, 'parameter_mismatch')
      for (const kind of value) {
        const member = output.members.find(item => item.kind === kind)
        assert.ok(member && rule.allowed.includes(kind) && (!member.when || request.sheet === true), 'parameter_mismatch')
      }
    }
    values[key] = value
  }
  if (values.sheet) assert.ok(sheetDimensions(dimensions, String(values.frameWidth), String(values.frameHeight)), 'parameter_mismatch')
  assert.ok(!exceedsPixelBudget(dimensions, values.smoothing), 'resource_limit')
  return values
}

function checkNormals(data, { sheet, directx }) {
  for (let i = 0; i < pixels.length; i += 4) {
    assert.equal(data[i + 3], pixels[i + 3])
    if (!pixels[i + 3]) assert.deepEqual([...data.subarray(i, i + 3)], [128, 128, 255])
    const length = Math.hypot(data[i] - 127.5, data[i + 1] - 127.5, data[i + 2] - 127.5)
    assert.ok(data[i + 2] >= 127 && Math.abs(length - 127.5) <= 1)
  }
  // Rising and falling luminance on the Y axis. Neither may be flat.
  const green = y => data[4 * (size.width * y + 7) + 1]
  assert.ok(directx ? green(5) < 100 && green(26) > 155 : green(5) > 155 && green(26) < 100)
  if (sheet) {
    for (let y = 0; y < 16; y++) {
      const row = y * size.width * 4
      assert.deepEqual(data.subarray(row, row + 64), data.subarray(row + 64, row + 128))
    }
  }
}

export function checkFrameGrid(bytes, { width, height }, { frameWidth, frameHeight }) {
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const json = JSON.parse(source)
  const columns = width / frameWidth
  const count = columns * (height / frameHeight)
  assert.deepEqual(json, {
    width, height,
    animation: {
      frame_width: frameWidth, frame_height: frameHeight, columns, frame_count: count,
      delays_ms: Array.from({ length: count }, () => [100, 1]),
    },
  })
  assert.equal(source, JSON.stringify(json), 'ambiguous or non-compact frame metadata')
  // The encoder emits a regular grid, not an array of explicit x/y values.
  const { animation } = json
  const origins = []
  for (let i = 0; i < animation.frame_count; i++) {
    const x = (i % animation.columns) * animation.frame_width
    const y = Math.floor(i / animation.columns) * animation.frame_height
    assert.ok(x >= 0 && y >= 0 && x + frameWidth <= width && y + frameHeight <= height)
    origins.push([x, y])
  }
  return origins
}

function verifyGroup(group, values) {
  assert.deepEqual([...group.keys()].sort(), [...values.members].sort())
  for (const [kind, bytes] of group) {
    if (kind === 'frames') {
      assert.deepEqual(checkFrameGrid(bytes, size, values), [[0, 0], [16, 0], [0, 16], [16, 16]])
      continue
    }
    const { data } = boundedRgbaDecode(bytes, size)
    if (kind === 'normal') checkNormals(data, values)
    else {
      assert.equal(kind, 'color')
      assert.deepEqual([...data], [...pixels])
    }
  }
}

async function exercise(session, request) {
  const { recipe, root, control, deliverGroup } = session
  const values = spriteRequest(recipe, size, request)
  const requested = [...values.members]
  const { file } = recipe.inputs
  assert.ok(file.count === 1 && file.staticOnly && file.checkCrc && file.mimeTypes.includes('image/png'))
  assert.ok(png.length >= file.minBytes && png.length <= Math.min(labLimits.bytes, file.maxBytes))
  assert.ok(size.width * size.height <= labLimits.pixels)
  structure(png, 6, size)
  const path = await fixture(session, { name: 'MCP_SYNTH_sprite.png', data: png })
  assert.ok((await readFile(path)).equals(png))
  const [select, initial] = recipe.steps.slice(3)
  const [readBack, latest, binding, step, independent] = recipe.steps.slice(-5)
  assert.equal(select.trigger, 'automatic')
  await control(select.target).setInputFiles(path)
  await waitForState(session, initial)
  const source = {
    'input-revision': 1, 'execution-revision': 1, 'input-width': size.width, 'input-height': size.height, 'input-type': 'image/png',
  }
  await expectAttributes(root, { ...source, 'execution-id': 1 })
  const settings = recipe.steps.slice(5, -5)
  const grid = values.sheet ? { columns: size.width / values.frameWidth, rows: size.height / values.frameHeight } : { columns: null, rows: null }
  const attrs = { ...grid }
  for (const operation of settings) {
    assert.equal(operation.action, 'set_parameter')
    const { target, parameter, commit, when } = operation
    const field = control(target)
    if (when && !values[when]) {
      assert.equal(await field.count(), 0)
      attrs[target] = null
      continue
    }
    const value = values[parameter]
    attrs[target] = value
    if (commit === 'rangeInput') {
      for (const key of ['min', 'max', 'step']) assert.equal(await field.getAttribute(key), String(recipe.parameters[parameter][key]))
      if (request[parameter] !== undefined) await field.fill(String(value))
    } else if (commit === 'select') await field.selectOption(String(value))
    else if (commit === 'check') await field.setChecked(value)
    else {
      assert.equal(commit, 'blur')
      await field.fill(String(value))
      await field.blur()
    }
  }
  assert.ok(readBack.require.includes('confirmedParameters'))
  const byPrefix = prefix => Object.fromEntries(Object.entries(attrs).map(([key, value]) => [prefix + '-' + key, value]))
  const effective = { ...source, ...byPrefix('effective') }
  await expectAttributes(root, effective)
  const execution = Number(await root.getAttribute('data-agent-execution-id'))
  const changed = settings.some(({ parameter }) => values[parameter] !== recipe.parameters[parameter].default)
  assert.ok(changed ? execution > 1 : execution === 1)
  await waitForState(session, latest)
  const applied = {
    ...byPrefix('applied'), 'input-revision': 1, 'execution-id': execution, outcome: values.sheet ? 'sprite_sheet' : 'normal_map',
  }
  const members = requested.map(kind => {
    const { target, mimeType } = recipe.output.members.find(entry => entry.kind === kind)
    assert.ok(step.targets.includes(target))
    return { kind, step, button: control(target), name: kind + (mimeType === 'application/json' ? '.json' : '.png') }
  })
  async function check() {
    await expectAttributes(root, { ...effective, ...applied, state: 'completed', error: null })
    for (const { target, commit, parameter, when } of settings) {
      if (when && !values[when]) continue
      const field = control(target)
      if (commit === 'check') assert.equal(await field.isChecked(), values[parameter])
      else assert.equal(await field.inputValue(), String(values[parameter]))
    }
    for (const id of binding.targets) await expectAttributes(control(id), applied)
    assert.ok((await readFile(path)).equals(png))
  }
  await check()
  await control('zoom').selectOption('2')
  await check()
  const lengths = {}
  await deliverGroup({
    members, requested, check,
    async verify(group) {
      assert.ok(independent.require.includes('crossArtifactConsistency'))
      for (const [kind, bytes] of group) {
        await expectAttributes(root, { [kind + '-bytes']: bytes.length })
        lengths[kind] = bytes.length
      }
      verifyGroup(group, values)
      if (group.has('normal') && group.has('color')) {
        const swapped = new Map(group).set('normal', group.get('color')).set('color', group.get('normal'))
        assert.throws(() => verifyGroup(swapped, values), assert.AssertionError)
      }
    },
  })
  await check()
  return { ...size, execution, values, lengths, ...grid, pixelsChecked: size.width * size.height, sourceIntact: true }
}

export async function runSprite(trial) {
  const normal = { members: ['normal'] }
  await trial(toolId, session => exercise(session, normal), { normal: true })
  await trial(toolId, session => exercise(session, { ...normal, strength: 1.55 }))
  await trial(toolId, async session => {
    const { control, recipe } = session
    const result = await exercise(session, {
      strength: 1.65, detail: 5.95, smoothing: 0.75, volume: 1.25, directx: true, sheet: true,
      frameWidth: 16, frameHeight: 16, members: ['normal', 'color', 'frames'],
    })
    const buttons = await Promise.all(recipe.steps.at(-2).targets.map(id => control(id).elementHandle()))
    await control('frame-width').fill('7')
    await expectNoResult(session, { state: 'error', error: 'invalid_input', 'applied-strength': null, 'effective-columns': null })
    for (const button of buttons) {
      assert.ok(await button.isDisabled())
      await button.evaluate(node => node.click())
      await button.dispose()
    }
    await control('frame-width').fill('16')
    await waitForState(session, recipe.steps.at(-4))
    const restored = await session.binding(control('download-normal'))
    assert.ok(Number(restored['execution-id']) > result.execution)
    const pending = await control('strength').evaluate(async input => {
      for (const value of ['2.15', '1.65']) {
        input.value = value
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await Promise.resolve()
      const node = input.closest('[data-agent-tool]')
      return [node.dataset.agentState, node.dataset.agentExecutionId, node.querySelectorAll('[data-agent-id="result"],[data-agent-id^="download-"]').length]
    })
    const latest = Number(restored['execution-id']) + 2
    assert.deepEqual(pending, ['processing', String(latest), 0])
    await waitForState(session, recipe.steps.at(-4))
    for (const id of recipe.steps.at(-2).targets) {
      const group = await session.binding(control(id))
      assert.deepEqual(group, { ...restored, 'execution-id': String(latest) })
    }
    const corrupt = Buffer.from(png)
    corrupt[32] ^= 1
    await control('replace-input').setInputFiles(await fixture(session, { name: 'MCP_SYNTH_corrupt.png', data: corrupt }))
    await waitForState(session, recipe.steps[4], { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 2, 'input-type': null, 'execution-id': latest })
    for (const id of recipe.steps.at(-2).targets) assert.equal(await control(id).count(), 0)
    return { ...result, invalidGridBlocked: true, swappedRejected: true, invalidReplacementRejected: true, latest }
  })
}
