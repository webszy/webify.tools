import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PDFDocument, rgb } from 'pdf-lib'
import { rasterScale } from '../../app/processing/pdf-image/geometry.ts'
import { sourceStem } from '../../app/processing/pdf-image/shared.ts'
import { boundedRgbaDecode } from './alpha-icon.mjs'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { inspectJpeg } from './slimdeer.mjs'
import { pdfImageMembers } from './stored-zip.mjs'

const id = 'pdf-to-image'

export function rasterPlan({ parameters, inputs, output }, sizes, request, acceptReduced = false) {
  const count = sizes.length
  assert.ok(count >= inputs.file.minPages && count <= inputs.file.maxPages, 'invalid_input')
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'parameter_mismatch')
  const { scope = parameters.scope.default, format = parameters.format.default, resolution = parameters.resolution.default } = request
  for (const [key, value] of Object.entries({ scope, format, resolution })) {
    assert.ok(parameters[key].options.includes(value), 'parameter_mismatch')
  }
  let quality
  if (format === parameters.quality.when) {
    quality = request.quality === undefined ? parameters.quality.default : request.quality
    assert.ok(Number.isSafeInteger(quality) && quality >= parameters.quality.min && quality <= parameters.quality.max, 'parameter_mismatch')
  } else assert.equal(request.quality, undefined, 'quality_not_applicable')
  const list = parameters.pages
  let pages
  if (scope === list.when) {
    assert.ok(Array.isArray(request.pages) && request.pages.length >= list.minCount && request.pages.length <= list.maxCount, 'invalid_pages')
    pages = [...new Set(request.pages)].sort((a, b) => a - b)
    assert.ok(pages.every(page => Number.isSafeInteger(page) && page >= list.min && page <= count), 'invalid_pages')
  } else {
    assert.equal(request.pages, undefined, 'invalid_pages')
    pages = sizes.map((_, i) => i + 1)
  }
  const dpi = parameters.resolution.dpi[resolution]
  const images = pages.map(page => {
    const size = sizes[page - 1]
    const { scale, reduced } = rasterScale(size.width, size.height, dpi)
    if (reduced) assert.equal(acceptReduced, true, 'reduction_not_authorized')
    const width = Math.max(1, Math.floor(size.width * scale))
    const height = Math.max(1, Math.floor(size.height * scale))
    assert.ok(Math.max(width, height) <= output.maxDimension && width * height <= output.maxPixels, 'resource_limit')
    return { page, width, height, requestedDpi: dpi, effectiveDpi: scale * 72, reduced }
  })
  assert.ok(images.reduce((sum, item) => sum + item.width * item.height, 0) <= labLimits.pixels, 'resource_limit')
  return {
    scope, pages, format, resolution, dpi, quality, images, reduced: images.filter(image => image.reduced).length,
    outcome: pages.length === 1 ? format : 'zip',
  }
}

// Each authorized page is a different solid color with an asymmetric black
// corner. No fonts, links, forms, embedded scripts or external resources.
function color(page) {
  return [(page * 83) % 256, (page * 43) % 256, (page * 109) % 256]
}

async function syntheticPdf(count) {
  const pdf = await PDFDocument.create()
  for (let number = 1; number <= count; number++) {
    // The final wide page exercises both pagination and the per-side cap.
    const width = number === 13 ? 2100 : 120
    const height = 72
    const page = pdf.addPage([width, height])
    page.drawRectangle({ width, height, color: rgb(...color(number).map(n => n / 255)) })
    page.drawRectangle({ x: 0, y: height / 2, width: width / 3, height: height / 2, color: rgb(0, 0, 0) })
  }
  return { data: Buffer.from(await pdf.save()), name: 'MCP_SYNTH_raster.pdf' }
}

