import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toolCategories } from '../../app/data/tool-categories.ts'
import { tools } from '../../app/data/tools.ts'
import { supportedLocales } from '../../app/config/locales.ts'
import { getSitemapPaths, renderLocalizedSitemapXml, renderSitemapXml } from './sitemap.ts'

test('sitemap includes categories and only completed tool pages', () => {
  const paths = getSitemapPaths(
    [{ slug: 'image-tools' }, { slug: 'popular-tools' }],
    [
      { url: '/image-tools/compress-image' },
      { url: '/image-tools/resize-image', indexable: true },
      { url: '/image-tools/resize-image', indexable: true },
    ],
    ['en'],
  )

  assert.deepEqual(paths, ['/en/', '/en/image-tools', '/en/popular-tools', '/en/image-tools/resize-image'])
})

test('sitemap lists Document Tools and does not keep PDF Tools as canonical', () => {
  const locales = ['en', 'zh-cn', 'zh-tw', 'ja', 'es']
  const paths = getSitemapPaths(toolCategories, tools, locales)
  for (const locale of locales) {
    for (const path of [
      `/${locale}/`,
      `/${locale}/document-tools`,
      `/${locale}/document-tools/merge-pdf`,
      `/${locale}/document-tools/split-pdf`,
      `/${locale}/document-tools/document-viewer`,
      `/${locale}/image-tools/compress-image`,
    ]) {
      assert.ok(paths.includes(path), path)
    }
    assert.equal(paths.includes(`/${locale}/image-tools/resize-image`), false)
  }
  assert.equal(paths.includes('/'), false)
  assert.equal(paths.includes('/document-tools'), false)
  assert.equal(paths.some(path => path.includes('pdf-tools')), false)
  const slugs = toolCategories.map(category => category.slug)
  assert.equal(slugs.includes('document-tools'), true)
  assert.equal((slugs as string[]).includes('pdf-tools'), false)
  assert.deepEqual(
    tools.filter(tool => tool.category === 'document-tools').map(tool => tool.id),
    ['merge-pdf', 'split-pdf', 'document-viewer'],
  )
})

test('localized sitemap agrees with self canonicals and hreflang', () => {
  const paths = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code))
  const xml = renderLocalizedSitemapXml('https://webify.tools', paths, supportedLocales)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/ja\/document-tools\/merge-pdf<\/loc>/)
  assert.match(xml, /hreflang="ja" href="https:\/\/webify\.tools\/ja\/document-tools\/merge-pdf"/)
  assert.match(xml, /hreflang="zh-CN" href="https:\/\/webify\.tools\/zh-cn\/document-tools\/merge-pdf"/)
  assert.match(xml, /hreflang="x-default" href="https:\/\/webify\.tools\/en\/document-tools\/merge-pdf"/)
  assert.equal(xml.includes('/pdf-tools'), false)
  assert.equal(xml.includes('https://webify.tools/document-tools<'), false)
  assert.equal((xml.match(/<loc>https:\/\/webify\.tools\/<\/loc>/g) ?? []).length, 0)
})

test('sitemap emits absolute escaped URLs using the configured origin', () => {
  const xml = renderSitemapXml('https://webify.tools', ['/', '/image-tools', '/search?a=1&b=2'])

  assert.match(xml, /<loc>https:\/\/webify\.tools\/image-tools<\/loc>/)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/search\?a=1&amp;b=2<\/loc>/)
  assert.equal((xml.match(/<url>/g) ?? []).length, 3)
  assert.throws(() => renderSitemapXml('https://webify.tools', ['//other.example/path']))
})
