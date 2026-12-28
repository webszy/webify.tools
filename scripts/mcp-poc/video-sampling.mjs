import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { contactSheetLayout } from '../../app/processing/video-contact-sheet/layout.ts'
import { CONTACT_SHEET_FONT_STACK } from '../../app/processing/video-contact-sheet/renderer.ts'
import { generateFrameTimestamps } from '../../app/processing/video-frame-extractor/timestamps.ts'
import { calculateSampleTimes, formatSheetTimestamp } from '../../app/processing/video-frames/sampling.ts'
import { structure } from './alpha-icon.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { inspectJpeg } from './slimdeer.mjs'
import { frameMembers } from './stored-zip.mjs'
import { inspectVideo, videoFixture } from './video-verify.mjs'

function validate(rule, value) {
  if (rule.type === 'enum') assert.ok(rule.options.some(option => (option.value ?? option) === value), 'parameter_mismatch')
  else if (rule.type === 'boolean') assert.equal(typeof value, 'boolean')
  else {
    const scale = 10 ** (rule.precision ?? 0)
    assert.ok(typeof value === 'number' && Number.isSafeInteger(value * scale) && value >= rule.min && value <= (rule.max ?? Number.MAX_SAFE_INTEGER)
      && (value * scale - rule.min * scale) % (rule.step * scale) === 0, 'parameter_mismatch')
  }
}

export function samplePlan(recipe, source, request) {
  const { parameters, output } = recipe
  const frames = recipe.toolId === 'video-frame-extractor'
  const { width, height, duration } = source
  assert.ok(Number.isFinite(duration) && duration > 0 && width * height <= labLimits.pixels)
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'unknown_parameter')
  const settings = {}
  for (const [key, rule] of Object.entries(parameters)) {
    if (rule.when && ![settings.mode, settings.format, settings.output].includes(rule.when)) {
      assert.ok(!Object.hasOwn(request, key), 'inapplicable_parameter')
      continue
    }
    if (key === 'positions') continue
    const value = Object.hasOwn(request, key) ? request[key] : rule.default
    validate(rule, value)
    settings[key] = value
  }
  if (frames) {
    const times = generateFrameTimestamps(duration, settings)
    const positions = request.positions
    if (settings.output === 'frames') {
      assert.ok(Array.isArray(positions) && positions.length > 0 && positions.length <= times.length && new Set(positions).size === positions.length)
      assert.ok(positions.every(n => Number.isSafeInteger(n) && n >= 1 && n <= times.length))
    }
    return { settings, times, positions, reuse: settings.mode === 'count' && settings.frameCount === recipe.inputs.file.automaticExtraction.frameCount }
  }
  const layout = contactSheetLayout({ ...settings, showTimestamps: settings.timestamps, sourceWidth: width, sourceHeight: height, aspectRatio: width / height })
  assert.ok(layout.width <= output.maxDimension && layout.height <= output.maxDimension
    && layout.width * layout.height <= Math.min(labLimits.pixels, output.maxPixels))
  return { settings, layout, times: calculateSampleTimes(duration, settings.frames) }
}

async function sourceFile(ctx) {
  const file = await videoFixture(ctx.input)
  const { width, height, duration, container } = await inspectVideo(file.data)
  assert.deepEqual([width, height, duration, container], [file.width, file.height, file.duration, 'mp4'])
  const slot = ctx.recipe.inputs.file
  assert.ok(slot.mimeTypes.some(type => type === 'video/mp4' || type === 'video/*'))
  assert.ok(file.data.length >= slot.minBytes && file.data.length <= labLimits.bytes)
  return file
}

async function checkSource(file) {
  assert.ok((await readFile(file.path)).equals(file.data), 'source changed')
}

async function select(ctx, file) {
  const { control, root, recipe } = ctx
  const [pick, ready] = recipe.steps.slice(3)
  await control(pick.target).setInputFiles(file.path)
  await waitForState(ctx, ready)
  await expectAttributes(root, {
    'input-revision': 1, 'input-width': file.width, 'input-height': file.height, 'input-type': 'video/mp4', 'duration-seconds': file.duration,
  })
}

