import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from 'vue/compiler-sfc'
import { supportedLocales } from '../../config/locales'
import { documentViewerCopy } from '../../data/document-viewer-content'

test('DocumentText parses as a complete Vue component', async () => {
  const source = await readFile(new URL('../../components/document/DocumentText.vue', import.meta.url), 'utf8')
  const { descriptor, errors } = parse(source)
  assert.deepEqual(errors, [])
  assert.ok(descriptor.scriptSetup)
  assert.ok(descriptor.template)
})

test('every supported locale has complete document viewer copy', () => {
  const english = documentViewerCopy('en')
  function checkShape(value: unknown, reference: unknown, path: string) {
    if (typeof reference === 'string') {
      assert.equal(typeof value, 'string', path)
      assert.ok((value as string).trim(), path)
      const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort()
      assert.deepEqual(placeholders(value as string), placeholders(reference), path)
      return
    }
    if (Array.isArray(reference)) {
      assert.ok(Array.isArray(value), path)
      assert.equal(value.length, reference.length, path)
      reference.forEach((item, index) => checkShape(value[index], item, `${path}.${index}`))
      return
    }
    assert.ok(value && typeof value === 'object', path)
    const source = reference as Record<string, unknown>
    const actual = value as Record<string, unknown>
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(source).sort(), path)
    for (const key of Object.keys(source)) checkShape(actual[key], source[key], `${path}.${key}`)
  }
  for (const { code } of supportedLocales) {
    const content = documentViewerCopy(code)
    checkShape(content, english, code)
    if (code !== 'en') {
      for (const key of ['drop', 'reading', 'securityTitle', 'howToTitle', 'howItWorksTitle', 'faqTitle', 'relatedTitle'] as const) {
        assert.notEqual(content[key], english[key], `${code} ${key}`)
      }
    }
  }
  assert.equal(documentViewerCopy('fr'), english)
})
