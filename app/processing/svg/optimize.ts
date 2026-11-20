import DOMPurify from 'dompurify'
import type { Config as PurifyConfig, UponSanitizeAttributeHookEvent, UponSanitizeElementHookEvent, WindowLike } from 'dompurify'
import { hasPotentialCssReference, sanitizeCss } from './css'
import {
  SvgOptimizeError,
  assertSupportedXml,
} from './measure'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml'
const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML'

/** DOMPurify's window plus the serializer used to return SVG text. */
export interface SvgWindow extends WindowLike {
  XMLSerializer: typeof XMLSerializer
}

/**
 * Elements that can execute, embed HTML, or load a subdocument.
 * `use` is not in this set: internal fragment references are restored by the URL policy.
 */
const FORBIDDEN_TAGS = new Set([
  'animate',
  'animatecolor',
  'animatemotion',
  'animatetransform',
  'applet',
  'audio',
  'canvas',
  'cursor',
  'discard',
  'embed',
  'foreignobject',
  'frame',
  'frameset',
  'handler',
  'iframe',
  'link',
  'meta',
  'object',
  'script',
  'set',
  'video',
])

/** Elements whose href/src load or clone external resources. Anchors are judged separately. */
const RESOURCE_TAGS = new Set([
  'altglyph',
  'cursor',
  'feimage',
  'filter',
  'font-face-uri',
  'glyphref',
  'image',
  'lineargradient',
  'mpath',
  'pattern',
  'radialgradient',
  'textpath',
  'use',
])

const REFERENCE_ATTRS = new Set(['href', 'xlink:href', 'src'])

const PURIFY_CONFIG: PurifyConfig = {
  USE_PROFILES: { svg: true, svgFilters: true },
  // `#comment` keeps ordinary comments. Markup-bearing comments are still removed.
  // `use` is off by default; only same-document fragments survive the URL policy.
  ADD_TAGS: ['#comment', 'use'],
  FORBID_TAGS: [
    'script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video',
    'canvas', 'link', 'meta', 'animate', 'set',
  ],
  ALLOW_DATA_ATTR: false,
  ALLOW_UNKNOWN_PROTOCOLS: false,
  SAFE_FOR_XML: true,
}

const SAFE_RASTER = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/]+={0,2}$/i
const FRAGMENT = /^#[^\s:<>"'\\]+$/

/** Strip characters that must not change how a URL scheme is read. */
function normalized(value: string): string {
  let result = ''
  for (const character of value) {
    const code = character.charCodeAt(0)
    if (code > 32 && code !== 127) result += character
  }
  return result
}

function isFragment(value: string): boolean {
  return FRAGMENT.test(normalized(value))
}

function isSafeRaster(value: string): boolean {
  return SAFE_RASTER.test(normalized(value))
}

function isSafeAnchor(value: string): boolean {
  if (isFragment(value)) return true
  try {
    const url = new URL(normalized(value))
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:'
  }
  catch {
    return false
  }
}

function allowedReference(tag: string, value: string): boolean {
  if (tag === 'a') return isSafeAnchor(value)
  if (tag === 'image' || tag === 'feimage') return isFragment(value) || isSafeRaster(value)
  if (RESOURCE_TAGS.has(tag)) return isFragment(value)
  return isFragment(value)
}

function hasReference(element: Element): boolean {
  return element.hasAttribute('href') || element.hasAttribute('xlink:href') || element.hasAttribute('src')
}

function isParseError(document: Document): boolean {
  const root = document.documentElement
  if (!root || root.localName === 'parsererror') return true
  for (const node of Array.from(document.getElementsByTagName('parsererror'))) {
    if (node.namespaceURI !== SVG_NAMESPACE) return true
  }
  return false
}

function parseSvg(source: string, root: SvgWindow): Document {
  const document = new root.DOMParser().parseFromString(source, 'image/svg+xml')
  if (isParseError(document)) throw new SvgOptimizeError('invalid')
  const element = document.documentElement
  if (element.localName !== 'svg' || element.namespaceURI !== SVG_NAMESPACE) {
    throw new SvgOptimizeError('invalid')
  }
  return document
}

