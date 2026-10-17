import assert from 'node:assert/strict'
import type { WindowLike } from 'dompurify'
import { JSDOM } from 'jsdom'

/**
 * Test helpers for the security regression suite.
 *
 * The suite needs a real DOM rather than a mock, because the guarantee under test
 * is about how a browser parses markup — a hand-rolled element double would be
 * testing the double. jsdom is a dev dependency and never reaches a bundle; in the
 * browser the sanitizer receives the page's own `window`.
 */
export function testWindow(): WindowLike {
  return new JSDOM('').window as unknown as WindowLike
}

/** Elements that would mean the pipeline failed, whatever the reason. */
const FORBIDDEN_SELECTOR = [
  'script', 'iframe', 'object', 'embed', 'applet', 'form', 'input', 'button', 'select',
  'textarea', 'base', 'link', 'meta', 'style', 'svg', 'math', 'template', 'noscript',
  'video', 'audio', 'source', 'track', 'canvas', 'frame', 'frameset',
].join(',')

/** Attributes whose only purpose is to execute, fetch or navigate. */
const FORBIDDEN_ATTRS = ['style', 'srcset', 'srcdoc', 'formaction', 'ping', 'poster', 'xlink:href']

/** A scheme that must never appear in an attribute the browser would act on. */
const DANGEROUS_SCHEME = /(?:javascript|vbscript|file)\s*:|data\s*:\s*text\/html/i

/** Only these two shapes may survive on `src`, and only for images. */
const ALLOWED_SRC = /^(?:data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/]+={0,2}|blob:)/i

/** Parse a fragment with a DOM, for inspection. */
export function parseFragment(html: string): Document {
  return new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window.document
}

/**
 * The invariant: nothing in the finished markup can execute, fetch or navigate.
 *
 * Written as negative assertions over the whole parsed document, so a future
 * allowlist change that lets something new through fails here rather than in
 * production. Assertions run on the DOM rather than on the string: a check that
 * greps for `<script>` can be defeated by quoting, and one that greps for
 * `onerror` matches an attribute value that merely mentions the word.
 */
export function assertInert(html: string, label: string): Document {
  const document = parseFragment(html)

  assert.equal(document.querySelectorAll(FORBIDDEN_SELECTOR).length, 0, `${label}: forbidden element survived`)

  for (const element of Array.from(document.querySelectorAll('*'))) {
    const tag = element.tagName.toLowerCase()
    for (const name of element.getAttributeNames()) {
      const lower = name.toLowerCase()
      assert.ok(!lower.startsWith('on'), `${label}: event handler ${lower} on <${tag}>`)
      assert.ok(!FORBIDDEN_ATTRS.includes(lower), `${label}: ${lower} on <${tag}>`)
      // A dangerous scheme in an attribute is what the browser would act on. The
      // same string in a text node is inert — markdown-it renders a refused link
      // target as literal text on purpose — so only attributes are checked.
      const value = element.getAttribute(name) ?? ''
      assert.doesNotMatch(value, DANGEROUS_SCHEME, `${label}: ${lower} on <${tag}> carries ${value.slice(0, 40)}`)
    }
  }

  // Every anchor is inert: the URL is handed to the parent page instead.
  assert.equal(document.querySelectorAll('a[href]').length, 0, `${label}: anchor kept an href`)
  assert.equal(document.querySelectorAll('[href^="javascript:"]').length, 0, `${label}: javascript: href`)

  for (const element of Array.from(document.querySelectorAll('[src]'))) {
    const src = element.getAttribute('src') ?? ''
    assert.match(src, ALLOWED_SRC, `${label}: src not on the image allowlist — ${src.slice(0, 40)}`)
  }

  return document
}
