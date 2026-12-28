import assert from 'node:assert/strict'
import { encode } from 'fast-png'
import { calculatePrintLayout } from '../../app/utils/print-layout/index.ts'
import { getPrintImageQuality } from '../../app/utils/smart-print-quality.ts'
import { checkImages, checkSources, prepareImages, syntheticImage, verifyImagePdf } from './ordered-images.mjs'
import { expectAttributes, waitForState } from './recipe-dom.mjs'

const points = mm => mm * 72 / 25.4

function worksheet(serial) {
  // A blank squared exercise sheet with an asymmetric header. No student data.
  const sheet = syntheticImage(serial, 200, 280)
  const { width, height, rgb } = sheet
  for (let y = 20; y < height; y++) {
    for (let x = 0; x < width; x++) {
      rgb.set(x % 20 && y % 20 ? [255, 255, 255] : [200, 68, 72], (y * width + x) * 3)
    }
  }
  return { ...sheet, data: Buffer.from(encode({ width, height, data: rgb, depth: 8, channels: 3 })) }
}

// Calculate the expected positions from authorized inputs, never from preview
// coordinates. Check physical constraints before comparing actual PDF draws.
export function printPlan({ parameters, output }, files, settings) {
  assert.deepEqual(Object.keys(settings).sort(), Object.keys(parameters).sort())
  const { orientation, mode, margin, gap, rotations, acceptWarnings } = settings
  assert.equal(typeof acceptWarnings, 'boolean')
  for (const name of ['orientation', 'mode']) {
    assert.ok(parameters[name].options.some(option => option.value === settings[name]), 'parameter_mismatch')
  }
  for (const key of ['margin', 'gap']) {
    const { min, exclusiveMax = Infinity } = parameters[key]
    const value = settings[key]
    assert.ok(Number.isFinite(value) && value >= min && value < exclusiveMax, 'parameter_mismatch')
  }
  const angles = new Map()
  assert.ok(Array.isArray(rotations) && rotations.length <= parameters.rotations.maxItems)
  for (const { serial, degrees } of rotations) {
    assert.ok(files.some(file => serial === file.serial) && !angles.has(serial), 'invalid_rotation_member')
    assert.ok(parameters.rotations.degrees.includes(degrees), 'invalid_rotation')
    angles.set(serial, degrees)
  }
  const images = files.map(file => ({
    id: String(file.serial), widthPx: file.width, heightPx: file.height, rotation: angles.get(file.serial) ?? 0,
  }))
  const { pages } = calculatePrintLayout({
    images, paper: output.paper, orientation, marginMm: margin, gapMm: gap,
    ...(mode === 'auto' ? { mode } : { mode: 'grid', grid: mode }),
  })
  assert.deepEqual(pages.flatMap(p => p.items.map(i => i.imageId)), images.map(i => i.id))
  const quality = new Map()
  const expected = pages.map(page => {
    assert.deepEqual([page.widthMm, page.heightMm], orientation === 'portrait' ? [210, 297] : [297, 210])
    assert.ok(page.items.length > 0)
    const items = page.items.map((item, index) => {
      const { imageId, xMm: x, yMm: y, widthMm: w, heightMm: h, rotation } = item
      const source = files.find(file => String(file.serial) === imageId)
      const image = images.find(image => image.id === imageId)
      assert.equal(rotation, image.rotation)
      const ratio = rotation % 180 ? source.height / source.width : source.width / source.height
      assert.ok(Math.abs(w - ratio * h) < 1e-7)
      assert.ok(Math.min(x, y, page.widthMm - x - w, page.heightMm - y - h) >= margin - 1e-7)
      for (const prev of page.items.slice(0, index)) {
        assert.ok(Math.max(x - prev.xMm - prev.widthMm, prev.xMm - x - w,
          y - prev.yMm - prev.heightMm, prev.yMm - y - h) >= gap - 1e-7)
      }
      quality.set(source.serial, getPrintImageQuality(image, item).level)
      return { source, x: points(x), y: points(y), width: points(w), height: points(h), rotation }
    })
    return { width: points(page.widthMm), height: points(page.heightMm), items }
  })
  const levels = [...quality.values()]
  const smallMargin = margin < 5
  const veryLow = levels.filter(level => level === 'veryLow').length
  const warnings = Boolean(smallMargin || veryLow || levels.includes('low'))
  const applied = images.map(image => image.id + ':' + image.rotation).join(',')
  return { expected, images, quality, applied, veryLow, smallMargin, warnings }
}

