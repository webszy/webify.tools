import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { parseFragment, testWindow } from '../document-viewer/test-dom'
import { convertMarkdownToHtml } from './convert'
import { buildMarkdownDocument, buildMarkdownPreview } from './document'
import { MARKDOWN_MAX_BYTES, readMarkdownFile } from './input'

const browser = testWindow()
const options = { lang: 'zh-CN', title: 'Markdown & HTML <预览>' }
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKHsAAAAASUVORK5CYII='

const render = (source: string) => convertMarkdownToHtml(source, browser)
const documentOf = (source: string) => parseFragment(render(source))

test('converts six heading levels, paragraphs and emphasis in mixed-language text', () => {
  const headings = Array.from({ length: 6 }, (_, index) => `${'#'.repeat(index + 1)} Level ${index + 1}`)
  const document = documentOf(`${headings.join('\n\n')}\n\n你好 **bold** 和 *italic*，还有 ~~旧版~~。`)
  for (const [index, heading] of headings.entries()) {
    assert.equal(document.querySelector(`h${index + 1}`)?.textContent, heading.split(' ').slice(1).join(' '))
  }
  assert.equal(document.querySelector('p')?.textContent, '你好 bold 和 italic，还有 旧版。')
  assert.equal(document.querySelector('strong')?.textContent, 'bold')
  assert.equal(document.querySelector('em')?.textContent, 'italic')
  assert.equal(document.querySelector('s, del')?.textContent, '旧版')
})

test('preserves nested lists, ordered list starts, blockquotes and rules', () => {
  const document = documentOf('3. Parent\n   - Child\n\n> Quote\n\n---')
  assert.equal(document.querySelector('ol')?.getAttribute('start'), '3')
  assert.equal(document.querySelector('ol > li > ul > li')?.textContent, 'Child')
  assert.equal(document.querySelector('blockquote > p')?.textContent, 'Quote')
  assert.ok(document.querySelector('hr'))
})

test('supports GFM tables and disabled task checkboxes', () => {
  const document = documentOf('| Left | Right |\n| --- | ---: |\n| A | B |\n\n- [x] **Done**\n  - [ ] Pending\n- [X] Also done\n- \\[x] Literal\n- [x]No space')
  assert.equal(document.querySelectorAll('thead th').length, 2)
  assert.equal(document.querySelector('tbody td[align=right]')?.textContent, 'B')
  assert.equal(document.querySelector('[style]'), null)
  assert.equal(document.querySelectorAll('li input[type=checkbox][disabled]').length, 3)
  assert.equal(document.querySelectorAll('li input[checked]').length, 2)
  assert.equal(document.querySelector('ul ul input:not([checked])')?.parentElement?.textContent, ' Pending')
  assert.equal(document.querySelector('li strong')?.textContent, 'Done')
})

test('keeps safe link targets, image URLs and alternative text', () => {
  const source = `[Web](https://example.test/a?b=1&c=2) [Relative](../guide.html) [Email](mailto:hello@example.test)

![Remote](https://example.test/pixel.png) ![Local](./a.png) ![Embedded](${png})`
  const document = documentOf(source)
  assert.deepEqual([...document.querySelectorAll('a')].map(link => [link.getAttribute('href'), link.rel]), [
    ['https://example.test/a?b=1&c=2', 'noopener noreferrer'],
    ['../guide.html', 'noopener noreferrer'],
    ['mailto:hello@example.test', 'noopener noreferrer'],
  ])
  assert.deepEqual([...document.querySelectorAll('img')].map(image => [image.getAttribute('src'), image.alt]), [
    ['https://example.test/pixel.png', 'Remote'],
    ['./a.png', 'Local'],
    [png, 'Embedded'],
  ])
})

test('escapes HTML special characters in inline and fenced code', () => {
  const source = '`<a>&"\n`\n\n```html\n<script>one & two</script>\n```'
  const html = render(source)
  assert.match(html, /&lt;a&gt;&amp;/)
  assert.match(html, /&lt;script&gt;one &amp; two&lt;\/script&gt;/)
  const document = parseFragment(html)
  assert.equal(document.querySelector('pre > code')?.textContent, '<script>one & two</script>\n')
  assert.equal(document.querySelector('pre > code')?.className, 'language-html')
  assert.equal(document.querySelector('script'), null)
})

test('fails closed in SSR and treats whitespace as empty', () => {
  assert.equal(convertMarkdownToHtml(''), '')
  assert.equal(convertMarkdownToHtml(' \n\t '), '')
  assert.throws(() => convertMarkdownToHtml('# Browser only'), /browser DOM/)
})

