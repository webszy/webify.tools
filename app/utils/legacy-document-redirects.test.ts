import assert from 'node:assert/strict'
import { test } from 'node:test'
import { supportedLocales } from '../config/locales.ts'
import { legacyDocumentRedirectRules, migrateLegacyDocumentPath } from './legacy-document-redirects.ts'

test('old PDF Tools paths keep locale, query, and hash on the Document Tools route', () => {
  assert.equal(migrateLegacyDocumentPath('/pdf-tools'), '/document-tools')
  assert.equal(migrateLegacyDocumentPath('/pdf-tools/merge-pdf'), '/document-tools/merge-pdf')
  assert.equal(migrateLegacyDocumentPath('/pdf-tools/split-pdf?x=1'), '/document-tools/split-pdf?x=1')
  assert.equal(migrateLegacyDocumentPath('/en/pdf-tools/merge-pdf'), '/en/document-tools/merge-pdf')
  assert.equal(migrateLegacyDocumentPath('/zh-cn/pdf-tools#section'), '/zh-cn/document-tools#section')
  assert.equal(migrateLegacyDocumentPath('/en/document-tools/merge-pdf'), '/en/document-tools/merge-pdf')
  assert.equal(migrateLegacyDocumentPath('/en/image-tools/pdf-tools'), '/en/image-tools/pdf-tools')
})

test('old PDF Tools routes permanently redirect to Document Tools for every locale', () => {
  const rules = legacyDocumentRedirectRules()
  const prefixes = ['', ...supportedLocales.map(locale => `/${locale.code}`)]

  for (const prefix of prefixes) {
    assert.deepEqual(rules[`${prefix}/pdf-tools`], { redirect: { to: `${prefix}/document-tools`, statusCode: 301 } })
    assert.deepEqual(rules[`${prefix}/pdf-tools/**`], { redirect: { to: `${prefix}/document-tools/**`, statusCode: 301 } })
  }

  assert.equal(Object.values(rules).some(rule => rule.redirect.to.includes('pdf-tools')), false)
  assert.equal(Object.keys(rules).some(path => path.includes('document-tools')), false)
})
