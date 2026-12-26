import assert from 'node:assert/strict'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { fixturePdf } from '../../app/processing/document-metadata/fixtures.ts'

const pages = { A: ['A1', 'A2'], B: ['B1'], C: ['C1', 'C2', 'C3'] }
const maxBytes = 2 * 1024 * 1024

export async function makePdfs(input) {
  const paths = {}
  for (const [id, labels] of Object.entries(pages)) {
    const pdf = await PDFDocument.create()
    for (const text of labels) pdf.addPage([240, 180]).drawText(text, { x: 24, y: 86, size: 32 })
    paths[id] = join(input, id + '.pdf')
    writeFileSync(paths[id], await pdf.save(), { flag: 'wx', mode: 0o600 })
  }
  return paths
}

// Use an independent parser. Even a valid PDF with the correct page count
// could contain the wrong order or repeated pages from one source.
export async function verifyMerged(buffer, order) {
  assert.ok(buffer.length > 0 && buffer.length <= maxBytes)
  assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-')
  const expected = order.flatMap(id => pages[id])
  const task = getDocument({ data: Uint8Array.from(buffer), isEvalSupported: false, stopAtErrors: true, useSystemFonts: true })
  try {
    const pdf = await task.promise
    assert.equal(pdf.numPages, expected.length)
    const markers = []
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number)
      const text = await page.getTextContent()
      markers.push(text.items.map(item => item.str).join(''))
    }
    assert.deepEqual(markers, expected)
    return { bytes: buffer.length, pageCount: pdf.numPages, markers }
  }
  finally { await task.destroy() }
}

async function expectAttributes(locator, values) {
  const actual = await locator.evaluate((node, keys) => keys.map(key => node.getAttribute('data-agent-' + key)), Object.keys(values))
  assert.deepEqual(actual, Object.values(values).map(value => value === null ? null : String(value)), JSON.stringify(values))
}

async function waitForState({ page, root, check, control }, step, expectedError = null) {
  const pending = step.state === 'ready' ? 'reading' : step.whileState
  const terminal = [step.state, 'error', 'cancelled', 'stale'].map(state => '[data-agent-state="' + state + '"]').join(',')
  try {
    await root.and(page.locator(terminal)).waitFor({ state: 'attached', timeout: step.timeoutMs })
    check()
    await expectAttributes(root, { state: expectedError ? 'error' : step.state, error: expectedError })
  }
  catch (error) {
    check()
    if (step.cancelTarget && await root.getAttribute('data-agent-state') === pending) await control(step.cancelTarget).click({ timeout: 2000 })
    throw error
  }
}

async function noResult({ root, control }) {
  await expectAttributes(root, { outcome: null, 'applied-order': null })
  for (const id of ['result', 'download']) assert.equal(await control(id).count(), 0)
}

