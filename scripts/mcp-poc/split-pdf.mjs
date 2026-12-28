import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { assertPageGroups, everyPageGroups, parsePageRanges } from '../../app/processing/split-pdf/ranges.ts'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const label = group => group.length === 1 ? String(group[0]) : group[0] + '-' + group.at(-1)

// This page accepts one closed, ascending interval per group. Round-trip the
// authorized lists through the actual parser to catch any implicit expansion.
export function splitPlan(recipe, pageCount, request) {
  const { members } = recipe.output
  assert.ok(Number.isSafeInteger(pageCount) && pageCount >= recipe.inputs.file.minPages)
  const option = recipe.parameters.mode.options.find(item => item.value === request.mode)
  assert.ok(option, 'explicit_page_selection_required')
  const every = option.value === 'every'
  assert.deepEqual(Object.keys(request).sort(), every ? ['mode'] : ['groups', 'mode'])
  const count = every ? pageCount : request.groups?.length
  assert.ok(count >= members.minCount && count <= members.maxCount, 'resource_limit')
  const groups = every ? everyPageGroups(pageCount) : request.groups
  assert.ok(Array.isArray(groups) && groups.every(group => Array.isArray(group) && group.length <= pageCount))
  assertPageGroups(groups, pageCount)
  // Reject gaps before the parser can expand distant endpoints.
  for (const group of groups) assert.ok(group.every((page, i) => page === group[0] + i), 'parameter_mismatch')
  const labels = groups.map(label)
  const effective = every ? 'every' : labels.join(',')
  if (!every) {
    const actual = parsePageRanges(effective, pageCount)
    assert.ok(actual.ok)
    assert.deepEqual(actual.groups, groups, 'parameter_mismatch')
  }
  return { option, groups, labels, effective }
}

export async function numberedPdf(numbers) {
  const pdf = await PDFDocument.create()
  for (const n of numbers) pdf.addPage([240 + n, 180]).drawText('Page ' + n, { x: 30, y: 72, size: 28 })
  return Buffer.from(await pdf.save())
}

// Parse the source as well as the staged outputs. These inert fixtures carry
// both a visible page number and a distinct media box for every source page.
export async function readNumberedPages(bytes, count) {
  assert.ok(bytes.length > 0 && bytes.length <= labLimits.bytes)
  assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-')
  const task = getDocument({
    data: Uint8Array.from(bytes), isEvalSupported: false, stopAtErrors: true, disableFontFace: true, useSystemFonts: true,
  })
  try {
    const pdf = await task.promise
    assert.equal(pdf.numPages, count)
    assert.equal(await pdf.getJSActions(), null)
    assert.equal(await pdf.getOpenAction(), null)
    const pages = []
    for (let index = 1; index <= count; index++) {
      const page = await pdf.getPage(index)
      assert.equal(await page.getJSActions(), null)
      assert.deepEqual(await page.getAnnotations(), [])
      const text = (await page.getTextContent()).items.map(item => item.str).join('')
      assert.match(text, /^Page [1-9][0-9]*$/)
      const number = Number(text.slice(5))
      assert.deepEqual([page.view, page.rotate, page.userUnit], [[0, 0, 240 + number, 180], 0, 1])
      pages.push(number)
      page.cleanup()
    }
    return pages
  }
  finally { await task.destroy() }
}

export async function verifyParts(parts, requested, groups, source) {
  assert.deepEqual([...parts.keys()], requested)
  assert.equal(requested.length, groups.length)
  const actual = []
  for (const [index, group] of groups.entries()) {
    const pages = await readNumberedPages(parts.get(requested[index]), group.length)
    assert.deepEqual(pages, group.map(page => source[page - 1]), 'Wrong source page or order')
    actual.push(pages)
  }
  return actual
}

