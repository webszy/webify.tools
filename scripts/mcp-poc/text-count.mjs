import assert from 'node:assert/strict'
import { normalizeLineEndings } from '../../app/processing/text-stats/analyze.ts'
import { labLimits } from './local-session.mjs'
import { expectAttributes, waitForState } from './recipe-dom.mjs'

function requested(recipe, fields) {
  const rule = recipe.parameters.fields
  const read = recipe.steps.at(-1)
  assert.ok(Array.isArray(fields) && fields.length >= rule.minItems && fields.length <= rule.allowed.length
    && rule.unique && new Set(fields).size === fields.length, 'invalid_fields')
  for (const field of fields) {
    assert.ok(rule.allowed.includes(field) && read.fields.includes(field) && Object.hasOwn(recipe.output.units, field), 'invalid_fields')
  }
  return [...fields]
}

// Shared by the text and file counters. Only a named numeric attribute on a
// single current result may cross the browser boundary, never its text.
export async function readStats({ recipe, root, control, binding }, requestedFields) {
  const fields = requested(recipe, requestedFields)
  const [verify, read] = recipe.steps.slice(-2)
  assert.ok(recipe.output.requestedFieldsOnly && !recipe.output.clipboard && recipe.output.type === 'local-data')
  assert.ok(read.action === 'read_result' && read.recheckCurrentResult && !read.snapshots)
  assert.deepEqual(verify.targets, [read.target])
  assert.equal(read.attribute, 'data-agent-field')
  assert.equal(read.valueAttribute, 'data-agent-value')
  assert.equal(read.numeric, 'nonNegativeSafeInteger')
  assert.deepEqual(read.decimal, ['readingSeconds'])
  const before = await binding()
  assert.equal(before.outcome, recipe.output.outcome)
  const result = control(read.target)
  const output = {}
  for (const field of fields) {
    const node = result.locator('[' + read.attribute + '="' + field + '"]')
    const format = read.whenFormat?.[field]
    if (format) {
      const actual = await root.getAttribute('data-agent-input-format')
      assert.ok(recipe.inputs.file.formats.includes(actual))
      if (actual !== format) {
        assert.equal(read.notApplicable, 'absent')
        assert.equal(await node.count(), 0)
        continue
      }
    }
    assert.equal(await node.count(), 1, 'ambiguous_or_missing_field')
    const value = await node.evaluate((element, { attribute, decimal }) => {
      const raw = element.getAttribute(attribute)
      if (!raw || raw.length > 32 || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)) return null
      const n = Number(raw)
      if (String(n) !== raw || !Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER) return null
      return decimal || Number.isSafeInteger(n) ? n : null
    }, { attribute: read.valueAttribute, decimal: read.decimal.includes(field) })
    assert.notEqual(value, null, 'invalid_numeric_field')
    output[field] = value
  }
  assert.deepEqual(await binding(), before)
  return output
}

function localText(recipe, value) {
  const input = recipe.inputs.text
  assert.ok(input.localOnly && !input.clipboard && input.treatTextAsUntrusted && !input.trim && input.allowEmpty)
  assert.equal(input.normalizeNewlines, 'lf')
  assert.equal(typeof value, 'string', 'invalid_input')
  assert.ok(Buffer.byteLength(value) <= labLimits.bytes, 'resource_limit')
  return normalizeLineEndings(value)
}

async function exercise(session, normal = false) {
  const { recipe, control, root, deliver } = session
  const [edit, wait] = recipe.steps.slice(3)
  assert.equal(deliver, undefined)
  assert.equal(edit.action, 'set_parameter')
  assert.equal(edit.parameter, 'text')
  assert.equal(edit.trigger, 'automatic')
  assert.equal(edit.commit, 'input')
  assert.equal(wait.revisions, 'editorSnapshot')
  const editor = control(edit.target)
  assert.equal(await editor.count(), 1)
  assert.equal(await root.locator('[data-agent-value]').count(), 0)
  let revision = 0

  async function check(expected) {
    await waitForState(session, wait)
    await expectAttributes(root, { 'input-revision': revision, 'execution-id': revision, 'execution-revision': revision })
    const values = await readStats(session, Object.keys(expected))
    assert.deepEqual(values, expected)
    return values
  }

  async function count(text, expected) {
    requested(recipe, Object.keys(expected))
    const value = localText(recipe, text)
    // A multiline fill can cause several native input events. Count those
    // events without reading the editor contents or logging any draft.
    const trace = await editor.evaluateHandle(field => {
      let edits = 0
      const record = () => { edits++ }
      field.addEventListener('input', record)
      return { finish() { field.removeEventListener('input', record); return edits } }
    })
    try {
      if (value === '' && revision === 0) await editor.dispatchEvent('input')
      else await editor.fill(value)
    }
    finally {
      const edits = await trace.evaluate(({ finish }) => finish())
      await trace.dispose()
      assert.ok(edits > 0)
      revision += edits
    }
    return check(expected)
  }

  if (normal) return count('Hello', { totalWords: 1, readingSeconds: 0.3 })
  for (const invalid of [[], ['characters', 'characters'], ['text'], ['pageCount'], ['*']]) {
    await assert.rejects(readStats(session, invalid), /invalid_fields/)
  }
  assert.throws(() => localText(recipe, undefined), /invalid_input/)
  await count('', { totalWords: 0, lines: 0, readingSeconds: 0 })
  await count('  \n\t ', { characters: 5, charactersWithoutSpaces: 0, paragraphs: 0, lines: 2, sentences: 0 })
  const mixed = 'Hi 世界! 3.50 👩‍💻\n\nA 1,234?'
  await count(mixed.replaceAll('\n', '\r\n'), {
    totalWords: 6, chineseCharacters: 2, englishWords: 2, numericTokens: 2,
    characters: 23, charactersWithoutSpaces: 17, sentences: 2, paragraphs: 2, lines: 3, readingSeconds: 1,
  })
  await count(mixed, { totalWords: 6, characters: 23, paragraphs: 2 })
  // Issue two edits in the same browser turn so that the second snapshot
  // lands inside the first throttle window even on a busy CI machine.
  const first = localText(recipe, 'MCP_SYNTH_'.repeat(20001))
  const last = localText(recipe, 'Go '.repeat(7000) + '世界!')
  assert.ok(first.length >= wait.scheduling.longThrottleFrom && last.length >= wait.scheduling.throttleFrom)
  const expected = { totalWords: 7002, characters: 21003, readingSeconds: 2100.4 }
  requested(recipe, Object.keys(expected))
  const pending = await editor.evaluate(async (field, edits) => {
    const workspace = field.closest('[data-agent-tool]')
    const states = []
    for (const value of edits) {
      field.value = value
      field.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await Promise.resolve()
      const { agentState, agentInputRevision, agentExecutionId, agentOutcome } = workspace.dataset
      states.push([agentState, agentInputRevision, agentExecutionId, agentOutcome,
        workspace.querySelectorAll('[data-agent-id="result"], [data-agent-value]').length])
    }
    return states
  }, [first, last])
  for (const state of pending) {
    revision++
    assert.deepEqual(state, ['processing', String(revision), String(revision), undefined, 0])
  }
  return check(expected)
}

export async function runWordCounter(trial) {
  await trial('word-counter', exercise)
  await trial('word-counter', session => exercise(session, true), { normal: true })
}
