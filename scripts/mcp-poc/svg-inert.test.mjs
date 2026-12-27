import assert from 'node:assert/strict'
import test from 'node:test'
import { hostile, icon } from '../../app/processing/svg/fixtures.ts'
import { inspectSvg } from './svg-inert.mjs'

const svg = content => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`)

test('detached SVG checker validates XML, rejects DTDs, scriptable or out-of-budget trees', () => {
  const root = inspectSvg(Buffer.from(icon))
  assert.equal(root.getAttribute('viewBox'), '0 0 24 24')
  assert.equal(root.querySelector('metadata').textContent, 'CC-BY')
  for (const bytes of [
    Buffer.from(hostile), Buffer.from('<svg/>'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>'),
    Buffer.from('<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///forbidden">]>' + icon),
    Buffer.from('<?xml-stylesheet href="https://invalid.test/s"?>' + icon), Buffer.from([0xFF]),
    svg('<foreignObject/>'), svg('<script/>'), svg('<set/>'), svg('<animate/>'), svg('<g ONCLICK="bad"/>'),
    svg('<g xmlns="http://www.w3.org/1999/xhtml"/>'), svg('<use xml:base="https://invalid.test/" href="#abc"/>'),
    svg('<image href="https://invalid.test/img"/>'), svg('<use href="data:image/svg+xml;base64,AAAA"/>'),
    svg('<g xmlns:u="http://www.w3.org/1999/xlink" u:href="//invalid.test/"/>'),
    svg('<g>'.repeat(65) + '</g>'.repeat(65)), svg('<g/>'.repeat(4100)), svg('<style>' + ' '.repeat(65537) + '</style>'),
  ]) assert.throws(() => inspectSvg(bytes))
})

test('inert CSS checker sees split text, escaped functions, external URLs and imports', () => {
  const safe = svg('<style>:where(#icon) .rim{fill:url(#a)}</style><path style="fill:rgb(0,0,0)"/>')
  assert.equal(inspectSvg(safe, { favicon: true }).querySelectorAll('path').length, 1)
  for (const child of [
    '<style>@import "https://invalid.test/css";</style>',
    '<style>@<![CDATA[import]]> "https://invalid.test/css";</style>',
    String.raw`<rect style="fill:u\72l(https://invalid.test/a.svg#a)"/>`,
    '<rect fill="url(https://invalid.test/a.svg#a)"/>',
    '<rect style="background-image:image-set(&quot;https://invalid.test/&quot; 1x)"/>',
    '<rect style="--icon:url(//invalid.test);fill:var(--icon)"/>',
  ]) assert.throws(() => inspectSvg(svg(child)))
})

test('only the pre-authorized anchor subset can remain, never in favicon SVG', () => {
  for (const href of ['http://example.com/', 'https://example.com/', 'mailto:test@example.com']) {
    const bytes = svg(`<a href="${href}"><text>link</text></a>`)
    assert.equal(inspectSvg(bytes, { anchors: [href] }).querySelector('a').getAttribute('href'), href)
    assert.throws(() => inspectSvg(bytes))
    assert.throws(() => inspectSvg(bytes, { favicon: true, anchors: [href] }))
  }
  assert.throws(() => inspectSvg(svg('<a href="javascript:bad"/>'), { anchors: ['javascript:bad'] }))
})

test('favicon href checks reject ambiguous, dangling, wrong-type and cyclic references without rendering', () => {
  const check = content => inspectSvg(svg(content), { favicon: true })
  const valid = check('<use href="#shape"/><use href="#shape"/><path id="shape"/><linearGradient href="#base"/><radialGradient id="base"/>')
  assert.equal(valid.querySelectorAll('use').length, 2)
  assert.throws(() => check('<g id="p"/><path id="p"/>'), /Duplicate SVG id/)
  assert.throws(() => check('<use href="#missing"/>'), /Invalid SVG reference target/)
  assert.throws(() => check('<path id="p"/><linearGradient href="#p"/>'), /Invalid SVG reference target/)
  assert.throws(() => check('<linearGradient id="p"/><use href="#p"/>'), /Invalid SVG reference target/)
  assert.throws(() => check('<g id="p"><use href="#p"/></g>'), /Cyclic SVG reference/)
  assert.throws(() => check('<linearGradient id="a" href="#b"/><radialGradient id="b" href="#a"/>'), /Cyclic SVG reference/)
  const alias = '<path id="p"/><use xmlns:x="http://www.w3.org/1999/xlink" x:href="#p"/>'
  assert.throws(() => check(alias), /Non-canonical SVG reference/)
  assert.equal(inspectSvg(svg(alias)).querySelectorAll('use').length, 1)
})

test('favicon references have bounded chain depth and repeated geometry cost', () => {
  const chain = Array.from({ length: 50 }, (_, i) => `<use id="u${i}" href="#u${i + 1}"/>`).join('') + '<path id="u50"/>'
  const repeated = '<path id="p" d="M0 0' + 'L0 0'.repeat(6400) + '"/>' + '<use href="#p"/>'.repeat(100)
  for (const content of [chain, repeated]) {
    assert.throws(() => inspectSvg(svg(content), { favicon: true }), /SVG reference budget exceeded/)
  }
})
