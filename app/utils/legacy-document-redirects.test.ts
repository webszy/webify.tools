import assert from 'node:assert/strict'
import { test } from 'node:test'
import { supportedLocales } from '../config/locales.ts'
import { legacyPublicRedirectRules, legacyToolRedirects, migrateLegacyDocumentPath, migrateLegacyPublicPath } from './legacy-document-redirects.ts'
import { buildLocalePath, normalizePublicPath } from './locale.ts'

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
  const rules = legacyPublicRedirectRules()
  const prefixes = ['', ...supportedLocales.map(locale => `/${locale.code}`)]

  for (const prefix of prefixes) {
    const targetPrefix = prefix || '/en'
    assert.deepEqual(rules[`${prefix}/pdf-tools`], { redirect: { to: `${targetPrefix}/document-tools`, statusCode: 301 } })
    assert.deepEqual(rules[`${prefix}/pdf-tools/**`], { redirect: { to: `${targetPrefix}/document-tools/**`, statusCode: 301 } })
    for (const slug of ['merge-pdf', 'split-pdf', 'document-viewer']) {
      assert.deepEqual(rules[`${prefix}/pdf-tools/${slug}/`], { redirect: { to: `${targetPrefix}/document-tools/${slug}`, statusCode: 301 } })
    }
  }

  assert.equal(Object.values(rules).some(rule => rule.redirect.to.includes('pdf-tools')), false)
  assert.equal(Object.keys(rules).some(path => path.includes('document-tools')), false)
  for (const prefix of prefixes) {
    assert.equal(rules[`${prefix}/print-multiple-images-on-one-page/`], undefined, 'Root-level document tools must not redirect to themselves')
  }
})

test('saved tool aliases resolve directly to the corresponding localized tool and retain parameters', () => {
  const rules = legacyPublicRedirectRules()
  for (const { path, target } of legacyToolRedirects) {
    assert.deepEqual(rules[path]?.redirect, { to: `/en${target}`, statusCode: 301 })
    assert.equal(migrateLegacyPublicPath(`${path}/?mode=batch#settings`), `${target}?mode=batch#settings`)
    assert.equal(normalizePublicPath(buildLocalePath('en', migrateLegacyPublicPath(path))), `/en${target}`)
    for (const { code } of supportedLocales) {
      assert.deepEqual(rules[`/${code}${path}`]?.redirect, { to: `/${code}${target}`, statusCode: 301 })
      assert.equal(rules[`/${code}${target}`], undefined)
      assert.equal(migrateLegacyPublicPath(`/${code}${path}?utm_source=test#settings`), `/${code}${target}?utm_source=test#settings`)
      assert.equal(migrateLegacyPublicPath(`/${code}${target}?x=1`), `/${code}${target}?x=1`)
    }
  }
  assert.equal(migrateLegacyPublicPath('/image-tools/not-a-tool'), '/image-tools/not-a-tool')
  assert.equal(migrateLegacyPublicPath('/en/pdf-tools/merge-pdf?x=1'), '/en/document-tools/merge-pdf?x=1')
})
