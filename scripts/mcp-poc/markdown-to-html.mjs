import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { en } from '../../app/i18n/en.ts'
import { readMarkdownFile } from '../../app/processing/markdown-to-html/input.ts'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { markdownSample, verifyMarkdownHtml } from './markdown-verify.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const id = 'markdown-to-html'
const ui = en.pages.markdownToHtml
const title = en.tools[id].content.heading

// Only the authorized local value is consumed. No path lookup, directory
// expansion, clipboard fallback or forwarding of source text to discovery.
export async function markdownInput({ inputs }, request) {
  assert.ok(request && Object.keys(request).length === 1, 'invalid_input')
  if (Object.hasOwn(request, 'text')) {
    const { text } = request
    assert.ok(typeof text === 'string' && text.trim(), 'invalid_input')
    assert.ok(Buffer.byteLength(text) <= Math.min(inputs.text.maxBytes, labLimits.bytes), 'resource_limit')
    return text.replace(/\r\n?/g, '\n')
  }
  const file = request.file
  assert.ok(Object.hasOwn(request, 'file') && file && Buffer.isBuffer(file.data), 'invalid_input')
  assert.ok(typeof file.name === 'string' && !/[/\\\0]/.test(file.name)
    && inputs.file.extensions.some(ext => file.name.toLowerCase().endsWith(ext)), 'invalid_input')
  assert.ok(file.data.length <= Math.min(inputs.file.maxBytes, labLimits.bytes), 'resource_limit')
  const text = await readMarkdownFile(new File([file.data], file.name))
  assert.ok(text.trim(), 'invalid_input')
  return text
}

function steps({ recipe }) {
  assert.equal(recipe.page.locale, 'en')
  assert.deepEqual(recipe.steps.slice(3).map(step => step.action), [
    'select_files', 'set_parameter', 'wait_for', 'verify', 'read_result', 'download', 'verify_file',
  ])
  const [select, input, wait, verify, read, download, checkFile] = recipe.steps.slice(3)
  assert.equal(select.when, 'file')
  assert.equal(input.when, 'text')
  assert.equal(input.parameter, 'text')
  assert.equal(wait.state, 'completed')
  assert.equal(read.when, 'dataOutput')
  assert.equal(read.attribute, 'data-agent-field')
  assert.deepEqual(read.fields, ['html'])
  assert.ok(read.textOnly && read.recheckCurrentResult && !read.snapshots && verify.targets.includes(read.target))
  assert.ok(read.require.includes('inertHtmlFragment') && checkFile.require.includes('inertHtmlDocument'))
  assert.ok(recipe.output.treatTextAsUntrusted && !recipe.output.execute && !recipe.output.followLinks && !recipe.output.fetchResources)
  assert.equal(download.when, 'fileOutput')
  assert.equal(checkFile.when, 'fileOutput')
  assert.deepEqual(download.targets, ['download-html'])
  return { select, input, wait, read, download }
}

async function current(session, source, revision, execution = revision) {
  const { wait, download } = steps(session)
  await waitForState(session, wait)
  await expectAttributes(session.root, { view: 'code' })
  const task = await session.binding(session.control(download.targets[0]))
  assert.deepEqual(task, {
    'input-revision': String(revision), 'execution-id': String(execution), 'input-source': source, outcome: 'html',
  })
  return task
}

async function readFragment(session, sample, previous) {
  const { control, recipe, binding } = session
  const { input, read } = steps(session)
  const text = await markdownInput(recipe, { text: sample.text })
  const editor = control(input.target)
  // Chrome may emit many input events for one multiline fill. Count only
  // events on this editor, without copying any intermediate draft.
  const trace = await editor.evaluateHandle(field => {
    const node = field.closest('[data-agent-tool]')
    const counts = { edits: 0, nonempty: 0, processing: 0, stale: false }
    function record() {
      counts.edits++
      if (field.value.length) counts.nonempty++
    }
    field.addEventListener('input', record)
    const observer = new MutationObserver(() => {
      if (node.dataset.agentState === 'processing') {
        counts.processing++
        if (node.dataset.agentOutcome || node.querySelector('[data-agent-id="result"], [data-agent-id="download-html"]')) counts.stale = true
      }
    })
    observer.observe(node, { attributes: true, attributeFilter: ['data-agent-state', 'data-agent-input-revision'] })
    return { counts, stop() { observer.disconnect(); field.removeEventListener('input', record) } }
  })
  try {
    await editor.fill(text)
    const { edits, nonempty, processing, stale } = await trace.evaluate(({ counts }) => counts)
    assert.ok(edits >= nonempty && nonempty > 0 && processing > 0 && !stale)
    const revision = previous.revision + edits
    const execution = previous.execution + nonempty
    const task = await current(session, 'text', revision, execution)
    assert.ok(await editor.inputValue() === text, 'editor_mismatch')
    const result = control(read.target)
    assert.equal(await result.getAttribute(read.attribute), read.fields[0])
    assert.ok(await result.isVisible())
    // The code field is the sole data source. Never read a rendered preview,
    // parse an arbitrary piece of page markup, or expose raw HTML in the log.
    const fragment = await result.evaluate((node, max) => {
      if (node.tagName !== 'CODE' || node.childElementCount || node.textContent.length > max) return null
      return node.textContent
    }, labLimits.outputBytes)
    assert.ok(fragment && Buffer.byteLength(fragment) <= labLimits.outputBytes)
    const summary = verifyMarkdownHtml(fragment, { kind: 'fragment', expected: sample.expected })
    assert.deepEqual(await binding(), task)
    return { ...summary, revision, execution, edits, nonempty }
  }
  finally {
    await trace.evaluate(({ stop }) => stop())
    await trace.dispose()
  }
}

