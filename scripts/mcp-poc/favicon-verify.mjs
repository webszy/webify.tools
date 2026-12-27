import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { boundedRgbaDecode } from './alpha-icon.mjs'
import { faviconMembers } from './stored-zip.mjs'

export { faviconMembers }

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function verifyIco(bytes, archive, checkPixels, files) {
  assert.equal(bytes.readUInt32LE(0), 0x00010000)
  assert.equal(bytes.readUInt16LE(4), archive.ico.length)
  let cursor = 6 + 16 * archive.ico.length
  for (const [index, side] of archive.ico.entries()) {
    const at = 6 + index * 16
    assert.deepEqual([...bytes.subarray(at, at + 8)], [side, side, 0, 0, 1, 0, 32, 0])
    assert.equal(bytes.readUInt32LE(at + 12), cursor)
    const length = bytes.readUInt32LE(at + 8)
    assert.ok(length > 0 && cursor + length <= bytes.length)
    const frame = bytes.subarray(cursor, cursor + length)
    const name = `favicon-${side}x${side}.png`
    if (files && Object.hasOwn(archive.png, name)) assert.ok(frame.equals(files.get(name)), 'ICO/PNG mismatch')
    checkPixels(boundedRgbaDecode(frame, { width: side, height: side }), name)
    cursor += length
  }
  assert.equal(cursor, bytes.length)
}

export function verifyHtml(bytes, archive, vector, files) {
  assert.ok(bytes.length <= 4096)
  const source = utf8.decode(bytes)
  const lines = source.split('\n')
  assert.equal(lines.pop(), '')
  const expected = [
    { rel: 'icon', href: '/favicon.ico', type: 'image/x-icon' },
    ...Object.entries(archive.png).filter(([name]) => name.startsWith('favicon-')).map(([name, side]) =>
      ({ rel: 'icon', type: 'image/png', sizes: `${side}x${side}`, href: '/' + name })),
    ...(vector ? [{ rel: 'icon', type: 'image/svg+xml', sizes: 'any', href: '/' + archive.svgOnlyForVector }] : []),
    { rel: 'apple-touch-icon', sizes: `${archive.png['apple-touch-icon.png']}x${archive.png['apple-touch-icon.png']}`, href: '/apple-touch-icon.png' },
    { rel: 'manifest', href: '/site.webmanifest' },
  ]
  assert.equal(lines.length, expected.length)
  // Match exact inert tags before parsing. This also rejects duplicate attributes
  // that an HTML parser would silently discard. No browsing context or fetching.
  for (const [i, attrs] of expected.entries()) {
    assert.equal(lines[i], '<link ' + Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ') + '>')
    if (files) assert.ok(files.has(attrs.href.slice(1)))
  }
  const links = JSDOM.fragment(source).children
  assert.equal(links.length, expected.length)
  for (const [i, element] of Array.from(links).entries()) {
    assert.equal(element.localName, 'link')
    assert.deepEqual(Object.fromEntries(Array.from(element.attributes, a => [a.name, a.value])), expected[i])
  }
}

export function verifyManifest(bytes, archive, plan, files) {
  assert.ok(bytes.length <= 8192)
  const source = utf8.decode(bytes)
  const icons = Object.entries(archive.png).filter(([name]) => name.startsWith('android-')).map(([src, side]) => {
    assert.ok(files.has(src))
    return { src, sizes: `${side}x${side}`, type: 'image/png', purpose: src.includes('-maskable-') ? 'maskable' : 'any' }
  })
  const expected = { name: plan.name, short_name: plan.shortName, icons, theme_color: plan.themeColor, background_color: plan.backgroundColor }
  assert.deepEqual(JSON.parse(source), expected)
  assert.equal(source, JSON.stringify(expected, null, 2) + '\n') // duplicate keys and non-canonical bytes
}

export async function verifyFavicon(bytes, archive, plan, vector, checkPixels, checkVector) {
  if (plan.output === 'ico') return verifyIco(bytes, archive, checkPixels)
  if (plan.output === 'html') return verifyHtml(bytes, archive, vector)
  assert.equal(plan.output, 'zip')
  const files = faviconMembers(bytes, archive, vector)
  verifyIco(files.get('favicon.ico'), archive, checkPixels, files)
  for (const [name, side] of Object.entries(archive.png)) checkPixels(boundedRgbaDecode(files.get(name), { width: side, height: side }), name)
  verifyHtml(files.get('favicon.html'), archive, vector, files)
  verifyManifest(files.get('site.webmanifest'), archive, plan, files)
  if (vector) {
    const { inspectSvg } = await import('./svg-inert.mjs')
    const svg = inspectSvg(files.get(archive.svgOnlyForVector), { favicon: true })
    assert.equal(svg.getAttribute('viewBox'), '0 0 512 512')
    checkVector(svg)
  }
  return { members: files.size, expandedBytes: [...files.values()].reduce((n, file) => n + file.length, 0) }
}
