import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fixture } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { readStats } from './text-count.mjs'

const id = 'file-text-count'
const sample = name => readFile(new URL('../../app/processing/file-text/fixtures/' + name, import.meta.url))

async function exercise(session, normal = false) {
  const { recipe, root, control, deliver, identity } = session
  const [select, wait, verify, read] = recipe.steps.slice(3)
  const rule = recipe.inputs[select.input]
  assert.equal(select.trigger, 'automatic')
  assert.equal(rule.count, 1)
  assert.equal(wait.state, 'completed')
  assert.ok(wait.require.includes('matchingFormat') && wait.onError === 'stop')
  assert.deepEqual(verify.targets, [read.target])
  assert.equal(recipe.output.type, 'local-data')
  assert.ok(!recipe.output.ocr && !recipe.output.returnExtractedText && !recipe.output.clipboard)
  assert.equal(deliver, undefined)
  const originals = new Map()
  const results = {}
  let revision = 0
  let execution = 0
  async function intact() {
    for (const [path, bytes] of originals) assert.ok(bytes.equals(await readFile(path)), 'source_changed')
  }
  async function clear(button) {
    await control(button).click()
    await expectNoResult(session, {
      state: 'idle', 'input-format': null, 'input-revision': ++revision, 'execution-id': execution,
      'execution-revision': null, reason: null, error: null,
    })
    assert.equal(await root.locator('[data-agent-field]').count(), 0)
  }
  async function selectLocal(name, data, reason) {
    const extension = name.slice(name.lastIndexOf('.'))
    const format = extension.slice(1)
    assert.ok(rule.extensions.includes(extension) && rule.formats.includes(format))
    assert.ok(data.length >= rule.minBytes && data.length <= Math.min(rule.maxBytes, labLimits.bytes))
    const path = await fixture(session, { name: 'MCP_SYNTH_' + name, data })
    originals.set(path, data)
    await intact()
    await identity()
    const picker = control(select.target)
    const error = reason ? (reason === 'encrypted' ? 'unsupported_format' : 'invalid_input') : null
    const before = { 'input-revision': ++revision, 'execution-id': ++execution, 'execution-revision': revision }
    await picker.setInputFiles(path)
    await waitForState(session, wait, { error })
    await expectAttributes(root, { ...before, phase: null, 'input-format': reason ? null : format })
    await intact()
    if (reason) {
      assert.ok(recipe.output.stopWithoutCounts.includes(reason))
      assert.equal(await root.getAttribute(wait.reasonAttribute), reason)
      await expectNoResult(session)
      assert.equal(await root.locator('[data-agent-field]').count(), 0)
      return
    }
    await expectAttributes(root, { outcome: recipe.output.outcome, reason: null })
  }
  async function count(format, data, expected) {
    const fields = Object.keys(expected)
    // Request the optional field on DOCX as well. It must be absent, not zero.
    if (format === 'docx') fields.push('pageCount')
    assert.ok(fields.every(name => recipe.parameters.fields.allowed.includes(name) && read.fields.includes(name)))
    await selectLocal('count.' + format, data)
    const stats = await readStats(session, fields)
    assert.deepEqual(stats, expected)
    results[format] = stats
  }

  // Fixed answers from the authored text and the existing fixture generator.
  // Only explicitly requested numbers enter the receipt, never the source.
  await count('txt', Buffer.from('Hello 世界 3.50!\n\nRead'), normal ? { totalWords: 5 } : {
    totalWords: 5, englishWords: 2, numericTokens: 1, chineseCharacters: 2, characters: 20,
    charactersWithoutSpaces: 16, sentences: 2, paragraphs: 2, lines: 3, readingSeconds: 1,
  })
  if (!normal) {
    await clear('replace')
    // Negative probes never try to deliver a partial count or a zero fallback.
    await selectLocal('blank.txt', Buffer.from(' \n\t'), 'empty')
    await selectLocal('bad.docx', Buffer.from('invalid'), 'unreadable')
    await selectLocal('scanned.pdf', await sample('scanned.pdf'), 'no_text')
    const encrypted = new URL('../../app/processing/document-metadata/fixtures/password-protected.pdf', import.meta.url)
    await selectLocal('locked.pdf', await readFile(encrypted), 'encrypted')
    await count('docx', await sample('rich.docx'), { totalWords: 42, englishWords: 41, numericTokens: 1 })
    await clear('reset')
    await count('md', Buffer.from('# Title\n\n[A](https://example.invalid/) 中文.'), { totalWords: 4, englishWords: 2 })
    await clear('replace')
    await count('pdf', await sample('sample.pdf'), { totalWords: 67, numericTokens: 6, lines: 7, pageCount: 3 })
  }
  await intact()
  return results
}

export async function runFileTextCount(trial) {
  await trial(id, exercise)
  await trial(id, session => exercise(session, true), { normal: true })
}