async function configure(ctx, settings) {
  const { control, recipe } = ctx
  for (const step of recipe.steps.filter(step => step.action === 'set_parameter')) {
    const value = settings[step.parameter]
    if (step.when && value === undefined) {
      assert.equal(await control(step.target).count(), 0)
      continue
    }
    if (step.commit === 'clickOption') {
      const option = recipe.parameters[step.parameter].options.find(opt => opt.value === value)
      if (!await control(option.readBack).isChecked()) await control(option.target).click()
      assert.ok(await control(option.readBack).isChecked())
    } else if (step.commit === 'toggleIfDifferent') {
      const checkbox = control(step.readBack[0])
      if (await checkbox.isChecked() !== value) await control(step.target).click()
      assert.equal(await checkbox.isChecked(), value)
    } else {
      assert.ok(['fill', 'rangeInput'].includes(step.commit))
      const field = control(step.target)
      if (await field.inputValue() !== String(value)) await field.fill(String(value))
      assert.equal(await field.inputValue(), String(value))
    }
  }
}

async function submit(ctx, plan, current) {
  const { recipe, root, control } = ctx
  const { settings, reuse, times } = plan
  const fields = settings.mode
    ? { mode: settings.mode, 'interval-seconds': settings.intervalSeconds ?? null, 'frame-count': settings.frameCount ?? null }
    : { ...settings, quality: settings.quality ?? null }
  const values = prefix => Object.fromEntries(Object.entries(fields).map(([key, value]) => [prefix + '-' + key, value]))
  const identity = { 'input-revision': 1, error: null, ...values('effective') }
  await expectAttributes(root, { ...identity, 'execution-id': current })
  if (settings.mode) await expectAttributes(root, { 'planned-count': times.length })
  if (!reuse) {
    await expectNoResult(ctx, { state: current ? 'stale' : 'ready' })
    const step = recipe.steps.find(step => step.action === 'click')
    assert.equal(step.count, 1)
    await control(step.target).click()
    await waitForState(ctx, recipe.steps[recipe.steps.indexOf(step) + 1])
  }
  await expectAttributes(root, {
    ...identity, ...values('applied'), 'execution-id': current + Number(!reuse), 'execution-revision': 1,
    'output-count': times.length, state: 'completed', outcome: recipe.output.outcome,
  })
}

