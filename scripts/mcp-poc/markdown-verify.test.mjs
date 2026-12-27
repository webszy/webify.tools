import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { convertMarkdownToHtml } from '../../app/processing/markdown-to-html/convert.ts'
import { buildMarkdownDocument, buildMarkdownPreview } from '../../app/processing/markdown-to-html/document.ts'
import { markdownSample, verifyMarkdownHtml } from './markdown-verify.mjs'

const options = { lang: 'zh-CN', title: 'Markdown & HTML <预览>', blockedImage: 'Blocked' }
const fragment = html => verifyMarkdownHtml(html, { kind: 'fragment' })
const exported = html => verifyMarkdownHtml(Buffer.from(html), { ...options, kind: 'document' })

test('inert Markdown checks distinguish current escaped content, preview placeholders and export references', () => {
  const dom = new JSDOM('')
  try {
    const { text, expected } = markdownSample('MCP_SYNTH_File')
    const html = convertMarkdownToHtml(text, dom.window)
    const document = buildMarkdownDocument(html, options)
    const preview = buildMarkdownPreview(html, options, dom.window.document)
    const inspect = (value, kind) => verifyMarkdownHtml(value, { ...options, expected, kind })
    const checked = inspect(html, 'fragment')
    assert.deepEqual(checked, {
      kind: 'fragment', bytes: Buffer.byteLength(html), headings: 1, paragraphs: 4, listItems: 2,
      codeBlocks: 1, links: 1, images: 1, blockedImages: 0,
    })
    assert.equal(inspect(Buffer.from(document), 'document').images, 1)
    const blocked = inspect(preview, 'preview')
    assert.deepEqual([blocked.images, blocked.links, blocked.blockedImages], [0, 0, 1])
    assert.throws(() => inspect(html.replace('MCP_SYNTH_File', 'MCP_SYNTH_Old'), 'fragment'))
    assert.throws(() => inspect(html.replace('Alpha', 'Beta'), 'fragment'))
    assert.throws(() => inspect(html.replace('Alpha', 'Alpha<img src="extra.png">'), 'fragment'))
    assert.throws(() => inspect(preview.replace('<a>', '<a href="/guide" rel="noopener noreferrer">'), 'preview'))
    assert.throws(() => inspect(preview.replace('<span class="markdown-blocked-image">Chart</span>', '<img src="logo.png">'), 'preview'))
    assert.throws(() => inspect(document, 'preview'))
  }
  finally { dom.window.close() }
})

test('only a bounded canonical fragment with safe references and inert controls is accepted', () => {
  const link = url => '<a href="' + url + '" rel="noopener noreferrer">Read</a>'
  for (const url of ['../read', '#section', 'https://example.invalid/', 'mailto:info@example.invalid']) {
    assert.equal(fragment(link(url)).links, 1)
  }
  for (const url of ['javascript:0', 'java\tscript:0', 'file:///note.md', '//example.invalid', 'data:text/html,0', 'https:\\example.invalid']) {
    assert.throws(() => fragment(link(url)))
  }
  assert.equal(fragment('<input type="checkbox" disabled="" checked="">').links, 0)
  assert.equal(fragment('<img src="data:image/png;base64,AA==">').images, 1)
  for (const html of [
    '<script>0</script>', '<svg onload="0"></svg>', '<a href="/a">A</a>', '<p onclick="0">A</p>',
    '<img src="ok" src="bad">', '<img src="data:image/svg+xml;base64,AA==">', '<img src="mailto:a@example.invalid">',
    '<img src="ok" onerror="0">', '<input type="checkbox">', '<p>incomplete', '<style>p{color:red}</style>',
  ]) assert.throws(() => fragment(html))
  assert.throws(() => verifyMarkdownHtml('<p>中</p>', { kind: 'fragment', maxBytes: 8 }), /resource_limit/)
})

test('full document requires exact wrapper, CSP and reading stylesheet before any resource-capable context', () => {
  const source = buildMarkdownDocument('<p>Hello</p>', options)
  assert.equal(exported(source).paragraphs, 1)
  assert.throws(() => fragment(source))
  for (const changed of [
    source.replace('zh-CN', 'en'), source.replace('no-referrer', 'origin'),
    source.replace("script-src 'none'", "script-src 'unsafe-inline'"),
    source.replace('<head>', '<head><base href="https://example.invalid/">'),
    source.replace('--paper: #fff', '--paper: #f00'),
    source.replace('<style>', '<style>@import "https://example.invalid/a.css";'),
    source.replace('<p>', '<p onmouseover="0">'), source + '<script>0</script>',
  ]) assert.throws(() => exported(changed))
  assert.throws(() => exported(Buffer.from([0xff, 0xfe])))
})
