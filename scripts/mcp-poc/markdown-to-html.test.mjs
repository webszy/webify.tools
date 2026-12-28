import assert from 'node:assert/strict'
import test from 'node:test'
import { markdownToHtmlDefinition as recipe } from '../../app/agent/tools/markdown-to-html.ts'
import { markdownInput } from './markdown-to-html.mjs'

test('Markdown local slots require exactly one explicit source and enforce the UTF-8 budget before binding', async () => {
  const text = '中文'
  const file = { name: 'note.MD', data: Buffer.from(text) }
  assert.equal(await markdownInput(recipe, { text }), text)
  assert.equal(await markdownInput(recipe, { file }), text)
  for (const invalid of [{}, { text, file }, { text, clipboard: true }, { text: true }, { text: ' ' }, { path: 'note.md' },
    { file: { ...file, name: '../note.md' } }, { file: { ...file, name: 'note.html' } }]) {
    await assert.rejects(markdownInput(recipe, invalid), /invalid_input/)
  }
  const limited = { inputs: { text: { maxBytes: 5 }, file: { ...recipe.inputs.file, maxBytes: 5 } } }
  for (const source of [{ text }, { file }]) await assert.rejects(markdownInput(limited, source), /resource_limit/)
  for (const values of [[0xff], [65, 0, 66]]) {
    await assert.rejects(markdownInput(recipe, { file: { ...file, data: Buffer.from(values) } }))
  }
})