async function exercise(session, normal = false) {
  const { recipe, control, root, binding, deliverGroup } = session
  const [select, ready, mode, ranges, confirm, submit, completed, result, download, verify] = recipe.steps.slice(3)
  const sourceNumbers = normal ? [1, 2] : [1, 2, 3, 4, 5, 6, 7]
  const data = await numberedPdf(sourceNumbers)
  const rule = recipe.inputs.file
  assert.ok(data.length >= rule.minBytes && data.length <= labLimits.bytes && !rule.encrypted)
  assert.ok(rule.mimeTypes.includes('application/pdf') && sourceNumbers.length <= 10)
  const source = await readNumberedPages(data, sourceNumbers.length)
  assert.deepEqual(source, sourceNumbers)
  const path = await fixture(session, { name: 'MCP_SYNTH_numbered.pdf', data })
  const intact = async () => assert.ok(data.equals(await readFile(path)), 'Source changed')
  const input = { 'input-revision': 1, 'page-count': source.length, 'input-type': 'application/pdf', 'input-bytes': data.length }
  const noGroup = async extra => {
    await expectNoResult(session, { 'applied-groups': null, 'output-count': null, ...extra })
    assert.equal(await root.locator('[data-agent-member-bytes]').count(), 0)
  }
  await control(select.target).setInputFiles(path)
  await waitForState(session, ready)
  await noGroup({ ...input, 'execution-id': 0, 'effective-mode': recipe.parameters.mode.default, 'planned-count': source.length })
  // Deliberately omit page 3 and request groups out of numeric order.
  const request = normal ? { mode: 'every' } : { mode: 'ranges', groups: [[4, 5, 6], [1, 2], [7]] }
  const plan = splitPlan(recipe, source.length, request)
  assert.equal(mode.commit, 'clickOption')
  await control(plan.option.target).click()
  assert.ok(await control(plan.option.readBack).isChecked())
  if (request.mode === ranges.when) {
    await control(ranges.target).fill(plan.effective)
    assert.equal(await control(ranges.target).inputValue(), plan.effective)
  } else assert.equal(await control(ranges.target).count(), 0)
  const current = {
    ...input, 'effective-mode': request.mode, 'effective-groups': plan.effective, 'planned-count': plan.groups.length,
  }
  assert.ok(confirm.require.includes('exactRequestedSet') && submit.count === 1)
  await session.identity()
  await intact()
  await noGroup({ ...current, state: 'ready', 'execution-id': 0 })
  await control(submit.target).click()
  await waitForState(session, completed)
  assert.ok(result.matchRoot.includes('outputCount'))
  const task = await binding()
  const requested = plan.groups.map((_, index) => 'part-' + (index + 1))
  const members = requested.map((kind, index) => ({
    kind, name: kind + '.pdf', button: control(download.target.replace('{position}', String(index + 1))), step: download,
  }))
  async function check() {
    await intact()
    await expectAttributes(root, {
      ...current, 'execution-id': 1, 'execution-revision': 1, 'applied-mode': request.mode, 'applied-groups': plan.effective,
      'output-count': requested.length, outcome: recipe.output.outcome,
    })
    assert.deepEqual(await binding(), task)
    assert.equal(await control(result.targets[0]).locator('[data-agent-member-bytes]').count(), requested.length)
    for (const [index, { button }] of members.entries()) {
      await expectAttributes(button, { position: index + 1, 'member-pages': plan.labels[index] })
    }
  }
  let verified
  await deliverGroup({
    members, requested, check,
    async verify(parts) {
      assert.ok(verify.require.includes('matchingSourcePages'))
      verified = await verifyParts(parts, requested, plan.groups, source)
    },
  })

  if (!normal) {
    const old = await members[0].button.elementHandle()
    try {
      for (const text of ['2-3', plan.effective]) {
        await control(ranges.target).fill(text)
        await noGroup({ state: 'ready', 'execution-id': 1, 'effective-groups': text })
        await old.evaluate(node => node.click())
      }
    }
    finally { await old.dispose() }
    for (const invalid of ['2-4,4-5', '1,8']) {
      await control(ranges.target).fill(invalid)
      await noGroup({ state: 'error', error: 'invalid_input', 'execution-id': 1, 'effective-groups': null, 'planned-count': 0 })
      assert.ok(await control(submit.target).isDisabled())
    }
    await control(ranges.target).fill('1-2')
    await noGroup({ state: 'ready', error: null, 'effective-groups': '1-2' })
    const started = await control(submit.target).evaluate(async (submit, cancel) => {
      submit.click()
      await Promise.resolve()
      const root = submit.closest('[data-agent-tool]')
      const { agentState, agentExecutionId } = root.dataset
      root.querySelector('[data-agent-id="' + cancel + '"]').click()
      return [agentState, agentExecutionId]
    }, completed.cancelTarget)
    assert.deepEqual(started, ['processing', '2'])
    await noGroup({ state: 'cancelled', 'execution-id': 2 })
    await control('replace').click()
    await noGroup({ state: 'idle', 'input-revision': 2, 'page-count': null })
    await control(select.target).setInputFiles({ name: 'MCP_SYNTH_bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid') })
    await waitForState(session, ready, { error: 'invalid_input' })
    await noGroup({ 'input-revision': 3, 'execution-id': 2, 'input-type': null })
  }
  await intact()
  return { mode: request.mode, sourcePages: source.length, groups: verified, sourceIntact: true,
    ...(normal ? {} : { rejectedOverlapAndBounds: true, previousInvalidated: true, cancelled: true, invalidReplacement: true }) }
}

export async function runSplitPdf(trial) {
  await trial('split-pdf', exercise)
  await trial('split-pdf', session => exercise(session, true), { normal: true })
}
