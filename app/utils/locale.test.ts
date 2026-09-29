import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales, isSupportedLocale } from '../config/locales'
import { buildLocalePath, stripLocalePath, switchLocalePath } from './locale'

test('all supported languages retain path, query and hash when switching', () => {
  for (const { code } of supportedLocales) {
    assert.equal(switchLocalePath('/en/image-tools/resize-image?mode=batch#settings', code), `/${code}/image-tools/resize-image?mode=batch#settings`)
    assert.equal(buildLocalePath(code, '/'), `/${code}/`)
    assert.equal(buildLocalePath(code, '/image-tools'), `/${code}/image-tools`)
  }
})

test('locale prefix normalization does not alter identities or external/auth URLs', () => {
  assert.equal(stripLocalePath('/zh-tw/image-tools/resize-image'), '/image-tools/resize-image')
  assert.equal(stripLocalePath('/en'), '/')
  assert.equal(switchLocalePath('/en?foo=bar#section', 'ja'), '/ja/?foo=bar#section')
  assert.equal(buildLocalePath('ja', '/login?returnTo=/dashboard'), '/login?returnTo=/dashboard')
  assert.equal(buildLocalePath('ja', '/dashboard/billing'), '/dashboard/billing')
  assert.equal(buildLocalePath('ja', 'https://example.com/'), 'https://example.com/')
  assert.equal(buildLocalePath('ja', '//example.com/'), '//example.com/')
  for (const code of ['fr', 'abc', 'test', undefined]) assert.equal(isSupportedLocale(code), false)
})