export function requireConsent(plan, accepted) {
  if (plan.warnings && accepted !== true) throw new Error('warnings_not_accepted')
}

async function configure({ recipe, control }, settings) {
  for (const step of recipe.steps.slice(6, 10)) {
    const value = settings[step.parameter]
    if (step.commit === 'clickOption') {
      const option = recipe.parameters[step.parameter].options.find(option => option.value === value)
      await control(option.target).click()
      assert.ok(await control(option.readBack).isChecked())
    } else {
      assert.equal(step.commit, 'input')
      await control(step.target).fill(String(value))
      assert.equal(await control(step.target).inputValue(), String(value))
    }
  }
  const step = recipe.steps[10]
  assert.equal(step.commit, 'quarterTurn')
  for (const { serial, degrees } of settings.rotations) {
    const row = control(recipe.steps[5].rowPrefix + serial)
    await expectAttributes(row, { rotation: 0 })
    assert.ok(degrees / 90 <= step.maxClicksPerImage)
    for (let angle = 90; angle <= degrees; angle += 90) {
      await control(step.targetPrefix + serial).click()
      await expectAttributes(row, { rotation: angle })
    }
  }
}

async function checkLayout(session, files, revision, execution, settings, plan) {
  const { recipe, root, control } = session
  await checkImages(session, files, revision, execution)
  const layout = Number(await root.getAttribute('data-agent-layout-id'))
  assert.ok(Number.isSafeInteger(layout) && layout > 0)
  const attrs = {
    'input-revision': revision, 'execution-id': execution, 'layout-id': layout, 'page-count': plan.expected.length,
    'effective-rotations': plan.applied, 'very-low-count': plan.veryLow, 'small-margin': plan.smallMargin,
    'effective-mode': settings.mode, 'effective-orientation': settings.orientation,
    'effective-margin': settings.margin, 'effective-gap': settings.gap,
  }
  await expectAttributes(root, attrs)
  for (const image of plan.images) {
    await expectAttributes(control(recipe.steps[5].rowPrefix + image.id), {
      rotation: image.rotation, quality: plan.quality.get(Number(image.id)),
    })
  }
  await checkSources(files)
  return attrs
}

