import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getSitemapPaths, renderSitemapXml } from './sitemap.ts'

test('sitemap includes categories and only completed tool pages', () => {
  const paths = getSitemapPaths(
    [{ slug: 'image-tools' }, { slug: 'popular-tools' }],
    [
      { url: '/image-tools/compress-image' },
      { url: '/image-tools/resize-image', indexable: true },
      { url: '/image-tools/resize-image', indexable: true },
    ],
  )

  assert.deepEqual(paths, ['/', '/image-tools', '/popular-tools', '/image-tools/resize-image'])
})

test('sitemap emits absolute escaped URLs using the configured origin', () => {
  const xml = renderSitemapXml('https://webify.tools', ['/', '/image-tools', '/search?a=1&b=2'])

  assert.match(xml, /<loc>https:\/\/webify\.tools\/image-tools<\/loc>/)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/search\?a=1&amp;b=2<\/loc>/)
  assert.equal((xml.match(/<url>/g) ?? []).length, 3)
  assert.throws(() => renderSitemapXml('https://webify.tools', ['//other.example/path']))
})