async function checkRaster(blank, bytes, format, expected) {
  const { page, width, height } = expected
  if (format === 'png') boundedRgbaDecode(bytes, expected)
  else {
    const info = await inspectJpeg(bytes, { precision: 8, components: [3] })
    assert.deepEqual([info.width, info.height, info.orientation], [width, height, 1])
  }
  // Independent offline decoder. Check interior pixels across all four
  // quadrants, excluding antialiasing and JPEG transitions at shape edges.
  const checked = await blank.evaluate(async ({ width, height, data, background, tolerance }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]))
    try {
      if (bitmap.width !== width || bitmap.height !== height) throw new Error('Raster dimensions mismatch')
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const pixels = ctx.getImageData(0, 0, width, height).data
      let count = 0
      for (let y = 8; y < height - 8; y++) {
        if (Math.abs(y - height / 2) <= 16) continue
        for (let x = 8; x < width - 8; x++) {
          if (Math.abs(x - width / 3) <= 16) continue
          const black = x < width / 3 && y < height / 2
          const index = (y * width + x) * 4
          if (pixels[index + 3] !== 255) throw new Error('Missing PDF content')
          for (let channel = 0; channel < 3; channel++) {
            const value = black ? 0 : background[channel]
            if (Math.abs(pixels[index + channel] - value) > tolerance) throw new Error('Source page mismatch')
          }
          count++
        }
      }
      return count
    }
    finally { bitmap.close() }
  }, { data: bytes.toString('base64'), width, height, background: color(page), tolerance: format === 'jpg' ? 8 : 1 })
  assert.ok(checked > width * height / 2)
  return { ...expected, checked, bytes: bytes.length }
}

async function selectPages(control, step, pages, pageCount) {
  const deadline = Date.now() + step.timeoutMs
  const timeout = () => {
    const remaining = deadline - Date.now()
    assert.ok(remaining > 0, 'timeout')
    return { timeout: remaining }
  }
  const previous = control(step.previousTarget)
  while (await previous.count() && await previous.isEnabled()) await previous.click(timeout())
  for (let i = 1; i <= pageCount; i++) {
    const field = control(step.targetPrefix + i)
    if (!await field.count()) await control(step.nextTarget).click(timeout())
    await field.setChecked(pages.includes(i), timeout())
    assert.equal(await field.isChecked(), pages.includes(i))
  }
}

async function convert(session, source, plan, execution) {
  const { recipe, root, control, binding, deliver, blank } = session
  const { scope, pages, format, quality, dpi, reduced, outcome, images } = plan
  const settings = recipe.steps.filter(step => step.action === 'set_parameter')
  const [verify, submit, complete, result, download, independent] = recipe.steps.slice(5 + settings.length)
  for (const step of settings) {
    const value = plan[step.parameter]
    if (step.commit === 'checkPages') {
      if (scope === step.when) await selectPages(control, step, pages, source.sizes.length)
    } else if (step.commit === 'rangeInput') {
      if (format === step.when) await control(step.target).fill(String(value))
    } else {
      assert.equal(step.commit, 'select')
      await control(step.target).selectOption(value)
    }
  }
  const confirm = async previous => {
    await expectAttributes(root, {
      'input-revision': 1, 'execution-id': previous, 'input-type': 'application/pdf', 'input-bytes': source.data.length,
      'page-count': source.sizes.length, 'preview-count': source.sizes.length, 'effective-scope': scope,
      'effective-pages': pages.join(','), 'effective-dpi': dpi, 'effective-format': format, 'effective-quality': quality ?? null,
    })
    for (const step of settings.filter(step => step.target)) {
      const value = plan[step.parameter]
      if (value === undefined) assert.equal(await control(step.target).count(), 0)
      else assert.equal(await control(step.target).inputValue(), String(value))
    }
    assert.ok(source.data.equals(await readFile(source.path)), 'Source changed')
  }
  assert.ok(verify.require.includes('requestedPages') && submit.count === 1)
  await confirm(execution - 1)
  await expectNoResult(session, { state: 'ready' })
  await control(submit.target).click()
  await waitForState(session, complete)
  await confirm(execution)
  const button = control(download.target)
  const current = await binding(button)
  const expected = {
    'input-revision': 1, 'execution-id': execution, 'applied-scope': scope, 'applied-pages': pages.join(','),
    'applied-dpi': dpi, 'applied-format': format, 'applied-quality': quality ?? null, 'reduced-count': reduced, outcome,
  }
  for (const target of result.targets) await expectAttributes(control(target), expected)
  const { archive, maxTotalImageBytes } = recipe.output
  const stem = sourceStem(source.name, 'document')
  const names = pages.map(page => stem + '-page-' + String(page).padStart(archive.pageDigits, '0') + '.' + format)
  assert.equal(await button.getAttribute('download'), pages.length === 1 ? names[0] : stem + '-images.zip')
  const verified = []
  await deliver(button, 'raster-' + execution + '.' + outcome, download, async bytes => {
    assert.ok(independent.require.includes('decodedDimensions') && independent.require.includes('sourcePagePixels'))
    assert.equal(bytes.length, Number(current['output-bytes']))
    if (pages.length === 1) {
      assert.ok(bytes.length <= maxTotalImageBytes)
      verified.push(await checkRaster(blank, bytes, format, images[0]))
    } else {
      const files = pdfImageMembers(bytes, names, Math.min(maxTotalImageBytes, archive.maxExpandedBytes, labLimits.outputBytes))
      for (const [index, name] of names.entries()) verified.push(await checkRaster(blank, files.get(name), format, images[index]))
    }
    await confirm(execution)
  })
  return { execution, outcome, quality, reduced, verified }
}

