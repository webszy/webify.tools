import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import type { WindowLike } from 'dompurify'
import {
  SVG_MAX_BYTES,
  SvgOptimizeError,
  assertSvgByteSize,
  optimizedSvgFilename,
  svgSizeReport,
  utf8Bytes,
  defaultSvgOptimizeOptions,
  type SvgOptimizeOptions,
} from './measure'
import { finalizeOptimizedSvg, sanitizeSvg, type SvgWindow } from './optimize'
import { optimizeSvgMarkup } from './svgo'

const window = new JSDOM('').window as unknown as SvgWindow & WindowLike
const SVG_NS = 'http://www.w3.org/2000/svg'

const defaults: SvgOptimizeOptions = {
  ...defaultSvgOptimizeOptions,
  multipass: false,
  removeMetadata: false,
  removeComments: false,
}

const icon = `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24">
  <!-- generator -->
  <!--! Copyright -->
  <metadata>CC-BY</metadata>
  <rect x="0" y="0" width="10.123456" height="10" fill="red"/>
  <path d="M0 0 L1.123456789 2.987654321"/>
</svg>`

const hostile = `<svg xmlns="${SVG_NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" onload="alert(1)">
  <script>alert(1)</script>
  <foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml" onclick="alert(1)">x</div></foreignObject>
  <set attributeName="onload" to="alert(1)"/>
  <image href="https://evil.test/a.png" width="10" height="10"/>
  <image xlink:href="https://evil.test/b.png" width="10" height="10"/>
  <image href="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+" width="1" height="1"/>
  <use href="https://evil.test/x.svg#a"/>
  <use href="#icon"/>
  <a href="javascript:alert(1)"><text>bad</text></a>
  <a href="https://example.com/about"><text>about</text></a>
  <rect width="10" height="10" fill="url(#g)" style="fill:url(https://evil.test/p)"/>
  <style>@import url(https://evil.test/x.css); .a{fill:url(#g)}</style>
  <defs>
    <linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient>
    <symbol id="icon"><rect width="1" height="1"/></symbol>
  </defs>
</svg>`

function parse(markup: string) {
  return new window.DOMParser().parseFromString(markup, 'image/svg+xml')
}

function compact(value: string) {
  return [...value].filter(character => {
    const code = character.charCodeAt(0)
    return code > 32 && code !== 127
  }).join('')
}

