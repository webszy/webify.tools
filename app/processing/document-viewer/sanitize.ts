import DOMPurify from 'dompurify'
import type { Config, WindowLike } from 'dompurify'
import { ProcessingError } from '../errors'
import { VIEWER_UNSAFE_MESSAGE } from './messages'

/**
 * Sanitization for document markup, and the URL policy that goes with it.
 *
 * This is the only place in the Document Viewer that turns file-derived markup
 * into something the browser will parse. Four independent guarantees stack here,
 * and any one of them failing is a bug, not a design choice:
 *
 *   1. an allowlist of elements and attributes — not a blocklist of bad ones;
 *   2. a namespace allowlist that excludes SVG and MathML entirely, because both
 *      are active content rather than images;
 *   3. a per-element URL policy that runs after DOMPurify's own URI check;
 *   4. a structural assertion over the finished fragment, so a future change in
 *      DOMPurify's behaviour fails closed instead of shipping a hole.
 *
 * DOMPurify is deliberately *not* trusted to solve CSS: `<style>` is forbidden,
 * the `style` attribute is forbidden, and the document surface ships its own
 * fixed stylesheet. A sanitizer is not a CSS sanitizer.
 */

/** Elements a document may use. Everything else is dropped. */
const ALLOWED_TAGS = [
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup',
  'dd', 'del', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's',
  'samp', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot',
  'th', 'thead', 'tr', 'u', 'ul', 'var',
]

/**
 * Attributes a document may set.
 *
 * `style` and `srcset` are absent on purpose: the first is a CSS injection point
 * and the second can smuggle a remote URL past a `src`-only check. `on*` handlers
 * are absent because the allowlist is exhaustive — nothing outside this list
 * survives, so there is no handler name to enumerate.
 */
const ALLOWED_ATTR = [
  'align', 'alt', 'class', 'colspan', 'height', 'href', 'rowspan', 'span', 'src',
  'start', 'title', 'type', 'valign', 'width',
]

/**
 * Named explicitly as well, so the guarantee survives an upstream default change.
 * `svg` and `math` matter most: both can carry script and event handlers, and
 * neither is needed to preview a document.
 */
const FORBIDDEN_TAGS = new Set([
  'applet', 'audio', 'base', 'button', 'canvas', 'embed', 'form', 'frame', 'frameset',
  'iframe', 'input', 'link', 'marquee', 'math', 'meta', 'noscript', 'object', 'portal',
  'script', 'select', 'source', 'style', 'svg', 'template', 'textarea', 'track', 'video',
])

const FORBIDDEN_ATTRS = new Set([
  'action', 'background', 'contenteditable', 'draggable', 'formaction', 'ping', 'poster',
  'srcdoc', 'srcset', 'style', 'xlink:href',
])

/** Only the HTML namespace is reachable; SVG and MathML are not. */
const ALLOWED_NAMESPACES = ['http://www.w3.org/1999/xhtml']

/** Absolute link protocols a document may reference. Everything else is dropped. */
const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/**
 * Raster images only. `image/svg+xml` is absent deliberately: an SVG is a document
 * that can execute, not a picture, and the viewer has no way to prove one is inert.
 */
const SAFE_IMAGE_DATA_URI = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/]+={0,2}$/i

/** A blob URL is same-origin by construction and cannot address a third party. */
const SAFE_BLOB_URI = /^blob:/i

/** Tab, newline and other C0 controls are stripped before a URL is judged. */
// eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
const URL_NOISE = /[\u0000-\u0020\u007f]+/g

/** Result of sanitizing document markup. */
export interface SanitizedDocumentHtml {
  /** Markup for the opaque-origin document surface. */
  html: string
  /**
   * External links found in the document, deduplicated and in document order.
   *
   * They are surfaced to the *parent* page rather than kept clickable inside the
   * surface, so the sandbox never needs navigation or popup permission.
   */
  links: string[]
}

const PURIFY_CONFIG: Config = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  FORBID_TAGS: [...FORBIDDEN_TAGS],
  FORBID_ATTR: [...FORBIDDEN_ATTRS],
  ALLOWED_NAMESPACES,
  // Data attributes and ARIA are not part of a document's content.
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  // Unknown schemes (`tel:`, `ftp:`, custom handlers) are never useful here.
  ALLOW_UNKNOWN_PROTOCOLS: false,
  // The coarse first pass. `hardenAttributes` applies the precise per-element rule.
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|blob:|data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,)/i,
  KEEP_CONTENT: true,
  // Template delimiters are not a thing in this pipeline; leave them as text.
  SAFE_FOR_TEMPLATES: false,
}

/**
 * Parse an absolute URL, or `null`.
 *
 * The WHATWG parser is what the browser itself will use, so judging the URL with
 * it removes any gap between "what the check saw" and "what navigation would do".
 * Relative URLs are rejected rather than resolved: a document has no business
 * addressing anything in this origin.
 */
function parseAbsoluteUrl(value: string): URL | null {
  try {
    return new URL(value.replace(URL_NOISE, ''))
  }
  catch {
    return null
  }
}

/** May this string be used as a link target? */
export function isSafeLinkUrl(value: string): boolean {
  const url = parseAbsoluteUrl(value)
  return url !== null && SAFE_LINK_PROTOCOLS.has(url.protocol)
}

/**
 * May this string be used as an image source?
 *
 * Remote `http:`/`https:` images are refused. The viewer is local-first, so a
 * document must not be able to announce that it was opened to a third party by
 * fetching a tracking pixel.
 */
export function isSafeImageUrl(value: string): boolean {
  const url = value.replace(URL_NOISE, '')
  return SAFE_BLOB_URI.test(url) || SAFE_IMAGE_DATA_URI.test(url)
}