async function exercise(session, normal = false) {
  const { control, recipe, root } = session
  const [select, ready] = recipe.steps.slice(3)
  const source = await syntheticPdf(normal ? 1 : 13)
  assert.ok(source.data.length >= recipe.inputs.file.minBytes && source.data.length <= Math.min(recipe.inputs.file.maxBytes, labLimits.bytes))
  const pdf = await PDFDocument.load(source.data)
  source.sizes = pdf.getPages().map(page => page.getSize())
  source.path = await fixture(session, source)
  const picker = control(select.target)
  await picker.setInputFiles(source.path)
  await waitForState(session, ready)
  const { scope, format, resolution } = recipe.parameters
  await expectAttributes(root, {
    'input-revision': 1, 'execution-id': 0, 'effective-scope': scope.default, 'effective-format': format.default,
    'effective-dpi': resolution.dpi[resolution.default], 'effective-quality': null, 'page-count': source.sizes.length,
  })
  if (normal) return convert(session, source, rasterPlan(recipe, source.sizes, {}), 1)

  const first = rasterPlan(recipe, source.sizes, { scope: 'selected', pages: [2], format: 'jpg', quality: 81, resolution: 'high' })
  const single = await convert(session, source, first, 1)
  const previous = await control('download').elementHandle()
  try {
    await control('quality').fill('80')
    await expectNoResult(session, { state: 'ready', 'applied-pages': null })
    await previous.evaluate(node => node.click())
  }
  finally { await previous.dispose() }
  const second = rasterPlan(recipe, source.sizes, { scope: 'selected', pages: [13, 1], resolution: 'print' }, true)
  const archive = await convert(session, source, second, 2)
  await control(ready.cancelTarget).click()
  await expectNoResult(session, { state: 'idle', 'input-revision': 2 })
  await picker.setInputFiles({ name: source.name, mimeType: 'application/pdf', buffer: source.data.subarray(0, 15) })
  await waitForState(session, ready, { error: 'invalid_input' })
  await expectNoResult(session, { 'input-revision': 3, 'execution-id': 2, 'page-count': 0 })
  await picker.setInputFiles(source.path)
  await waitForState(session, ready)
  await expectNoResult(session, { 'input-revision': 4, 'execution-id': 2 })
  assert.ok(source.data.equals(await readFile(source.path)))
  return { single, archive, damagedRejected: true, recovered: true, sourceIntact: true }
}

export async function runPdfToImage(trial) {
  await trial(id, exercise)
  await trial(id, session => exercise(session, true), { normal: true })
}