// Decode the actual encoded bytes outside Webify. The synthetic source's
// red and green channels are independent clocks. Check interiors away from
// codec transition edges, then inspect the gutters and printed labels.
async function pixels(blank, bytes, source, times, sheet) {
  const { width, height } = sheet?.layout ?? source
  const png = sheet?.settings.format === 'png'
  if (png) structure(bytes, 2, { width, height })
  else {
    const jpeg = await inspectJpeg(bytes, { precision: 8, components: [3] })
    assert.deepEqual([jpeg.width, jpeg.height, jpeg.orientation], [width, height, 1])
  }
  const cells = sheet?.layout.cells ?? [{ index: 0, x: 0, y: 0, width, height }]
  const checked = await blank.evaluate(async ({ data, width, height, cells, expected, sheet, font }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]))
    try {
      if (bitmap.width !== width || bitmap.height !== height) throw new Error('Wrong decoded dimensions')
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const rgba = ctx.getImageData(0, 0, width, height).data
      const offset = (x, y) => 4 * (y * width + x)
      const background = sheet?.settings.background === 'white' ? 255 : 0
      const seen = []
      for (const { index, x, y, width: w, height: h } of cells) {
        const { rgb, label } = expected[index]
        for (let i = 12; i < w - 12; i += 13) {
          for (let j = 12; j < h - 12; j += 13) {
            if (sheet?.settings.numbers && i < 80 && j < 56) continue
            const p = offset(x + i, y + j)
            if (rgba[p + 3] !== 255 || rgb.some((value, c) => Math.abs(value - rgba[p + c]) > 8)) throw new Error('Wrong sampled frame at position ' + (index + 1))
          }
        }
        seen.push(rgba[offset(x + Math.floor(w / 2), y + Math.floor(h / 2))])
        if (!sheet) continue
        const { spacing, captionHeight, fontSize } = sheet.layout
        const gap = Math.floor(spacing / 2)
        for (const p of [offset(x - gap, y + 48), offset(x + 48, y - gap), offset(x + w + gap, y + 48), offset(x + 48, y + h + captionHeight + gap)]) {
          if ([0, 1, 2].some(c => Math.abs(rgba[p + c] - background) > 6)) throw new Error('Unexpected sheet spacing or background')
        }
        // Rasterize only the expected text into a transparent offline canvas,
        // then compare its ink to the output. A blank or swapped label fails.
        function checkText(text, weight, size, left, top, boxWidth, boxHeight) {
          const ref = new OffscreenCanvas(boxWidth, boxHeight).getContext('2d')
          ref.font = weight + ' ' + size + 'px ' + font
          ref.textAlign = 'center'
          ref.textBaseline = 'middle'
          ref.fillText(text, boxWidth / 2, boxHeight / 2)
          const mask = ref.getImageData(0, 0, boxWidth, boxHeight).data
          let ink = 0
          let mismatches = 0
          for (let i = 0; i < boxWidth * boxHeight; i++) {
            const alpha = mask[4 * i + 3]
            if (alpha < 200) continue
            ink++
            const p = offset(left + i % boxWidth, top + Math.floor(i / boxWidth))
            const light = rgba[p] > 165 && rgba[p + 1] > 165 && rgba[p + 2] > 165
            if (light !== (weight === 600 || !background)) mismatches++
          }
          if (!ink || mismatches > ink * 0.02) throw new Error('Wrong sheet label at position ' + (index + 1))
        }
        if (sheet.settings.timestamps) checkText(label, 500, fontSize, x, y + h, w, captionHeight)
        // The fixture uses 320x180 cells with both captions enabled.
        if (sheet.settings.numbers) checkText(String(index + 1).padStart(2, '0'), 600, 21, x + 6, y + 6, 52, 31)
      }
      return seen
    }
    finally { bitmap.close() }
  }, {
    data: bytes.toString('base64'), width, height, cells, sheet, font: CONTACT_SHEET_FONT_STACK,
    expected: times.map(t => ({ rgb: [30 + 30 * t, 200 - 25 * t, 70], label: formatSheetTimestamp(t) })),
  })
  assert.equal(checked.length, times.length)
  assert.ok(checked.every((red, i) => !i || red > checked[i - 1]), 'unexpected duplicate or reordered sample')
  return checked
}

export async function exerciseContactSheet(ctx) {
  const { recipe, control, root, binding, deliver, blank } = ctx
  const file = await sourceFile(ctx)
  const step = recipe.steps.find(step => step.action === 'download')
  const normal = await root.getAttribute('data-agent-mode') === 'normal'
  const request = { frames: 4, columns: 2, spacing: 16, numbers: true, timestamps: true, background: 'white', format: 'png' }
  const plans = [samplePlan(recipe, file, request)]
  if (!normal) plans.push(samplePlan(recipe, file, { ...request, format: 'jpg', quality: 86 }))
  await select(ctx, file)
  await expectNoResult(ctx, { 'execution-id': 0 })
  const outputs = []
  for (const [current, plan] of plans.entries()) {
    if (current) {
      // Neither a changed setting nor changing it back restores delivery.
      for (let i = 0; i < 2; i++) {
        await control('timestamps').click()
        await expectNoResult(ctx, { state: 'stale', 'execution-id': current })
      }
    }
    await configure(ctx, plan.settings)
    await submit(ctx, plan, current)
    const button = control(step.target)
    const bound = await binding(button)
    const { width, height, rows, columns } = plan.layout
    await expectAttributes(root, { 'output-width': width, 'output-height': height })
    const { format } = plan.settings
    const output = { width, height, rows, columns, times: plan.times, format }
    await deliver(button, 'sheet.' + format, step, async bytes => {
      assert.equal(bytes.length, Number(bound['output-bytes']))
      output.red = await pixels(blank, bytes, file, plan.times, plan)
      await checkSource(file)
    })
    outputs.push(output)
  }
  await control('replace-input').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') })
  await expectNoResult(ctx, { state: 'error', error: 'invalid_input', 'input-revision': 2, 'input-type': null })
  await checkSource(file)
  return { outputs, rejectedReplacement: true }
}

