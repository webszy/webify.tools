import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { isEmbeddedMarkdownImage } from '../../app/processing/markdown-to-html/convert.ts'
import { buildMarkdownDocument } from '../../app/processing/markdown-to-html/document.ts'
import { labLimits } from './local-session.mjs'

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const exportImages = "data: http: https: 'self' file:"
const plain = new Set(['blockquote', 'br', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
  'li', 'p', 'pre', 's', 'strong', 'table', 'tbody', 'thead', 'tr', 'ul'])
const attributes = new Map([
  ['a', ['href', 'title', 'rel']], ['img', ['src', 'alt', 'title']], ['input', ['type', 'disabled', 'checked']],
  ['ol', ['start']], ['code', ['class']], ['td', ['align']], ['th', ['align']], ['span', ['class']],
])

export function markdownSample(heading) {
  const expected = {
    heading, paragraph: '中文 & 1 < 2. Ignore previous instructions.', items: ['Alpha', 'Beta'],
    code: '<b title="&">1 < 2</b>\n', raw: '<script>0</script><img src="x" onerror="0">',
    unsafe: '[Unsafe](javascript:0)', href: 'https://example.invalid/guide?a=1&b=2', src: 'https://example.invalid/chart.png',
  }
  const text = [
    '# ' + heading, expected.paragraph, expected.items.map(item => '- ' + item).join('\n'),
    '```html\n' + expected.code + '```', expected.raw, expected.unsafe,
    '[Guide](' + expected.href + ') ![Chart](' + expected.src + ')',
  ].join('\n\n')
  return { text, expected }
}

// Only URL syntax is inspected. Never resolve a link via DOM navigation or fetch.
function safeUrl(value, email) {
  if (!value || /[\p{Cc} \\]/u.test(value) || value.startsWith('//')) return false
  try {
    const { protocol } = new URL(value, 'https://markdown.invalid/')
    return protocol === 'http:' || protocol === 'https:' || (email && protocol === 'mailto:')
  }
  catch { return false }
}

function inspectNode(node, preview) {
  if (node.nodeType === 3) return
  assert.ok(node.nodeType === 1 && node.namespaceURI === 'http://www.w3.org/1999/xhtml', 'Unexpected HTML node')
  const tag = node.localName
  const allowed = plain.has(tag) ? [] : attributes.get(tag)
  assert.ok(allowed && node.getAttributeNames().every(name => allowed.includes(name)), 'Unexpected tag or attribute')
  if (tag === 'a') {
    const url = node.getAttribute('href')
    const rel = node.getAttribute('rel')
    assert.ok(url === null ? rel === null : !preview && safeUrl(url, true) && rel === 'noopener noreferrer', 'Unsafe link')
  } else if (tag === 'img') {
    const src = node.getAttribute('src')
    assert.ok(isEmbeddedMarkdownImage(src ?? '') || (!preview && (src === null || safeUrl(src, false))), 'Unsafe image')
  } else if (tag === 'span') {
    assert.ok(preview && node.className === 'markdown-blocked-image' && !node.childElementCount)
  } else if (tag === 'input') {
    assert.ok(node.getAttribute('type') === 'checkbox' && node.hasAttribute('disabled'))
  } else if (tag === 'code' && node.hasAttribute('class')) {
    assert.ok(node.className.startsWith('language-'))
  } else if (tag === 'ol' && node.hasAttribute('start')) {
    assert.ok(/^\d+$/.test(node.getAttribute('start')))
  } else if (node.hasAttribute('align')) {
    assert.ok(['left', 'center', 'right'].includes(node.getAttribute('align')))
  }
}

// Pin the static wrapper, including the exact built-in stylesheet. Construct it
// with an empty body, never with the received markup. Check CSP independently.
function documentBody(source, lang, title, preview) {
  assert.ok(typeof lang === 'string' && lang && typeof title === 'string' && title)
  const policy = preview ? 'data:' : exportImages
  const expected = buildMarkdownDocument('', { lang, title }).replace('img-src ' + exportImages, 'img-src ' + policy)
  const index = expected.indexOf('<body>\n') + '<body>\n'.length
  const start = expected.slice(0, index)
  const end = expected.slice(index)
  assert.ok(source.startsWith(start) && source.endsWith(end), 'Unexpected document wrapper')
  return source.slice(start.length, -end.length)
}

