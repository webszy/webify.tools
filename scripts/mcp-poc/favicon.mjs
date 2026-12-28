import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { encode } from 'fast-png'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { verifyFavicon } from './favicon-verify.mjs'

const id = 'favicon-generator'

export function faviconPlan({ parameters }, request) {
  const valid = condition => assert.ok(condition, 'parameter_mismatch')
  valid(Object.keys(request).every(key => Object.hasOwn(parameters, key)))
  const plan = {}
  for (const [key, rule] of Object.entries(parameters)) {
    const supplied = Object.hasOwn(request, key)
    if (rule.when && rule.when !== plan.output && rule.when !== plan.background) {
      valid(!supplied)
      continue
    }
    const value = supplied ? request[key] : rule.default
    switch (rule.type) {
      case 'enum':
        valid(rule.options.some(o => (o.value ?? o) === value))
        break
      case 'integer':
        valid(Number.isSafeInteger(value) && value >= rule.min && value <= rule.max && (value - rule.min) % rule.step === 0)
        break
      case 'hexColor':
        valid(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
        break
      case 'text':
        valid(typeof value === 'string' && value.isWellFormed() && value.length <= rule.maxLength
          && !/[\r\n]/.test(value) && !value.includes(String.fromCharCode(0)))
        break
      default: assert.fail('parameter_mismatch')
    }
    plan[key] = rule.type === 'hexColor' ? value.toLowerCase() : value
  }
  return plan
}

// Solid wide fixtures let every icon be checked against a known source, padding,
// contain vs cover behavior and the Apple/maskable opaque fallback.
function sample(vector) {
  const width = 128
  const height = 64
  const color = vector ? '#319d52' : '#263bad'
  const rgba = [...Buffer.from(color.slice(1), 'hex'), 255]
  const data = vector
    ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" onload="void 0">
        <image href="https://favicon-fixture.invalid/image.png"/>
        <rect width="${width}" height="${height}" fill="${color}"/></svg>`)
    : Buffer.from(encode({ width, height, channels: 4, data: Buffer.alloc(width * height * 4, Buffer.from(rgba)) }))
  return {
    width, height, data, color, rgba, mime: vector ? 'image/svg+xml' : 'image/png',
    name: 'MCP_SYNTH_favicon.' + (vector ? 'svg' : 'png'),
  }
}

function checkPixels(file, plan, { width, data }, name) {
  const pixel = (x, y) => [...data.slice((width * y + x) * 4, (width * y + x + 1) * 4)]
  const center = width / 2
  assert.deepEqual(pixel(center, center), file.rgba)
  const special = name.startsWith('apple-') || name.includes('-maskable-')
  const matte = plan.color ? [...Buffer.from(plan.color.slice(1), 'hex'), 255] : special ? [255, 255, 255, 255] : [0, 0, 0, 0]
  if (plan.padding * width >= 200) assert.deepEqual(pixel(0, 0), matte)
  if (width >= 180 && !name.includes('-maskable-')) {
    const edge = Math.round(width * plan.padding / 100)
    assert.deepEqual(pixel(edge + 2, center), file.rgba)
    if (edge >= 3) assert.deepEqual(pixel(edge - 3, center), matte)
    assert.deepEqual(pixel(center, edge + 3), !special && plan.fit === 'cover' ? file.rgba : matte)
  }
}

async function exercise(session, request, vector) {
  const { recipe, root, control, blank, deliver, outputKind } = session
  const plan = faviconPlan(recipe, request)
  assert.equal(plan.output, outputKind)
  const file = sample(vector)
  const [select, initial] = recipe.steps.slice(3)
  const [confirm, settle, preview, download, completed, result, verify] = recipe.steps.slice(-7)
  const slot = recipe.inputs[select.input]
  assert.ok(slot.mimeTypes.includes(file.mime) && file.data.length >= slot.minBytes
    && file.data.length <= Math.min(labLimits.bytes, vector ? slot.svg.maxBytes : slot.maxBytes))
  assert.ok(file.width * file.height <= Math.min(labLimits.pixels, slot.maxPixels) && Math.max(file.width, file.height) <= slot.maxDimension)
  if (!vector) await verifyImage(blank, file, file.data, file)
  const path = await fixture(session, file)
  const input = { 'input-revision': 1, 'execution-revision': 1, 'input-type': file.mime, 'input-width': file.width, 'input-height': file.height }
  await control(select.target).setInputFiles(path)
  await waitForState(session, initial)
  await expectAttributes(root, { ...input, 'execution-id': 1, outcome: null })

  const expected = { ...plan }
  const active = recipe.steps.filter(step => step.action === 'set_parameter' && Object.hasOwn(plan, step.parameter))
  for (const { parameter, target, commit } of active) {
    const rule = recipe.parameters[parameter]
    const value = plan[parameter]
    if (commit === 'clickOption') {
      await control(rule.options.find(o => o.value === value).target).click()
    } else if (commit === 'blur') {
      const field = control(target)
      assert.equal(await field.getAttribute('maxlength'), String(rule.maxLength))
      await field.fill(value)
      await field.blur()
      expected[parameter] = value.trim() || await field.getAttribute('placeholder')
      assert.ok(expected[parameter])
    } else {
      assert.ok(['rangeInput', 'colorInput'].includes(commit))
      if (commit === 'rangeInput') {
        for (const key of ['min', 'max', 'step']) assert.equal(await control(target).getAttribute(key), String(rule[key]))
      }
      await control(target).evaluate((field, value) => {
        field.value = value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }, String(value))
    }
  }
  const revision = Number(await root.getAttribute('data-agent-effective-manifest-revision'))
  const attrs = prefix => ({
    [prefix + '-fit']: plan.fit, [prefix + '-padding']: plan.padding, [prefix + '-background']: plan.background,
    [prefix + '-color']: plan.color ?? null, [prefix + '-manifest-revision']: revision,
    [prefix + '-theme-color']: plan.themeColor ?? recipe.parameters.themeColor.default,
    [prefix + '-background-color']: plan.backgroundColor ?? recipe.parameters.backgroundColor.default,
  })
  async function confirmValues() {
    await expectAttributes(root, { ...input, ...attrs('effective') })
    for (const { parameter, commit, target } of active) {
      const value = plan[parameter]
      if (commit === 'clickOption') {
        const radio = control(recipe.parameters[parameter].options.find(o => o.value === value).readBack)
        assert.equal(await radio.inputValue(), value)
        assert.ok(await radio.isChecked())
      } else assert.equal(await control(target).inputValue(), String(value))
    }
    if (!plan.color) assert.equal(await control('color').count(), 0)
  }
  assert.equal(confirm.action, 'verify')
  await confirmValues()
  await waitForState(session, settle)
  await confirmValues()
  const previewId = Number(await root.getAttribute('data-agent-execution-id'))
  assert.ok(previewId >= 1)
  const confirmed = { ...input, ...attrs('effective'), ...attrs('applied'), 'preview-state': 'ready', 'execution-id': previewId }
  for (const target of preview.targets) assert.equal(await control(target).count(), 1)
  await expectNoResult(session, confirmed)

  const target = 'download-' + outputKind
  assert.ok(download.targets.includes(target) && download.generate)
  let evidence
  const checked = []
  await deliver(control(target), 'favicon.' + outputKind, download, async bytes => {
    await waitForState(session, completed)
    await confirmValues()
    const applied = { ...attrs('applied'), 'input-revision': 1, 'execution-id': previewId + 1, outcome: outputKind, 'output-bytes': bytes.length }
    await expectAttributes(root, applied)
    for (const name of result.targets) {
      await expectAttributes(control(name), name === target || name === 'result' ? applied : { outcome: null, 'execution-id': null })
    }
    assert.ok(verify[outputKind].length)
    evidence = await verifyFavicon(bytes, recipe.output.archive, expected, vector, (png, name) => {
      checkPixels(file, plan, png, name)
      checked.push(png.width)
    }, svg => {
      const inner = svg.querySelector('g > svg')
      assert.equal(inner.getAttribute('viewBox'), `0 0 ${file.width} ${file.height}`)
      assert.equal(inner.querySelector('rect').getAttribute('fill'), file.color)
      assert.equal(Number(inner.getAttribute('width')), 512 * (1 - 2 * plan.padding / 100))
    })
    assert.ok((await readFile(path)).equals(file.data))
    await expectAttributes(root, applied)
  }, confirmed)

  if (!vector && outputKind === 'zip') {
    const binding = await session.binding(control(target))
    await control('round-mask').check()
    assert.deepEqual(await session.binding(control(target)), binding)
    await control('name').fill('changed')
    await control('name').fill(plan.name)
    await expectNoResult(session, { state: 'ready' })
    await expectAttributes(control(target), { outcome: null, 'execution-id': null })
    assert.ok(Number(await root.getAttribute('data-agent-execution-id')) > previewId + 1)
    await control(select.target).setInputFiles({ name: file.name, mimeType: file.mime, buffer: Buffer.from('invalid') })
    await waitForState(session, initial, { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 2, 'input-type': null })
    for (const name of download.targets) assert.ok(await control(name).isDisabled())
    await control(select.target).setInputFiles(path)
    await waitForState(session, initial)
    await expectNoResult(session, { 'input-revision': 3, 'execution-revision': 3 })
  }
  return { ...evidence, checkedPngSides: checked, vector, previewId, exportId: previewId + 1 }
}

export async function runFavicon(trial) {
  await trial(id, session => exercise(session, {
    fit: 'cover', padding: 18, background: 'solid', color: '#dFe4bb',
    name: '  MCP_SYNTH_顔 <i> " & 🪴  ', shortName: '圖示', themeColor: '#1b327C', backgroundColor: '#234567',
  }, false), { outputKind: 'zip' })
  await trial(id, session => exercise(session, { shortName: '  ' }, true), { outputKind: 'zip' })
  await trial(id, session => exercise(session, { output: 'ico' }, false), { outputKind: 'ico' })
  await trial(id, session => exercise(session, { output: 'html' }, false), { outputKind: 'html', normal: true })
}