const requests = {
  auto: { mode: 'count', frameCount: 10, output: 'frames', positions: [4] },
  count: { mode: 'count', frameCount: 5, output: 'frames', positions: [5, 1, 3] },
  interval: { mode: 'interval', intervalSeconds: 1.2, output: 'zip' },
}

export async function exerciseFrameExtractor(ctx, scenario) {
  const { recipe, control, root, binding, deliver, deliverGroup, blank } = ctx
  const file = await sourceFile(ctx)
  const plan = samplePlan(recipe, file, requests[scenario])
  const { settings, times, positions, reuse } = plan
  const automatic = recipe.inputs.file.automaticExtraction
  assert.deepEqual(automatic, { mode: 'count', frameCount: 10 })
  await select(ctx, file)
  await expectAttributes(root, {
    'execution-id': 1, 'execution-revision': 1, 'applied-trigger': 'auto',
    'applied-mode': automatic.mode, 'applied-frame-count': automatic.frameCount, 'output-count': automatic.frameCount,
  })
  await binding()
  await configure(ctx, settings)
  await submit(ctx, plan, 1)
  await expectAttributes(root, { 'applied-trigger': reuse ? 'auto' : 'manual' })
  const step = recipe.steps.find(step => step.action === 'download' && step.when === settings.output)
  const rule = recipe.output.members
  const limit = Math.min(recipe.output.maxTotalBytes, labLimits.outputBytes)
  const samples = []
  function member(position) {
    const kind = rule.kind.replace('{position}', position)
    return { position, kind, name: kind + '.jpg', button: control(rule.target.replace('{position}', position)), step }
  }
  async function checkMember({ position, button }) {
    await expectAttributes(button, { position, 'timestamp-seconds': times[position - 1] })
    const size = Number(await button.getAttribute('data-agent-member-bytes'))
    assert.ok(Number.isSafeInteger(size) && size > 0 && size <= limit)
    return size
  }
  async function verify(bytes, row) {
    assert.equal(bytes.length, await checkMember(row))
    const time = times[row.position - 1]
    const [red] = await pixels(blank, bytes, file, [time])
    samples.push({ position: row.position, time, red })
  }
  if (settings.output === 'frames') {
    const members = positions.map(member)
    const requested = members.map(item => item.kind)
    await deliverGroup({
      members, requested,
      async check() {
        await checkSource(file)
        for (const item of members) await checkMember(item)
      },
      async verify(group) {
        assert.deepEqual([...group.keys()], requested)
        for (const item of members) await verify(group.get(item.kind), item)
      },
    })
  } else {
    const button = control(step.target)
    const bound = await binding(button)
    const members = times.map((_, index) => member(index + 1))
    let total = 0
    for (const item of members) {
      assert.deepEqual(await binding(item.button), bound)
      total += await checkMember(item)
    }
    assert.equal(total, Number(bound['output-bytes']))
    assert.ok(total <= limit && total <= recipe.output.archive.maxExpandedBytes)
    await deliver(button, 'frames.zip', step, async bytes => {
      const files = frameMembers(bytes, times, limit)
      let position = 0
      for (const data of files.values()) await verify(data, members[position++])
      await checkSource(file)
    })
  }
  await checkSource(file)
  const field = control(settings.mode)
  const id = reuse ? 1 : 2
  await field.fill('2')
  await field.fill(String(settings.frameCount ?? settings.intervalSeconds))
  await expectNoResult(ctx, { state: 'stale', 'execution-id': id })
  assert.equal(await control('download-1').count() + await control('download-zip').count(), 0)
  if (scenario === 'count') {
    await field.fill('101')
    await expectNoResult(ctx, { state: 'error', error: 'invalid_input', 'execution-id': id })
    assert.equal(await control('submit').isDisabled(), true)
    await field.fill('100')
    await control('submit').click()
    await control('cancel').click()
    await expectNoResult(ctx, { state: 'cancelled', 'execution-id': id + 1 })
  }
  await control('replace').click()
  await expectNoResult(ctx, { state: 'idle', 'input-revision': 2 })
  await control('source-file').setInputFiles({ name: 'empty.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) })
  await waitForState(ctx, recipe.steps[4], { error: 'input_read_failed' })
  await expectNoResult(ctx, { 'input-revision': 3 })
  return { scenario, samples, automaticReused: reuse, execution: id, staleRejected: true }
}
