import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales, isSupportedLocale } from '../config/locales'
import { en } from '../i18n/en'
import { tools } from '../data/tools'
import { knownPublicPaths } from './public-paths'
import { localeAlternates, pageCanonicalUrl } from './locale-seo'
import { buildLocalePath, normalizePublicPath, stripLocalePath, switchLocalePath } from './locale'

test('all supported languages retain path, query and hash when switching', () => {
  for (const { code } of supportedLocales) {
    assert.equal(switchLocalePath('/en/image-tools/resize-image?mode=batch#settings', code), `/${code}/image-tools/resize-image?mode=batch#settings`)
    assert.equal(buildLocalePath(code, '/'), code === 'en' ? '/' : `/${code}/`)
    assert.equal(buildLocalePath(code, '/image-tools'), `/${code}/image-tools`)
  }
})

test('English home links and language switching use root while tool URLs keep en', () => {
  for (const path of ['/', '/en', '/en/', '/ja/']) {
    assert.equal(buildLocalePath('en', path), '/')
    assert.equal(switchLocalePath(`${path}?from=nav#tools`, 'en', knownPublicPaths), '/?from=nav#tools')
  }
  assert.equal(buildLocalePath('en', '/?from=nav#tools'), '/?from=nav#tools')
  assert.equal(switchLocalePath('/', 'zh-cn', knownPublicPaths), '/zh-cn/')
  assert.equal(buildLocalePath('en', '/image-tools/resize-image'), '/en/image-tools/resize-image')
  const links = localeAlternates('https://webify.tools', '/')
  assert.equal(links.find(link => link.hreflang === 'en')?.href, 'https://webify.tools/')
  assert.equal(links.find(link => link.hreflang === 'x-default')?.href, 'https://webify.tools/')
  assert.equal(links.find(link => link.hreflang === 'zh-CN')?.href, 'https://webify.tools/zh-cn/')
  assert.equal(pageCanonicalUrl('https://webify.tools', 'en', '/?utm_source=test', true), 'https://webify.tools/')
})

test('locale prefix normalization does not alter identities or external URLs', () => {
  assert.equal(stripLocalePath('/zh-tw/image-tools/resize-image'), '/image-tools/resize-image')
  assert.equal(stripLocalePath('/en'), '/')
  assert.equal(switchLocalePath('/en?foo=bar#section', 'ja'), '/ja/?foo=bar#section')
  assert.equal(buildLocalePath('ja', '/privacy'), '/ja/privacy')
  assert.equal(buildLocalePath('ja', 'https://example.com/'), 'https://example.com/')
  assert.equal(buildLocalePath('ja', '//example.com/'), '//example.com/')
  for (const code of ['fr', 'abc', 'test', undefined]) assert.equal(isSupportedLocale(code), false)
})

test('language switching keeps a known tool and falls back to its category', () => {
  assert.equal(
    switchLocalePath('/en/image-tools/compress-image', 'ja', knownPublicPaths),
    '/ja/image-tools/compress-image',
  )
  assert.equal(switchLocalePath('/ja/privacy', 'zh-cn', knownPublicPaths), '/zh-cn/privacy')
  assert.equal(switchLocalePath('/ja/about#suggest', 'es', knownPublicPaths), '/es/about#suggest')
  for (const { code } of supportedLocales) {
    assert.equal(switchLocalePath('/en/faq?from=nav#feedback', code, knownPublicPaths), `/${code}/faq?from=nav#feedback`)
  }
  assert.equal(switchLocalePath('/es/terms?from=footer#contact', 'en', knownPublicPaths), '/en/terms?from=footer#contact')
  assert.equal(
    switchLocalePath('/ja/privacy-tools/screenshot-redactor', 'es', knownPublicPaths),
    '/es/privacy-tools/screenshot-redactor',
  )
  assert.equal(
    switchLocalePath('/zh-cn/document-tools', 'en', knownPublicPaths),
    '/en/document-tools',
  )
  assert.equal(
    switchLocalePath('/en/image-tools/missing-tool?x=1#y', 'zh-tw', knownPublicPaths),
    '/zh-tw/image-tools?x=1#y',
  )
  assert.equal(switchLocalePath('/en/not-a-page', 'es', knownPublicPaths), '/es/')
})

test('hreflang alternates point at the same path in every locale', () => {
  const links = localeAlternates('https://webify.tools', '/image-tools/compress-image')
  assert.deepEqual(links.map(link => link.hreflang), ['en', 'zh-CN', 'zh-TW', 'ja', 'es', 'x-default'])
  assert.equal(links.find(link => link.hreflang === 'zh-CN')?.href, 'https://webify.tools/zh-cn/image-tools/compress-image')
  assert.equal(links.find(link => link.hreflang === 'x-default')?.href, 'https://webify.tools/en/image-tools/compress-image')
  assert.equal(links.find(link => link.hreflang === 'en')?.href, links.find(link => link.hreflang === 'x-default')?.href)
})

test('every registered tool has english display copy', () => {
  for (const tool of tools) {
    const copy = en.tools[tool.id]
    assert.equal(typeof copy.name, 'string')
    assert.match(copy.seoTitle, /\| Webify(?:\.tools)?$/)
    assert.equal(copy.seoDescription.length > 0, true)
  }
})

test('canonical and sharing URLs normalize locale paths and omit tracking or return parameters', () => {
  for (const { code, ogLocale } of supportedLocales) {
    assert.match(ogLocale, /^[a-z]{2}_[A-Z]{2}$/)
    assert.equal(
      pageCanonicalUrl('https://webify.tools', code, `/${code}/image-tools/resize-image/?utm_source=test#settings`, true),
      `https://webify.tools/${code}/image-tools/resize-image`,
    )
    assert.equal(pageCanonicalUrl('https://webify.tools', code, `/${code}?utm_source=test`, true), code === 'en' ? 'https://webify.tools/' : `https://webify.tools/${code}/`)
    assert.equal(pageCanonicalUrl('https://webify.tools', code, '/privacy?utm_source=test#section', false), 'https://webify.tools/privacy')
  }
})

test('public path redirects follow the canonical slash policy and retain query/hash', () => {
  for (const { code } of supportedLocales) {
    assert.equal(normalizePublicPath(`/${code}?utm_source=test#hero`), code === 'en' ? '/?utm_source=test#hero' : `/${code}/?utm_source=test#hero`)
    assert.equal(normalizePublicPath(`/${code}/`), code === 'en' ? '/' : `/${code}/`)
    assert.equal(normalizePublicPath(`/${code}/image-tools/compress-image/?mode=batch#settings`), `/${code}/image-tools/compress-image?mode=batch#settings`)
    assert.equal(normalizePublicPath(`/${code}/privacy/`), `/${code}/privacy`)
    assert.equal(normalizePublicPath(`/${code}/image-tools`), `/${code}/image-tools`)
  }
  assert.equal(normalizePublicPath('/?utm_source=test'), '/?utm_source=test')
  assert.equal(normalizePublicPath('/image-tools/'), '/image-tools')
})