function assertInert(markup: string) {
  const document = parse(markup)
  assert.equal(document.documentElement.namespaceURI, SVG_NS)
  assert.equal(document.documentElement.localName, 'svg')
  for (const tag of ['script', 'foreignObject', 'iframe', 'object', 'embed', 'set', 'animate']) {
    assert.equal(document.getElementsByTagName(tag).length, 0, tag)
  }
  for (const element of Array.from(document.getElementsByTagName('*'))) {
    for (const name of element.getAttributeNames()) {
      assert.equal(name.toLowerCase().startsWith('on'), false, name)
      const value = compact(element.getAttribute(name) ?? '')
      assert.equal(/(?:javascript|vbscript|file):/i.test(value), false, `${name}=${value}`)
      const tag = element.localName.toLowerCase()
      if ((tag === 'image' || tag === 'use' || tag === 'feimage') && /href|src/i.test(name)) {
        assert.equal(/^https?:|^\/\//i.test(value), false, value)
        assert.equal(/data:image\/svg\+xml/i.test(value), false, value)
      }
    }
  }
  assert.equal(markup.includes('evil.test'), false)
}

function optimize(source: string, options: SvgOptimizeOptions = defaults) {
  const sanitized = sanitizeSvg(source, window)
  return finalizeOptimizedSvg(optimizeSvgMarkup(sanitized, options), window)
}

function codeFrom(run: () => void) {
  try {
    run()
  }
  catch (error) {
    assert.ok(error instanceof SvgOptimizeError)
    return error.code
  }
  assert.fail('expected SvgOptimizeError')
}

test('counts UTF-8 bytes and keeps a negative reduction', () => {
  assert.equal(utf8Bytes('中'), 3)
  const report = svgSizeReport(4, 10)
  assert.deepEqual(report, { originalSize: 4, optimizedSize: 10, savedBytes: -6, reductionRatio: -1.5 })
  assert.equal(svgSizeReport(0, 5).reductionRatio, 0)
})

test('rejects files over 5 MB and accepts the boundary', () => {
  assert.equal(SVG_MAX_BYTES, 5 * 1024 * 1024)
  assert.doesNotThrow(() => assertSvgByteSize(SVG_MAX_BYTES))
  assert.equal(codeFrom(() => assertSvgByteSize(SVG_MAX_BYTES + 1)), 'too-large')
  assert.equal(codeFrom(() => assertSvgByteSize(Number.NaN)), 'unreadable')
})

test('builds a safe download name', () => {
  assert.equal(optimizedSvgFilename('Icon.svg'), 'Icon-optimized.svg')
  assert.equal(optimizedSvgFilename('my.logo.SVG'), 'my.logo-optimized.svg')
  assert.equal(optimizedSvgFilename('.svg'), 'image-optimized.svg')
  assert.equal(optimizedSvgFilename('a/b.svg'), 'a_b-optimized.svg')
  assert.equal(optimizedSvgFilename('bad\u0000name.svg'), 'bad_name-optimized.svg')
})

test('optimizes a normal SVG and keeps viewBox, comments, and metadata by default', () => {
  const code = optimize(icon)
  assertInert(code)
  assert.match(code, /viewBox="0 0 24 24"/)
  assert.match(code, /generator/)
  assert.match(code, /Copyright/)
  assert.match(code, /CC-BY/)
  assert.ok(utf8Bytes(code) < utf8Bytes(icon))
  const report = svgSizeReport(utf8Bytes(icon), utf8Bytes(code))
  assert.ok(report.savedBytes > 0)
  assert.ok(report.reductionRatio > 0)
})

test('precision shortens coordinates', () => {
  const coarse = optimize(icon, { ...defaults, precision: 2 })
  const fine = optimize(icon, { ...defaults, precision: 5 })
  assert.match(coarse, /1\.12/)
  assert.doesNotMatch(coarse, /1\.12345/)
  assert.match(fine, /1\.12346/)
})

test('metadata and ordinary comments are removed only when requested', () => {
  const stripped = optimize(icon, { ...defaults, removeMetadata: true, removeComments: true })
  assert.doesNotMatch(stripped, /CC-BY/)
  assert.doesNotMatch(stripped, /generator/)
  assert.match(stripped, /Copyright/)
  const kept = optimize(`<svg xmlns="${SVG_NS}" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:version="1" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`)
  assert.match(kept, /inkscape:version/)
  const editors = optimize(
    `<svg xmlns="${SVG_NS}" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:version="1" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`,
    { ...defaults, removeMetadata: true },
  )
  assert.doesNotMatch(editors, /inkscape:version/)
})

test('multipass still returns a safe SVG no larger than one pass', () => {
  const once = optimize(icon)
  const twice = optimize(icon, { ...defaults, multipass: true })
  assertInert(twice)
  assert.ok(utf8Bytes(twice) <= utf8Bytes(once))
})

test('strips scripts, handlers, HTML, and external resources', () => {
  const sanitized = sanitizeSvg(hostile, window)
  const code = finalizeOptimizedSvg(optimizeSvgMarkup(sanitized, defaults), window)
  assertInert(sanitized)
  assertInert(code)
  const uses = Array.from(parse(code).getElementsByTagName('use'))
  assert.ok(uses.some(use => (use.getAttribute('href') ?? '').startsWith('#')))
  assert.match(code, /url\(#/)
  assert.match(code, /example\.com/)
  assert.doesNotMatch(code, /<script/i)
  assert.doesNotMatch(code, /onload/i)
  assert.doesNotMatch(code, /foreignObject/i)
})

test('rejects DOCTYPE and entity declarations before parsing', () => {
  const source = `<!DOCTYPE svg [<!ENTITY x "EXPANDED">]><svg xmlns="${SVG_NS}">&x;</svg>`
  assert.equal(codeFrom(() => sanitizeSvg(source, window)), 'unsupported-xml')
})

test('rejects documents that are not an SVG root', () => {
  assert.equal(codeFrom(() => sanitizeSvg('<html><body>no</body></html>', window)), 'invalid')
  assert.equal(codeFrom(() => sanitizeSvg('<svg viewBox="0 0 1 1"></svg>', window)), 'invalid')
  assert.equal(codeFrom(() => sanitizeSvg(`<svg xmlns="${SVG_NS}"><rect></svg>`, window)), 'invalid')
  assert.equal(codeFrom(() => sanitizeSvg('not xml', window)), 'invalid')
  assert.equal(codeFrom(() => sanitizeSvg('', window)), 'invalid')
})

test('keeps an embedded raster and a same-document image reference', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const source = `<svg xmlns="${SVG_NS}" viewBox="0 0 2 1"><image href="${png}" width="1" height="1"/><image href="#sprite" width="1" height="1"/></svg>`
  const code = optimize(source)
  assertInert(code)
  assert.match(code, /data:image\/png;base64,/)
  assert.match(code, /href="#sprite"/)
})

test('preserves small viewBoxes and coordinates by default, including transformed geometry', () => {
  assert.equal(defaultSvgOptimizeOptions.precision, 'preserve')
  const source = `<svg xmlns="${SVG_NS}" viewBox="0 0 0.001 0.001"><rect width="0.0004" height="0.0004" fill="red"/></svg>`
  const result = parse(optimize(source))
  const rect = result.getElementsByTagName('rect')[0]
  assert.ok(rect)
  assert.equal(Number(rect.getAttribute('width')), 0.0004)
  assert.equal(Number(rect.getAttribute('height')), 0.0004)
  const transformed = optimize(`<svg xmlns="${SVG_NS}" viewBox="0 0 10 10"><g transform="scale(10000)"><path d="M1.0001 0L1.0004 0L1.0004 .0004Z"/></g></svg>`)
  assert.match(transformed, /1\.0001/)
  assert.match(transformed, /1\.0004/)
  assert.match(transformed, /10000/)
})

test('removes escaped CSS imports, URL functions, indirect image resources and XML base URLs', () => {
  const sources = [
    String.raw`<style>@\69mport "https://evil.test/a.css";rect{fill:red}</style><rect width="10" height="10"/>`,
    String.raw`<rect width="10" height="10" style="fill:u\72l(https://evil.test/a.svg#paint)"/>`,
    String.raw`<rect width="10" height="10" fill="u\72l(https://evil.test/a.svg#paint)"/>`,
    `<rect width="10" height="10" style="background-image:image-set('https://evil.test/a.png' 1x)"/>`,
    String.raw`<style>@<![CDATA[\69]]>mport "https://evil.test/a.css";</style><rect width="10" height="10"/>`,
    `<style>/* @import is only comment text */ @import/**/'https://evil.test/a.css';</style><rect width="10" height="10"/>`,
  ]
  for (const content of sources) {
    const source = `<svg xmlns="${SVG_NS}" viewBox="0 0 10 10">${content}</svg>`
    assertInert(sanitizeSvg(source, window))
    assertInert(optimize(source))
    // Worker output must also go through the policy if a plugin changes CSS.
    assertInert(finalizeOptimizedSvg(source, window))
  }
  const based = `<svg xmlns="${SVG_NS}" xml:base="https://evil.test/a.svg" viewBox="0 0 10 10"><use href="#x"/><defs><rect id="x" width="10" height="10"/></defs></svg>`
  assertInert(optimize(based))
  assert.doesNotMatch(optimize(based), /xml:base/)
})

test('keeps CSS gradients, variables and license comments while dropping unsupported raw syntax', () => {
  const source = `<svg xmlns="${SVG_NS}" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="red"/></linearGradient></defs><style>/*! CSS license */ .a{fill:url(#paint)}</style><rect class="a" width="10" height="10" style="--paint:url(#paint);stroke:var(--paint)"/></svg>`
  const sanitized = sanitizeSvg(source, window)
  assert.match(sanitized, /CSS license/)
  assert.match(sanitized, /url\(#paint\)/)
  assert.match(sanitized, /var\(--paint\)/)
  assertInert(optimize(source))
})