async function exercise(session, normal = false) {
  const { recipe, root, control, binding, deliver } = session
  const [select, ready, order] = recipe.steps.slice(3)
  const [confirm, download, done, result, verify] = recipe.steps.slice(11)
  assert.equal(recipe.output.printerAccess, false)
  assert.equal(recipe.steps[0].printerAccess, false)
  assert.equal(select.order, 'asRequested')
  assert.equal(order.action, 'confirm_order')
  const full = recipe.toolId === 'smart-print' && !normal
  const samples = recipe.toolId === 'chinese-homework-printer'
    ? [worksheet(1), worksheet(2)]
    : [syntheticImage(1, 200, 280), syntheticImage(2, 280, 200)]
  if (full) samples.push(syntheticImage(3, 200, 280))
  const files = await prepareImages(session, normal ? samples.slice(0, 1) : samples)
  const picker = control(select.target)
  await picker.setInputFiles(files.map(file => file.path))
  await waitForState(session, ready)
  const defaults = Object.fromEntries(Object.entries(recipe.parameters).map(([key, rule]) => [key, rule.default]))
  assert.equal(defaults.acceptWarnings, false)
  const original = printPlan(recipe, files, defaults)
  const initial = await checkLayout(session, files, 1, 0, defaults, original)
  assert.ok(confirm.require.includes('warningsAcceptedIfPresent'))
  assert.throws(() => requireConsent(original, defaults.acceptWarnings), /warnings_not_accepted/)
  for (const target of confirm.targets) assert.ok(await control(target).isVisible())
  if (normal) return { defaultsChecked: true, warningStopped: true }

  // Consent applies only to the explicitly authorized synthetic lab pictures.
  const settings = full ? {
    orientation: 'landscape', mode: 2, margin: 12.5, gap: 6.25, acceptWarnings: true,
    rotations: [{ serial: 1, degrees: 90 }, { serial: 3, degrees: 180 }],
  } : { ...defaults, acceptWarnings: true }
  const ordered = full ? [files[1], files[0], files[2]] : files
  const revision = full ? 2 : 1
  if (full) {
    await control(order.moveUpPrefix + files[1].serial).click({ timeout: order.timeoutMs })
    await checkImages(session, ordered, revision, 0)
  }
  const plan = printPlan(recipe, ordered, settings)
  await configure(session, settings)
  const preview = await checkLayout(session, ordered, revision, 0, settings, plan)
  if (full) {
    assert.ok(preview['layout-id'] > initial['layout-id'])
    assert.deepEqual(plan.expected.map(page => page.items.length), [2, 1])
  }
  requireConsent(plan, settings.acceptWarnings)
  const button = control(download.target)
  assert.ok(download.generate && await button.isEnabled())
  let checked
  await deliver(button, 'print.pdf', download, async bytes => {
    await waitForState(session, done)
    const task = await binding(button)
    assert.equal(Number(task['output-bytes']), bytes.length)
    const applied = {
      'input-revision': revision, 'execution-id': 1, 'layout-id': preview['layout-id'],
      'applied-order': ordered.map(file => file.serial).join(','), 'applied-rotations': plan.applied,
      'applied-mode': settings.mode, 'applied-orientation': settings.orientation,
      'applied-margin': settings.margin, 'applied-gap': settings.gap, 'page-count': plan.expected.length, outcome: 'pdf',
    }
    for (const target of result.targets) await expectAttributes(control(target), applied)
    assert.ok(verify.require.includes('matchingRotations') && verify.require.includes('matchingGaps'))
    checked = await verifyImagePdf(bytes, plan.expected)
    await checkLayout(session, ordered, revision, 1, settings, plan)
    assert.deepEqual(await binding(button), task)
  }, preview)

  if (full) {
    // Rotation stays with the serial across a move. No stale download binding.
    await control(order.moveUpPrefix + files[0].serial).click()
    const moved = await checkLayout(session, files, 3, 1, settings, printPlan(recipe, files, settings))
    assert.ok(moved['layout-id'] > preview['layout-id'])
    await expectAttributes(root, { state: 'ready', outcome: null, 'applied-order': null })
    await expectAttributes(button, { outcome: null, 'applied-rotations': null })
    assert.equal(await control('result').count(), 0)
    await picker.setInputFiles({ name: 'MCP_SYNTH_bad.png', mimeType: 'image/png', buffer: files[0].data.subarray(0, 12) })
    await waitForState(session, ready, { error: 'invalid_input' })
    await expectAttributes(root, { 'issue-count': 1, 'input-revision': 4, 'execution-id': 1, outcome: null })
    await control('clear').click()
    await expectAttributes(root, { state: 'idle', 'file-count': 0, 'input-revision': 5 })
  }
  await checkSources(files)
  return { ...checked, settings, revision, veryLowCount: plan.veryLow, warningStopped: true, reordered: full, sourcesIntact: true }
}

export async function runSmartPrint(trial) {
  for (const id of ['smart-print', 'save-your-paper', 'chinese-homework-printer']) {
    await trial(id, exercise)
    await trial(id, session => exercise(session, true), { normal: true })
  }
}