/**
 * Per-element URL policy, applied after DOMPurify's own attribute filtering.
 *
 * DOMPurify's URI regexp cannot know that an image has a stricter policy than a
 * link, so the two are separated here. Anything that fails loses the attribute
 * rather than the element, and a later pass turns the now-inert element into an
 * honest placeholder.
 */
function hardenAttributes(node: Node): void {
  const element = node as Element
  if (typeof element.getAttribute !== 'function') return

  const href = element.getAttribute('href')
  if (href !== null && !isSafeLinkUrl(href)) element.removeAttribute('href')

  const src = element.getAttribute('src')
  if (src !== null && !isSafeImageUrl(src)) element.removeAttribute('src')

  // Redundant with the allowlists above, and kept anyway: these are the two
  // attribute classes whose failure mode is script execution, so they are checked
  // by name as well as by omission.
  for (const name of element.getAttributeNames()) {
    const lower = name.toLowerCase()
    if (lower.startsWith('on') || FORBIDDEN_ATTRS.has(lower)) element.removeAttribute(name)
  }
}

type Purifier = typeof DOMPurify

const purifiers = new WeakMap<object, Purifier>()

/** One configured purifier per window, so hooks are registered exactly once. */
function purifierFor(root: WindowLike): Purifier {
  const key = root as unknown as object
  const cached = purifiers.get(key)
  if (cached) return cached
  const purifier = DOMPurify(root)
  purifier.addHook('afterSanitizeAttributes', hardenAttributes)
  purifiers.set(key, purifier)
  return purifier
}

function defaultWindow(): WindowLike | null {
  const candidate = (globalThis as { window?: unknown }).window
  return candidate ? candidate as WindowLike : null
}

/**
 * Replace every image whose source was refused with a placeholder.
 *
 * Silently dropping the element would leave the reader wondering where the
 * picture went, and a broken `<img>` would still be a live element. A span with
 * fixed text says what happened without being able to do anything.
 */
function replaceBlockedImages(fragment: DocumentFragment, placeholderText: string): void {
  for (const image of Array.from(fragment.querySelectorAll('img'))) {
    if (image.getAttribute('src') !== null) continue
    const placeholder = fragment.ownerDocument.createElement('span')
    placeholder.setAttribute('class', 'dv-media-blocked')
    placeholder.textContent = placeholderText
    image.replaceWith(placeholder)
  }
}

/**
 * Make links inert and collect them for the parent page.
 *
 * The document surface runs with an empty `sandbox`, so it has no permission to
 * navigate itself, open a popup or reach the top-level document. A clickable
 * anchor inside it could therefore do nothing useful — worse, keeping `href`
 * would invite a future change to add `allow-popups` and weaken the sandbox. So
 * the anchor keeps its text and its styling, loses its target, and the URL is
 * handed to the parent, which renders it with `target="_blank"` and
 * `rel="noopener noreferrer"`.
 */
function inactivateLinks(fragment: DocumentFragment, links: string[]): void {
  const seen = new Set<string>()
  for (const anchor of Array.from(fragment.querySelectorAll('a'))) {
    const href = anchor.getAttribute('href')
    if (href !== null && isSafeLinkUrl(href)) {
      if (!seen.has(href)) {
        seen.add(href)
        links.push(href)
      }
      anchor.setAttribute('title', href)
    }
    anchor.removeAttribute('href')
    anchor.removeAttribute('target')
    anchor.removeAttribute('rel')
    anchor.setAttribute('class', 'dv-link')
  }
}

/**
 * Assert that the finished fragment contains nothing executable.
 *
 * This runs on a DOM, not on a string, so it cannot be fooled by quoting or by an
 * attribute value that merely mentions an event handler. It is a final gate: the
 * allowlists above should already have removed everything here, and if they have
 * not, the file is refused rather than rendered.
 */
function assertInert(fragment: DocumentFragment): void {
  for (const element of Array.from(fragment.querySelectorAll('*'))) {
    const tag = element.tagName.toLowerCase()
    if (FORBIDDEN_TAGS.has(tag)) throw new ProcessingError('processing-failed', VIEWER_UNSAFE_MESSAGE)
    for (const name of element.getAttributeNames()) {
      const lower = name.toLowerCase()
      if (lower.startsWith('on') || FORBIDDEN_ATTRS.has(lower)) {
        throw new ProcessingError('processing-failed', VIEWER_UNSAFE_MESSAGE)
      }
    }
  }
}

/**
 * Sanitize document markup and report the links it referenced.
 *
 * `options.window` exists for the Node test runner, which has no global window and
 * supplies a DOM implementation instead.
 */
export function sanitizeDocumentHtml(
  dirty: string,
  options: { window?: WindowLike, blockedImageText?: string } = {},
): SanitizedDocumentHtml {
  const root = options.window ?? defaultWindow()
  if (!root) throw new ProcessingError('processing-failed', VIEWER_UNSAFE_MESSAGE)
  if (!dirty) return { html: '', links: [] }

  const purifier = purifierFor(root)
  const fragment = purifier.sanitize(dirty, { ...PURIFY_CONFIG, RETURN_DOM_FRAGMENT: true })

  replaceBlockedImages(fragment, options.blockedImageText ?? 'Image blocked')
  const links: string[] = []
  inactivateLinks(fragment, links)
  assertInert(fragment)

  // Serializing a fragment that has already been asserted inert is a read, not a
  // sink. The string is only ever consumed by the sandboxed document surface.
  const holder = fragment.ownerDocument.createElement('div')
  holder.append(fragment)
  return { html: holder.innerHTML, links }
}