async function auditPreview({ root, page, control, identity }, expected) {
  assert.equal(page.frames().length, 1)
  await root.getByRole('tab', { name: en.common.preview, exact: true }).click()
  const preview = root.locator('iframe[title]')
  await preview.waitFor({ state: 'visible' })
  const child = page.mainFrame().childFrames()
  assert.equal(child.length, 1)
  const frame = child[0]
  await frame.locator('h1').waitFor()
  assert.equal(await frame.evaluate(() => document.URL), 'about:srcdoc')
  assert.equal(await frame.evaluate(() => self.origin), 'null')
  assert.equal(await frame.locator('a[href],script,img').count(), 0)
  assert.equal(page.frames().length, 2)
  assert.equal(await preview.count(), 1)
  assert.equal(await preview.getAttribute('title'), ui.previewTitle)
  assert.equal(await preview.getAttribute('sandbox'), '')
  assert.equal(await preview.getAttribute('referrerpolicy'), 'no-referrer')
  assert.equal(await preview.getAttribute('src'), null)
  assert.ok(await preview.evaluate(node => node.contentDocument === null))
  await control('result').waitFor({ state: 'hidden' })
  await identity()
  const srcdoc = await preview.getAttribute('srcdoc')
  return verifyMarkdownHtml(srcdoc, { kind: 'preview', lang: 'en', title, expected })
}

async function textTrial(session, normal = false) {
  const { control, outputKind, deliver } = session
  const { input } = steps(session)
  assert.equal(outputKind, 'data')
  assert.equal(deliver, undefined)
  assert.ok(await control(input.target).inputValue() === (normal ? ui.example : ''), 'initial_input_mismatch')
  assert.equal(await control('download-html').count(), 0)
  const first = await readFragment(session, markdownSample('MCP_SYNTH_One'), { revision: 0, execution: 0 })
  if (normal) return { first }
  const sample = markdownSample('MCP_SYNTH_Two')
  const edited = await readFragment(session, sample, first)
  const preview = await auditPreview(session, sample.expected)
  await expectAttributes(session.root, { state: 'completed', view: 'preview', 'input-revision': edited.revision, 'execution-id': edited.execution })
  // Exercise pagehide without leaving the controlled origin. A persisted
  // document must not retain the editor, preview or a usable export.
  await session.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await expectNoResult(session, { state: 'mounting', 'input-source': null, 'execution-revision': null })
  assert.ok(await control(input.target).inputValue() === '')
  assert.equal(await session.root.locator('iframe').count(), 0)
  assert.equal(await control('download-html').count(), 0)
  return { first, edited, preview, noDownload: true, clearedOnPageHide: true }
}

async function fileTrial(session) {
  const { recipe, control, binding, deliver, outputKind } = session
  const { select, input, wait, download } = steps(session)
  assert.equal(outputKind, 'html')
  const sample = markdownSample('MCP_SYNTH_File')
  const file = { name: 'MCP_SYNTH_article.markdown', data: Buffer.from('\ufeff' + sample.text.replaceAll('\n', '\r\n')) }
  const normalized = await markdownInput(recipe, { file })
  assert.ok(normalized === sample.text, 'text_normalization')
  const path = await fixture(session, file)
  const intact = async () => assert.ok((await readFile(path)).equals(file.data), 'source_changed')
  await intact()
  const picker = control(select.target)
  await picker.setInputFiles(path)
  await current(session, 'file', 1)
  // Identical bytes still require a fresh execution and result binding.
  await picker.setInputFiles(path)
  const task = await current(session, 'file', 2)
  assert.ok(await control(input.target).inputValue() === normalized, 'file_input_mismatch')
  const button = control(download.targets[0])
  let document
  await deliver(button, 'markdown.html', download, async bytes => {
    document = verifyMarkdownHtml(bytes, { kind: 'document', lang: 'en', title, expected: sample.expected })
    await intact()
    assert.deepEqual(await binding(button), task)
  })
  // Deliberately invalid replacement outside the successful export. Even if
  // the old editor draft remains visible, the previous task cannot be reused.
  const oldButton = await button.elementHandle()
  try {
    await picker.setInputFiles({ name: 'MCP_SYNTH_binary.md', mimeType: 'text/markdown', buffer: Buffer.from([65, 0, 66]) })
    await waitForState(session, wait, { error: 'invalid_input' })
    await expectNoResult(session, { 'input-revision': 3, 'execution-id': 2, 'execution-revision': null })
    assert.equal(await button.count(), 0)
    await oldButton.evaluate(node => node.click())
  }
  finally { await oldButton.dispose() }
  await intact()
  return { document, sourceIntact: true, sameFileReselected: true, invalidReplacementRejected: true }
}

export async function runMarkdownToHtml(trial) {
  await trial(id, textTrial, { outputKind: 'data' })
  await trial(id, fileTrial, { outputKind: 'html' })
  await trial(id, session => textTrial(session, true), { outputKind: 'data', normal: true })
}