function harden(document: Document): void {
  for (const node of Array.from(document.childNodes)) {
    if (node.nodeType === 7) node.parentNode?.removeChild(node)
  }

  for (const element of Array.from(document.getElementsByTagName('*'))) {
    if (!element.parentNode) continue
    const tag = element.localName.toLowerCase()
    if (FORBIDDEN_TAGS.has(tag)) {
      element.remove()
      continue
    }

    for (const name of [...element.getAttributeNames()]) {
      const lower = name.toLowerCase()
      const value = element.getAttribute(name) ?? ''
      if (lower.startsWith('on') || lower === 'xml:base') {
        element.removeAttribute(name)
        continue
      }
      if (REFERENCE_ATTRS.has(lower)) {
        if (!allowedReference(tag, value)) element.removeAttribute(name)
        continue
      }
      if (lower !== 'style' && !hasPotentialCssReference(value)) continue
      const next = sanitizeCss(value, lower === 'style' ? 'declarationList' : 'value')
      if (!next) element.removeAttribute(name)
      else if (next !== value) element.setAttribute(name, next)
    }

    if (tag === 'style') {
      // Sanitize the whole stylesheet so split text/CDATA nodes cannot hide a token.
      element.textContent = sanitizeCss(element.textContent ?? '', 'stylesheet')
    }

    if ((tag === 'image' || tag === 'use' || tag === 'feimage') && !hasReference(element)) {
      element.remove()
    }
  }

  const root = document.documentElement
  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NAMESPACE) {
    throw new SvgOptimizeError('unsafe')
  }
}

/** Editor namespaces are not active content. The metadata switch decides whether SVGO removes them. */
function keepEditorElement(node: Node, data: UponSanitizeElementHookEvent): void {
  if (node.nodeType !== 1) return
  const element = node as Element
  const tag = element.localName.toLowerCase()
  if (FORBIDDEN_TAGS.has(tag)) return
  const namespace = element.namespaceURI
  if (!namespace || namespace === SVG_NAMESPACE || namespace === HTML_NAMESPACE || namespace === MATHML_NAMESPACE) return
  data.allowedTags[data.tagName] = true
}

function keepEditorAttribute(_node: Node, data: UponSanitizeAttributeHookEvent): void {
  const name = data.attrName.toLowerCase()
  if (name.startsWith('on') || name === 'xml:base' || REFERENCE_ATTRS.has(name) || hasPotentialCssReference(data.attrValue)) return
  if (name.startsWith('xmlns:') || name.includes(':')) {
    data.keepAttr = true
    data.forceKeepAttr = true
  }
}

function purifyInPlace(document: Document, root: SvgWindow): void {
  const purifier = DOMPurify(root)
  purifier.addHook('uponSanitizeElement', keepEditorElement)
  purifier.addHook('uponSanitizeAttribute', keepEditorAttribute)
  try {
    purifier.sanitize(document.documentElement, { ...PURIFY_CONFIG, IN_PLACE: true })
  }
  finally {
    purifier.removeHook('uponSanitizeElement', keepEditorElement)
    purifier.removeHook('uponSanitizeAttribute', keepEditorAttribute)
  }
}

function serialize(document: Document, root: SvgWindow): string {
  return new root.XMLSerializer().serializeToString(document)
}

/**
 * Validate XML and require an SVG-namespace root before sanitizing the detached document.
 */
export function sanitizeSvgDocument(source: string, root: SvgWindow, prepare?: (document: Document) => void): Document {
  if (!source.trim()) throw new SvgOptimizeError('invalid')
  assertSupportedXml(source)
  const document = parseSvg(source, root)
  prepare?.(document)
  purifyInPlace(document, root)
  harden(document)
  const markup = serialize(document, root)
  // A second parse proves the serialized result is still an SVG document.
  const checked = parseSvg(markup, root)
  harden(checked)
  return checked
}

export function sanitizeSvg(source: string, root: SvgWindow): string {
  return serialize(sanitizeSvgDocument(source, root), root)
}

/**
 * Recheck Worker output before creating any preview or download URL.
 * Only inert, sanitized SVG is returned to the page.
 */
export function finalizeOptimizedSvg(optimized: string, root: SvgWindow): string {
  if (!optimized.trim()) throw new SvgOptimizeError('optimize-failed')

  try {
    assertSupportedXml(optimized)
    const document = parseSvg(optimized, root)
    const before = serialize(document, root)
    purifyInPlace(document, root)
    harden(document)
    const after = serialize(document, root)
    return before === after ? optimized : after
  }
  catch (cause) {
    if (cause instanceof SvgOptimizeError && cause.code === 'optimize-failed') throw cause
    throw new SvgOptimizeError('optimize-failed')
  }
}
