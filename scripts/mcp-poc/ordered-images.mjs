import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { encode } from 'fast-png'
import { getDocument, ImageKind, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { fixture, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes } from './recipe-dom.mjs'

// Asymmetric color blocks distinguish both rotation and identity, even for
// equal-sized inputs. Reverse lexical file names expose accidental sorting.
export function syntheticImage(serial, width, height) {
  assert.ok(Number.isSafeInteger(serial) && serial >= 1 && serial <= 99)
  assert.ok(width * height <= labLimits.pixels)
  const rgb = Buffer.alloc(3 * width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x)
      rgb[i] = (serial * 71) % 256
      rgb[i + 1] = x < width / 3 ? 32 : 218
      rgb[i + 2] = y < height / 2 ? 208 : 72
    }
  }
  const data = Buffer.from(encode({ width, height, data: rgb, depth: 8, channels: 3 }))
  return { serial, width, height, mime: 'image/png', name: 'MCP_SYNTH_page-' + (100 - serial) + '.png', data, rgb }
}

export async function checkSources(files) {
  for (const file of files) assert.ok(file.data.equals(await readFile(file.path)), 'Source changed')
}

// Keep the complete ordered authorization and the original bytes in the lab.
export async function prepareImages(session, files) {
  const rule = session.recipe.inputs.files
  assert.ok(rule.ordered && rule.staticOnly && rule.expandDirectories === false && rule.skipInvalid === false)
  assert.ok(files.length >= rule.minCount && files.length <= rule.maxCount)
  const bytes = files.reduce((sum, f) => sum + f.data.length, 0)
  const pixels = files.reduce((sum, f) => sum + f.width * f.height, 0)
  assert.ok(bytes <= Math.min(labLimits.bytes, rule.maxTotalBytes ?? Infinity))
  assert.ok(pixels <= Math.min(labLimits.pixels, rule.maxTotalPixels ?? Infinity))
  const selected = []
  for (const file of files) {
    assert.equal(file.serial, selected.length + 1)
    assert.ok(rule.mimeTypes.includes(file.mime) && file.data.length >= rule.minBytes && file.data.length <= rule.maxBytes)
    assert.ok(Math.max(file.width, file.height) <= rule.maxDimension && file.width * file.height <= rule.maxPixels)
    await verifyImage(session.blank, file, file.data, file)
    selected.push({ ...file, path: await fixture(session, file) })
  }
  await checkSources(selected)
  return selected
}

export async function checkImages(session, ordered, revision, execution) {
  const { control, recipe, root, identity } = session
  const confirm = recipe.steps.find(step => step.action === 'confirm_order')
  await identity()
  const serials = ordered.map(file => file.serial)
  assert.equal(new Set(serials).size, ordered.length)
  await expectAttributes(root, {
    'input-revision': revision, 'execution-id': execution, error: null,
    'file-count': ordered.length, order: serials.join(','), 'issue-count': 0,
  })
  const list = control(confirm.target)
  const ids = await list.locator('[data-agent-position]').evaluateAll(rows => rows.map(row => row.dataset.agentId))
  assert.deepEqual(ids, serials.map(serial => confirm.rowPrefix + serial))
  for (const [index, file] of ordered.entries()) {
    const row = control(confirm.rowPrefix + file.serial)
    await expectAttributes(row, {
      position: index + 1, 'input-width': file.width, 'input-height': file.height, 'input-type': file.mime,
    })
    if (confirm.localNamePrefix) assert.ok(await control(confirm.localNamePrefix + file.serial).textContent() === file.name)
  }
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 0.001, 'Unexpected PDF geometry in points: ' + actual + ' vs ' + expected)
}

async function checkDrawing(page, [id, widthPx, heightPx], matrix, { source, x, y, width, height, rotation = 0 }) {
  assert.deepEqual([widthPx, heightPx], [source.width, source.height])
  assert.ok([0, 90, 180, 270].includes(rotation))
  // Compare all four transformed source corners, starting with the top left.
  // PDF coordinates are bottom up. The expected boxes are top down in points.
  const box = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]
  const corners = [[0, 1], [1, 1], [1, 0], [0, 0]]
  for (const [index, [u, v]] of corners.entries()) {
    const [a, b, c, d, e, f] = matrix
    const left = a * u + c * v + e
    const top = page.view[3] - (b * u + d * v + f)
    const [expectedLeft, expectedTop] = box[(index + rotation / 90) % 4]
    near(left, expectedLeft)
    near(top, expectedTop)
    assert.ok(left >= -0.001 && left <= page.view[2] + 0.001 && top >= -0.001 && top <= page.view[3] + 0.001)
  }
  // PDF.js can finish decoding a referenced image after the operator list.
  const objects = id.startsWith('g_') ? page.commonObjs : page.objs
  const image = await new Promise(resolve => objects.get(id, resolve))
  assert.deepEqual([image.width, image.height, image.kind], [widthPx, heightPx, ImageKind.RGB_24BPP])
  assert.ok(source.rgb.equals(image.data), 'Wrong image content or order')
  return { serial: source.serial, pixelsChecked: widthPx * heightPx, rotation, boxPt: [x, y, width, height] }
}

// Only the known image-only PDF output is accepted. Interpret image placement
// from PDF.js operators and reject all clipping, overlays and unknown paints.
export async function verifyImagePdf(bytes, pages) {
  assert.ok(bytes.length > 0 && bytes.length <= labLimits.outputBytes)
  assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-')
  assert.ok(pages.length > 0)
  const task = getDocument({
    data: Uint8Array.from(bytes), isEvalSupported: false, stopAtErrors: true, useSystemFonts: false,
    disableFontFace: true, maxImageSize: labLimits.pixels,
  })
  try {
    const pdf = await task.promise
    assert.equal(pdf.numPages, pages.length)
    assert.equal(await pdf.getJSActions(), null)
    assert.equal(await pdf.getOpenAction(), null)
    const checked = []
    for (const [index, { width, height, items }] of pages.entries()) {
      assert.ok(items.length > 0)
      const page = await pdf.getPage(index + 1)
      assert.deepEqual([page.rotate, page.userUnit, page.view[0], page.view[1]], [0, 1, 0, 0])
      near(page.view[2], width)
      near(page.view[3], height)
      assert.equal(await page.getJSActions(), null)
      assert.deepEqual(await page.getAnnotations(), [])
      const { fnArray, argsArray } = await page.getOperatorList()
      const stack = []
      const drawings = []
      let matrix = [1, 0, 0, 1, 0, 0]
      for (const [i, op] of fnArray.entries()) {
        if (op === OPS.save) stack.push(matrix)
        else if (op === OPS.restore) {
          assert.ok(stack.length)
          matrix = stack.pop()
        } else if (op === OPS.transform) matrix = Util.transform(matrix, argsArray[i])
        else if (op === OPS.paintImageXObject) {
          assert.ok(drawings.length < items.length)
          drawings.push(await checkDrawing(page, argsArray[i], matrix, items[drawings.length]))
        } else assert.equal(op, OPS.dependency, 'Unexpected PDF drawing operation')
      }
      assert.equal(stack.length, 0)
      assert.equal(drawings.length, items.length)
      checked.push({ widthPt: page.view[2], heightPt: page.view[3], drawings })
      page.cleanup()
    }
    return { bytes: bytes.length, pageCount: pdf.numPages, pages: checked }
  }
  finally { await task.destroy() }
}