async function exercise(session) {
  const { recipe, control, root, input, output, download, check } = session
  const paths = await makePdfs(input)
  const selected = ['C', 'A', 'B']
  const originals = {}
  const rule = recipe.inputs.files
  const confirm = recipe.steps.find(step => step.action === 'confirm_order')
  assert.notEqual(input, output)
  assert.ok(selected.length >= rule.minCount && selected.length <= 3)
  assert.ok(rule.mimeTypes.includes('application/pdf') && !rule.encrypted)
  let totalPages = 0
  let totalBytes = 0
  for (const id of selected) {
    const file = lstatSync(paths[id])
    assert.ok(file.isFile() && file.size >= rule.minBytes && file.size <= maxBytes)
    originals[id] = readFileSync(paths[id])
    const { pageCount, bytes } = await verifyMerged(originals[id], [id])
    assert.ok(pageCount >= rule.minPages)
    totalPages += pageCount
    totalBytes += bytes
  }
  assert.ok(totalPages <= 10 && totalBytes <= maxBytes)

  // The serial identifies a particular selection, never the current DOM position.
  // Only the local host compares each authorized name, page count and position.
  let serials = selected.map((_, index) => index + 1)
  let revision = 0
  let execution = 0
  async function confirmOrder() {
    check()
    await expectAttributes(root, {
      'input-type': rule.mimeTypes[0], 'input-revision': revision, 'execution-id': execution,
      'file-count': selected.length, order: serials.join(','), 'page-count': totalPages, error: null,
    })
    assert.equal(await control(confirm.target).locator('[data-agent-position]').count(), selected.length)
    for (const [position, serial] of serials.entries()) {
      const id = selected[serial - 1]
      await expectAttributes(control(confirm.rowPrefix + serial), { position: position + 1, 'page-count': pages[id].length, error: null })
      assert.ok(await control(confirm.localNamePrefix + serial).textContent() === basename(paths[id]))
    }
  }

  async function confirmResult(targets) {
    await confirmOrder()
    const binding = {
      'input-revision': revision, 'execution-id': execution, 'applied-order': serials.join(','),
      'page-count': totalPages, outcome: recipe.output.outcome,
    }
    await expectAttributes(root, { ...binding, state: 'completed', 'execution-revision': revision })
    for (const target of targets) await expectAttributes(control(target), binding)
    assert.ok(await control('download').isEnabled())
  }

  const actions = []
  const outputs = []
  await expectAttributes(root, { 'input-revision': 0, 'execution-id': 0, 'file-count': 0 })
  // After delivery, explicitly request a different order for a second task.
  // Reuse the same authorized selections and re-enter at the order check.
  for (const requested of [selected, ['A', 'C', 'B']]) {
    const offset = execution ? recipe.steps.indexOf(confirm) : 3
    const filename = 'merged-' + (execution + 1) + '.pdf'
    let targets, saved
    for (const step of recipe.steps.slice(offset)) {
      check()
      actions.push(step.action)
      switch (step.action) {
        case 'select_files':
          assert.equal(step.input, 'files')
          await control(step.target).setInputFiles(selected.map(id => paths[id]))
          revision++
          break
        case 'wait_for':
          await waitForState(session, step)
          await confirmOrder()
          if (step.state === 'ready') await noResult(session)
          else await expectAttributes(root, { 'execution-revision': revision, 'applied-order': serials.join(',') })
          break
        case 'confirm_order': {
          await confirmOrder()
          const desired = requested.map(id => selected.indexOf(id) + 1)
          if (serials[0] !== desired[0]) {
            // This fixture requires exactly one adjacent move.
            assert.deepEqual(desired, [serials[1], serials[0], ...serials.slice(2)])
            await control(step.moveDownPrefix + serials[0]).click({ timeout: step.timeoutMs })
            serials = desired
            revision++
            await expectAttributes(root, { state: 'ready', 'execution-revision': revision - 1 })
            await noResult(session)
            await confirmOrder()
          }
          assert.deepEqual(serials, desired)
          break
        }
        case 'click':
          await confirmOrder()
          await expectAttributes(root, { state: 'ready' })
          await noResult(session)
          assert.ok(await control(step.target).isEnabled())
          await control(step.target).click()
          execution++
          break
        case 'verify':
          targets = step.targets
          await confirmResult(targets)
          break
        case 'download':
          await confirmResult(targets)
          saved = await download(control(step.target), filename, step.timeoutMs)
          break
        case 'verify_file': {
          await confirmResult(targets)
          const disk = readFileSync(join(output, filename))
          assert.ok(disk.equals(saved))
          outputs.push({ revision, execution, ...await verifyMerged(disk, requested) })
          for (const id of selected) assert.ok(originals[id].equals(readFileSync(paths[id])))
          break
        }
        default: assert.fail('Unexpected merge step')
      }
    }
  }
  assert.equal(outputs.length, 2)
  // Probe the page's own refusal and recovery separately from approved recipe inputs.
  const ready = recipe.steps.find(step => step.state === 'ready')
  const rejected = [
    { name: 'encrypted.pdf', buffer: Buffer.from(await fixturePdf({ encrypted: true })), error: 'unsupported_format' },
    { name: 'corrupt.pdf', buffer: Buffer.from('%PDF-1.4\nnot a pdf'), error: 'invalid_input' },
  ]
  let nextSerial = selected.length + 1
  for (const { name, buffer, error } of rejected) {
    const serial = nextSerial++
    await control('add-file').setInputFiles({ name, buffer, mimeType: rule.mimeTypes[0] })
    await waitForState(session, ready, error)
    await expectAttributes(root, {
      'input-revision': ++revision, 'execution-id': execution, 'execution-revision': 2,
      'file-count': 4, order: [...serials, serial].join(','), 'page-count': null,
    })
    await expectAttributes(control(confirm.rowPrefix + serial), { error, 'page-count': null })
    assert.ok(await control('submit').isDisabled())
    await noResult(session)
    await control('remove-' + serial).click()
    revision++
    await expectAttributes(root, { state: 'ready' })
    await confirmOrder()
    assert.ok(await control('submit').isEnabled())
    await noResult(session)
  }
  await control('remove-3').click()
  await expectAttributes(root, { state: 'ready', 'file-count': 2, order: '2,1', 'input-revision': ++revision, 'execution-id': 2, 'execution-revision': 2 })
  await noResult(session)
  await control('add-file').setInputFiles(paths.B)
  await waitForState(session, ready)
  await expectAttributes(root, { order: '2,1,' + nextSerial, 'input-revision': ++revision, 'execution-id': 2, 'page-count': totalPages })
  await noResult(session)
  return { actions, sources: selected.length, totalPages, outputs, sourcesIntact: true, invalidatedOnReorder: true, removedAndReselected: true, rejected: rejected.map(item => item.error) }
}

export async function runMerge(trial) {
  await trial('merge-pdf', exercise, { normal: false })
  await trial('merge-pdf', async (session) => {
    const { control, root, input, recipe } = session
    const paths = await makePdfs(input)
    await control('source-file').setInputFiles([paths.B, paths.A])
    await waitForState(session, recipe.steps.find(step => step.state === 'ready'))
    await expectAttributes(root, { mode: 'normal', 'file-count': 2, 'page-count': 3, order: '1,2' })
    await control('move-up-2').click()
    await expectAttributes(root, { order: '2,1', 'input-revision': 2 })
    assert.ok(await control('submit').isEnabled())
    await control('remove-1').click()
    await expectAttributes(root, { state: 'error', error: 'invalid_input', 'file-count': 1 })
    assert.ok(await control('submit').isDisabled())
    return { reorder: true, tooFewRejected: true }
  }, { normal: true })
}
