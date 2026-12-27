import assert from 'node:assert/strict'
import { parse, walk } from 'css-tree'
import { JSDOM } from 'jsdom'
import { assertSupportedXml } from '../../app/processing/svg/measure.ts'

const namespace = 'http://www.w3.org/2000/svg'
const common = new Set([
  'svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'title', 'desc', 'style', 'symbol', 'use',
])
const optimizerOnly = new Set([
  'a', 'image', 'metadata', 'mask', 'pattern', 'marker', 'textPath', 'switch', 'view',
  'filter', 'feColorMatrix', 'feGaussianBlur', 'feBlend', 'feFlood', 'feMerge', 'feMergeNode', 'feOffset',
])
const localRef = /^#[a-zA-Z0-9_.-]+$/
const useTargets = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'g', 'symbol', 'use'])
const gradientTargets = new Set(['linearGradient', 'radialGradient'])
const functions = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'var', 'calc',
  'matrix', 'translate', 'scale', 'rotate', 'skewx', 'skewy',
])

// Validate the final bytes, never rewrite them. The lab rejects unreviewed CSS
// (including at-rules, escapes and embedded resources), even if the site can
// represent it. Only same-document URLs are accepted.
function checkCss(source, context) {
  assert.ok(!source.includes('\\'))
  const ast = parse(source, {
    context, parseCustomProperty: true,
    onParseError() { throw new Error('Unsupported CSS') },
  })
  walk(ast, (part) => {
    assert.ok(part.type !== 'Raw' && part.type !== 'Atrule')
    if (part.type === 'Declaration') assert.ok(!/^(behavior|-moz-binding)$/i.test(part.property))
    if (part.type === 'Url') assert.ok(localRef.test(part.value))
    if (part.type === 'Function') assert.ok(functions.has(part.name.toLowerCase()))
  })
}

function checkReference(tag, value, favicon, anchors) {
  if (localRef.test(value)) {
    if (favicon) assert.ok(value.length <= 129 && (tag === 'use' || gradientTargets.has(tag)))
    return
  }
  // Even permitted links are data. Check exact authorization, never dereference.
  assert.ok(!favicon && tag === 'a' && anchors.includes(value))
  assert.ok(['http:', 'https:', 'mailto:'].includes(new URL(value).protocol))
}

// The favicon generator canonicalizes use and gradient links to plain href.
// Check the complete exported tree, including its wrappers. Follow only local
// element identities in memory and charge repeated references on every visit.
function checkFaviconReferences(root) {
  const ids = new Map()
  for (const node of [root, ...root.querySelectorAll('[id]')]) {
    if (!node.id) continue
    assert.ok(!ids.has(node.id), 'Duplicate SVG id')
    ids.set(node.id, node)
  }
  let remaining = 10_000
  const active = new Set()
  function visit(node, depth) {
    remaining -= 1 + Math.ceil((node.getAttribute('d')?.length ?? node.getAttribute('points')?.length ?? 0) / 256)
    assert.ok(depth <= 48 && remaining >= 0, 'SVG reference budget exceeded')
    assert.ok(!active.has(node), 'Cyclic SVG reference')
    active.add(node)
    const href = node.getAttribute('href')
    if (href) {
      const target = ids.get(href.slice(1))
      const allowed = node.localName === 'use' ? useTargets : gradientTargets
      assert.ok(target && allowed.has(target.localName), 'Invalid SVG reference target')
      visit(target, depth + 1)
    }
    for (const child of node.children) visit(child, depth + 1)
    active.delete(node)
  }
  visit(root, 0)
}

// DOMParser parses into a detached XML document. JSDOM runs neither scripts
// nor subresource loads by default. No exported markup enters a browser tab.
export function inspectSvg(bytes, { favicon = false, anchors = [] } = {}) {
  assert.ok(bytes instanceof Uint8Array && bytes.byteLength > 0 && bytes.byteLength <= 2 * 1024 * 1024)
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  assertSupportedXml(source)
  assert.ok(!source.includes('<?') && (source.match(/</g)?.length ?? 0) <= 8192)
  const { window } = new JSDOM('')
  try {
    const doc = new window.DOMParser().parseFromString(source, 'image/svg+xml')
    const root = doc.documentElement
    assert.ok(root.localName === 'svg' && root.namespaceURI === namespace && !doc.doctype)
    let nodes = 0
    let cssBytes = 0
    function css(value, context) {
      cssBytes += Buffer.byteLength(value)
      assert.ok(cssBytes <= 65536)
      checkCss(value, context)
    }
    function inspect(element, depth) {
      assert.ok(depth <= 64 && ++nodes <= 4096 && element.attributes.length <= 128)
      const tag = element.localName
      assert.ok(element.namespaceURI === namespace && (common.has(tag) || (!favicon && optimizerOnly.has(tag))))
      if (tag === 'style') {
        assert.equal(element.childElementCount, 0)
        css(element.textContent, 'stylesheet')
      }
      for (const attr of element.attributes) {
        const name = attr.localName.toLowerCase()
        const value = attr.value
        if (attr.namespaceURI === 'http://www.w3.org/2000/xmlns/') continue
        if (attr.namespaceURI === 'http://www.w3.org/XML/1998/namespace') {
          assert.ok(name === 'lang' || name === 'space')
          continue
        }
        assert.ok(!attr.namespaceURI || (attr.namespaceURI === 'http://www.w3.org/1999/xlink' && name === 'href'))
        assert.ok(!/^(on|src|ping$|download$|action$|formaction$|base$|background$)/i.test(name))
        if (name === 'href') {
          if (favicon) assert.equal(attr.name, 'href', 'Non-canonical SVG reference')
          checkReference(tag, value, favicon, anchors)
        } else if (name === 'style') css(value, 'declarationList')
        else if (/[\\(@]/.test(value)) css(value, 'value')
      }
      for (const child of element.children) inspect(child, depth + 1)
    }
    inspect(root, 1)
    if (favicon) checkFaviconReferences(root)
    return root
  }
  finally { window.close() }
}
