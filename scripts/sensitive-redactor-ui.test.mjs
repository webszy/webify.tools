import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse, compileScript } from 'vue/compiler-sfc'
import { createSSRApp, h, ref, useId } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'
import { en } from '../app/i18n/en.ts'
import { fill, lookup } from '../app/i18n/translate.ts'

// Render the actual review component in isolation to test safe display and gating.
const { descriptor } = parse(await readFile(new URL('../app/components/privacy/RedactionReview.vue', import.meta.url), 'utf8'))
const compiled = compileScript(descriptor, { id: 'redaction-review-test', inlineTemplate: true }).content
const { outputText } = ts.transpileModule(compiled, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } })
const source = outputText.replaceAll('from "vue"', `from ${JSON.stringify(import.meta.resolve('vue'))}`).replaceAll("from 'vue'", `from ${JSON.stringify(import.meta.resolve('vue'))}`)
const Review = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default
globalThis.useId = useId
globalThis.useI18n = () => ({ t: (key, vars) => fill(lookup(en, key), vars), htmlLang: ref('en') })

async function render(state, props = {}) {
  const app = createSSRApp({ render: () => h(Review, { state, ...props }) })
  app.component('UIcon', { render: () => h('span') })
  return renderToString(app)
}

test('empty and selected files never claim a scan, zero matches, or success', async () => {
  for (const state of ['empty', 'selected']) {
    const html = await render(state)
    assert.ok(html.includes(state === 'empty' ? en.pages.redaction.reviewStates.empty : en.pages.redaction.noFilePreview))
    assert.ok(html.includes(en.pages.redaction.notScanned))
    assert.doesNotMatch(html, /type="checkbox"|class="match-list"|download|aria-busy="true"/)
    assert.ok(!html.includes(en.pages.redaction.noSensitive))
  }
})

test('scanning is indeterminate, accessible, cancelable, and does not invent matches', async () => {
  const html = await render('scanning')
  assert.match(html, /aria-busy="true"/)
  assert.match(html, /role="status"/)
  assert.ok(html.includes(en.common.cancel))
  assert.doesNotMatch(html, /\d+%|type="checkbox"|class="match-list"/)
  assert.ok(!html.includes(en.pages.redaction.notScanned))
})

test('review displays supplied masked matches safely and counts only selected items', async () => {
  const html = await render('review', { matches: [
    { id: 'a', type: 'email', maskedPreview: '<img src=x onerror="alert(1)">', location: { kind: 'json', path: '<script>cell</script>' }, decision: 'redact', confidence: 'high' },
    { id: 'b', type: 'phone', maskedPreview: '••••1234', location: { kind: 'cell', sheet: 'Sheet1', cell: 'B2' }, decision: 'keep', confidence: 'medium' },
  ] })
  assert.ok(html.includes('Redacted: 1'))
  assert.ok(html.includes('Kept: 1'))
  assert.ok(html.includes('High confidence'))
  assert.match(html, /&lt;img/)
  assert.match(html, /&lt;script&gt;cell&lt;\/script&gt;/)
  assert.doesNotMatch(html, /<img|<script/)
  assert.ok(html.includes(en.pages.redaction.redactMatch))
  assert.ok(html.includes(en.pages.redaction.keepMatch))
  assert.ok(html.includes(en.pages.redaction.apply))
})

test('no-match review requires human checking; file export can still preserve validated content', async () => {
  const html = await render('review')
  assert.ok(html.includes(en.pages.redaction.noSensitive))
  assert.doesNotMatch(html, /<button[^>]*disabled/)
  assert.match(await render('review', { applyDisabled: true }), /<button[^>]*disabled/)
})

test('error offers retry and completed is rendered only with an explicit completed state', async () => {
  const failed = await render('error', { error: '<b>Unavailable</b>' })
  assert.match(failed, /role="alert"/)
  assert.ok(failed.includes('&lt;b&gt;Unavailable&lt;/b&gt;'))
  assert.ok(failed.includes(en.common.tryAgain))

  const completed = await render('completed')
  assert.match(completed, /role="status"/)
  assert.ok(completed.includes(en.common.done))
  assert.ok(!completed.includes(en.pages.redaction.notScanned))
  assert.doesNotMatch(completed, /download|href=/)
})