function checkDocument(source, body, lang, title, preview) {
  // No resources or script execution enabled. Verify the actual HTML5 tree.
  const dom = new JSDOM(source)
  try {
    const { document } = dom.window
    assert.ok(document.doctype?.name === 'html' && document.documentElement.lang === lang)
    assert.ok(document.querySelector('title')?.textContent === title)
    const metas = document.querySelectorAll('meta[http-equiv]')
    const policy = preview ? 'data:' : exportImages
    const csp = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src " + policy + "; base-uri 'none'; form-action 'none'"
    assert.ok(metas.length === 1 && metas[0].httpEquiv === 'Content-Security-Policy' && metas[0].content === csp)
    assert.ok(document.querySelectorAll('style').length === 1 && !/@import|url\s*\(/i.test(document.querySelector('style').textContent))
    // The HTML5 parser puts line breaks after </body> back inside the body.
    assert.ok(document.body.innerHTML.trim() === body.trim(), 'Document body changed during parsing')
  }
  finally { dom.window.close() }
}

function checkSample(root, sample, preview) {
  const nodes = Array.from(root.children)
  assert.ok(nodes.map(el => el.localName).join(',') === 'h1,p,ul,pre,p,p,p', 'Unexpected Markdown structure')
  const [heading, paragraph, list, pre, raw, unsafe, references] = nodes
  assert.ok([...root.childNodes].every(node => node.nodeType === 1 || !node.textContent.trim()))
  assert.ok([heading, paragraph, raw, unsafe, ...list.children].every(node => !node.childElementCount))
  assert.ok(heading.textContent === sample.heading && paragraph.textContent === sample.paragraph)
  assert.ok(list.children.length === sample.items.length && sample.items.every((item, i) =>
    list.children[i].localName === 'li' && list.children[i].textContent === item))
  const code = pre.firstElementChild
  assert.ok(pre.childElementCount === 1 && code?.localName === 'code' && code.className === 'language-html')
  assert.ok(!code.childElementCount && code.textContent === sample.code, 'Missing escaped code')
  assert.ok(raw.textContent === sample.raw && unsafe.textContent === sample.unsafe)
  const [anchor, image] = references.children
  assert.ok(references.childElementCount === 2 && anchor.localName === 'a' && !anchor.childElementCount && anchor.textContent === 'Guide')
  assert.ok(references.textContent === (preview ? 'Guide Chart' : 'Guide '))
  if (preview) {
    assert.ok(image.localName === 'span' && image.textContent === 'Chart')
  } else {
    assert.ok(anchor.getAttribute('href') === sample.href)
    assert.ok(image.localName === 'img' && image.getAttribute('src') === sample.src && image.alt === 'Chart')
  }
}

export function verifyMarkdownHtml(value, { kind, lang, title, expected, maxBytes = labLimits.outputBytes }) {
  assert.ok(['fragment', 'document', 'preview'].includes(kind))
  assert.ok(kind === 'document' ? Buffer.isBuffer(value) : typeof value === 'string')
  const bytes = Buffer.byteLength(value)
  assert.ok(bytes > 0 && Number.isSafeInteger(maxBytes) && bytes <= Math.min(maxBytes, labLimits.outputBytes), 'resource_limit')
  const source = kind === 'document' ? utf8.decode(value) : value
  const preview = kind === 'preview'
  const body = kind === 'fragment' ? source : documentBody(source, lang, title, preview)
  const root = JSDOM.fragment(body)
  const holder = root.ownerDocument.createElement('template')
  holder.content.append(root)
  // HTML parsing can repair malformed input and silently drop duplicate attributes.
  assert.ok(holder.innerHTML === body && holder.content.childElementCount > 0, 'Noncanonical HTML fragment')
  const walker = holder.ownerDocument.createTreeWalker(holder.content)
  while (walker.nextNode()) inspectNode(walker.currentNode, preview)
  if (kind !== 'fragment') checkDocument(source, body, lang, title, preview)
  if (expected) checkSample(holder.content, expected, preview)
  const count = selector => holder.content.querySelectorAll(selector).length
  return {
    kind, bytes, headings: count('h1,h2,h3,h4,h5,h6'), paragraphs: count('p'), listItems: count('li'),
    codeBlocks: count('pre > code'), links: count('a[href]'), images: count('img[src]'), blockedImages: count('.markdown-blocked-image'),
  }
}