test('converts a large document without truncating it and rejects oversize text', () => {
  const block = 'A paragraph with **formatting** and 中文 text.\n\n'
  const html = render(`${block.repeat(4000)}## Last heading`)
  assert.equal(html.match(/<strong>formatting<\/strong>/g)?.length, 4000)
  assert.ok(html.endsWith('<h2>Last heading</h2>\n'))
  assert.throws(() => render('a'.repeat(MARKDOWN_MAX_BYTES + 1)), /size limit/)
  assert.throws(() => render('字'.repeat(Math.floor(MARKDOWN_MAX_BYTES / 3) + 1)), /size limit/)
})

const activeMarkup = [
  '<script>example</script>',
  '<img src="https://example.test/pixel.png" onerror="0">',
  '<a href="https://example.test/" onclick="0">Link</a>',
  '<iframe src="https://example.test/"></iframe>',
  '<object data="https://example.test/"></object>',
  '<embed src="https://example.test/">',
  '<svg onload="0"><foreignObject>SVG</foreignObject></svg>',
  '<Widget value={code} />',
  '<form action="https://example.test/"><input name="example"></form>',
].join('\n\n')

test('renders raw HTML and MDX-like elements as text', () => {
  const document = documentOf(activeMarkup)
  assert.equal(document.querySelector('script,img,a,iframe,object,embed,svg,widget,form,input,[onclick],[onerror],[onload]'), null)
  for (const block of activeMarkup.split('\n\n')) assert.ok(document.body.textContent?.includes(block))
})

test('strips unsafe URL schemes and inline SVG from Markdown links and images', () => {
  const document = documentOf([
    '[bad](javascript:0)', '[mixed](JaVaScRiPt:0)', '[encoded](java&#115;cript:0)', '[local](file:///secret.txt)',
    '[custom](tel:123)', '[ftp](ftp://example.test)', '[network](//example.test/path)',
    '[data](data:image/png;base64,AA==)', '![svg](data:image/svg+xml;base64,PHN2Zy8+)',
    '![ftp](ftp://example.test/pixel.png)', '![email](mailto:a@example.test)',
  ].join('\n\n'))
  assert.equal(document.querySelector('a[href], img[src], svg'), null)
})

test('exports a complete HTML5 document and makes preview navigation and remote images inert', () => {
  const html = render(`[Link](https://example.test/) ![Remote](https://example.test/pixel.png) ![Local](image.png) ![Inline](${png})\n\n${activeMarkup}`)
  const exported = buildMarkdownDocument(html, options)
  assert.match(exported, /^<!DOCTYPE html>\n<html lang="zh-CN">/)
  assert.match(exported, /<meta charset="utf-8">/)
  assert.match(exported, /<meta name="viewport"/)
  assert.match(exported, /<title>Markdown &amp; HTML &lt;预览&gt;<\/title>/)
  assert.ok(exported.includes(`\n<body>\n${html}\n</body>`))
  assert.ok(exported.includes('<style>'))
  assert.match(exported, /img-src data: http: https:/)

  const preview = buildMarkdownPreview(html, { ...options, blockedImage: 'Blocked' }, parseFragment(''))
  assert.match(preview, /default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'/)
  const rendered = new JSDOM(preview).window.document
  assert.equal(rendered.querySelector('a')?.textContent, 'Link')
  assert.equal(rendered.querySelector('a[href], script, iframe, svg, [onerror], [onclick]'), null)
  assert.deepEqual([...rendered.querySelectorAll('img')].map(image => image.getAttribute('src')), [png])
  assert.deepEqual([...rendered.querySelectorAll('.markdown-blocked-image')].map(image => image.textContent), ['Remote', 'Local'])
})

test('reads UTF-8 Markdown and plain text with BOM and Windows line endings', async () => {
  for (const name of ['example.MD', 'example.markdown', 'example.txt']) {
    const file = new File(['\uFEFF# 你好\r\n\r\nMarkdown'], name, { type: 'application/octet-stream' })
    assert.equal(await readMarkdownFile(file), '# 你好\n\nMarkdown')
  }
  assert.equal((await readMarkdownFile(new File([' '.repeat(MARKDOWN_MAX_BYTES)], 'limit.md'))).length, MARKDOWN_MAX_BYTES)
})

test('rejects unsupported and corrupt files and recovers on the next read', async () => {
  for (const file of [
    new File(['# Text'], 'example.pdf'),
    new File([new Uint8Array([0xff, 0xff, 0xff])], 'bad.md'),
    new File(['GIF89a\u0000'], 'renamed.txt'),
    new File(['a'.repeat(MARKDOWN_MAX_BYTES + 1)], 'oversize.markdown'),
  ]) await assert.rejects(readMarkdownFile(file))
  assert.equal(await readMarkdownFile(new File(['# Recovery'], 'valid.md')), '# Recovery')
})
