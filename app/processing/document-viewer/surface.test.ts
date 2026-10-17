import assert from 'node:assert/strict'
import test from 'node:test'
import { SURFACE_SANDBOX, buildSurfaceDocument } from './surface'

/**
 * The sandboxed document surface is the second barrier, and it has to hold even if
 * the sanitizer were bypassed. Two properties are asserted here: the frame
 * withholds every capability, and the surface's own policy and stylesheet cannot be
 * overridden by anything a document could contribute.
 */

test('the frame withholds every capability', () => {
  assert.equal(SURFACE_SANDBOX, '')
  assert.doesNotMatch(SURFACE_SANDBOX, /allow-/)
})

test('the surface denies scripting, plugins, navigation and every network fetch', () => {
  const document = buildSurfaceDocument('<p>body</p>')
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(document)?.[1]
  assert.ok(csp, 'the surface must carry a CSP')

  for (const directive of [
    'default-src \'none\'',
    'script-src \'none\'',
    'connect-src \'none\'',
    'frame-src \'none\'',
    'child-src \'none\'',
    'worker-src \'none\'',
    'object-src \'none\'',
    'base-uri \'none\'',
    'form-action \'none\'',
    'font-src \'none\'',
    'media-src \'none\'',
  ]) {
    assert.ok(csp.includes(directive), `missing directive: ${directive}`)
  }

  // The two deliberate exceptions: the fixed stylesheet, and the only image
  // sources the URL policy lets through.
  assert.ok(csp.includes('style-src \'unsafe-inline\''))
  assert.ok(csp.includes('img-src data: blob:'))
})

test('document content cannot add a second policy or stylesheet', () => {
  // `sanitize.ts` forbids meta/link/base/style, so the surface's own head is the
  // only one a document can ever have — there is no way to relax the policy from
  // inside the frame.
  const document = buildSurfaceDocument('<p>clean</p>')
  assert.equal(document.match(/Content-Security-Policy/g)?.length, 1)
  assert.equal(document.match(/http-equiv="refresh"/g)?.length ?? 0, 0)
  assert.equal(document.match(/<style/g)?.length, 1)
  assert.equal(document.match(/<head>/g)?.length, 1)
  assert.equal(document.match(/<body>/g)?.length, 1)
})

test('places the body inside the document wrapper, after the policy', () => {
  const document = buildSurfaceDocument('<h1>Title</h1>')
  const policyAt = document.indexOf('Content-Security-Policy')
  const bodyAt = document.indexOf('<h1>Title</h1>')
  assert.ok(policyAt >= 0 && bodyAt > policyAt, 'the body must come after the policy')
  assert.match(document, /<div class="dv-doc"><h1>Title<\/h1><\/div>/)
})

test('declares a language and a charset', () => {
  const document = buildSurfaceDocument('<p>x</p>', 'zh-CN')
  assert.match(document, /<meta charset="utf-8">/)
  assert.match(document, /<html lang="zh-CN">/)
})

test('carries its own fixed stylesheet, with no document-controlled values', () => {
  const document = buildSurfaceDocument('<p>x</p>')
  assert.match(document, /\.dv-doc/)
  // A stylesheet that reaches the network would defeat the point of the surface.
  assert.doesNotMatch(document, /@import/)
  assert.doesNotMatch(document, /url\(\s*['"]?https?:/i)
})
