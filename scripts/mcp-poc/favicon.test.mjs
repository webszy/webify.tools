import assert from 'node:assert/strict'
import test from 'node:test'
import { encode } from 'fast-png'
import { faviconGeneratorDefinition as definition } from '../../app/agent/tools/favicon-generator.ts'
import { faviconHtml, faviconManifest } from '../../app/processing/favicon/generate.ts'
import { createZipArchive } from '../../app/utils/zip.ts'
import { faviconPlan } from './favicon.mjs'
import { faviconMembers, verifyHtml, verifyIco, verifyManifest } from './favicon-verify.mjs'

const { archive } = definition.output
const names = [...archive.files, ...Object.keys(archive.png)]

async function pack(nested = false) {
  const blob = new Blob([nested ? 'PK\x03\x04' : 'fixture'])
  return Buffer.from(await (await createZipArchive(names.map(name => ({ name, blob })))).arrayBuffer())
}

test('favicon names use bounded single-line Unicode and exact conditional parameters', () => {
  const request = { name: '📁'.repeat(60), shortName: 'x'.repeat(40), themeColor: '#aAbBcC' }
  const form = faviconPlan(definition, request)
  assert.equal(form.name, request.name)
  assert.equal(form.themeColor, '#aabbcc')
  assert.equal(form.output, 'zip')
  for (const bad of [
    { name: request.name + 'x' }, { shortName: request.shortName + 'x' }, { name: '\ud800' }, { name: 'x\ny' },
    { name: null }, { shortName: {} }, { name: 3 }, { themeColor: '#abc' }, { color: '#eeeeee' },
    { output: 'ico', name: 'not included' }, { output: 'manifest' }, { padding: 31 }, { padding: 2.5 }, { roundMask: true },
  ]) assert.throws(() => faviconPlan(definition, bad), /parameter_mismatch/)
})

test('favicon ZIP accepts only complete contiguous STORE records, no duplicate or unsafe paths', async () => {
  const bytes = await pack()
  assert.equal(faviconMembers(bytes, archive, false).size, names.length)
  assert.throws(() => faviconMembers(bytes, archive, true), /member count/)
  const central = bytes.readUInt32LE(bytes.length - 6)
  for (const replacement of ['../bad!.ico', '/avicon.ico', 'C:\\file.ico', 'favicoN.ico', 'outside.ico']) {
    const changed = Buffer.from(bytes)
    assert.equal(replacement.length, names[0].length)
    for (const at of [30, central + 46]) changed.write(replacement, at)
    assert.throws(() => faviconMembers(changed, archive, false), /unapproved/)
  }
  const duplicate = Buffer.from(bytes)
  for (const at of [duplicate.indexOf('favicon-32x32.png'), duplicate.lastIndexOf('favicon-32x32.png')]) {
    duplicate.write('favicon-16x16.png', at)
  }
  assert.throws(() => faviconMembers(duplicate, archive, false), /duplicate member/)
  for (const offset of [0, 30, 30 + names[0].length, central + 42, central + 16, bytes.length - 6]) {
    const changed = Buffer.from(bytes)
    changed[offset] ^= 1
    assert.throws(() => faviconMembers(changed, archive, false))
  }
  const link = Buffer.from(bytes)
  link.writeUInt32LE(0xa1ff0000, central + 38)
  assert.throws(() => faviconMembers(link, archive, false), /ZIP attributes/)
})

test('favicon archive rejects nesting, deflate, forged size and expanded-byte excess', async () => {
  const bytes = await pack()
  const central = bytes.readUInt32LE(bytes.length - 6)
  const nested = await pack(true)
  assert.throws(() => faviconMembers(nested, archive, false), /nested ZIP/)
  assert.throws(() => faviconMembers(bytes, { ...archive, maxExpandedBytes: names.length * 7 - 1 }, false), /archive budget/)
  const deflate = Buffer.from(bytes)
  deflate.writeUInt16LE(8, central + 10)
  assert.throws(() => faviconMembers(deflate, archive, false), /only STORE/)
  const ratio = Buffer.from(bytes)
  ratio.writeUInt32LE(0xffffffff, central + 24)
  assert.throws(() => faviconMembers(ratio, archive, false), /compression ratio/)
})

test('favicon link tags, icon references and manifest data must match exactly', () => {
  const plan = faviconPlan(definition, { name: ' <untrusted> ', shortName: 'x' })
  const files = new Set(names)
  const html = faviconHtml(false)
  const json = faviconManifest(plan)
  verifyHtml(Buffer.from(html), archive, false, files)
  verifyManifest(Buffer.from(json), archive, plan, files)
  for (const altered of [html.replace('/favicon.ico', '//remote.invalid'), html.replace('<link ', '<link onerror="" '), html + '<script/>']) {
    assert.throws(() => verifyHtml(Buffer.from(altered), archive, false, files))
  }
  for (const altered of [json.replace('192x192', '199x199'), json.replace('{', '{"name":"duplicate",'), json.replace('untrusted', 'extra')]) {
    assert.throws(() => verifyManifest(Buffer.from(altered), archive, plan, files))
  }
  files.delete('favicon.ico')
  assert.throws(() => verifyHtml(Buffer.from(html), archive, false, files))
  files.delete('android-chrome-192x192.png')
  assert.throws(() => verifyManifest(Buffer.from(json), archive, plan, files))
})

test('ICO directory, frame dimensions and matching PNG bytes are all required', () => {
  const png = side => Buffer.from(encode({ width: side, height: side, channels: 4, data: Buffer.alloc(side * side * 4) }))
  const frames = archive.ico.map(png)
  const header = Buffer.alloc(6 + archive.ico.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(archive.ico.length, 4)
  let offset = header.length
  for (const [index, side] of archive.ico.entries()) {
    const at = 6 + index * 16
    header.set([side, side, 0, 0, 1, 0, 32, 0], at)
    header.writeUInt32LE(frames[index].length, at + 8)
    header.writeUInt32LE(offset, at + 12)
    offset += frames[index].length
  }
  const ico = Buffer.concat([header, ...frames])
  const sizes = []
  verifyIco(ico, archive, image => sizes.push(image.width))
  assert.deepEqual(sizes, archive.ico)
  for (const at of [2, 4, 6, 14, 18, 34, header.length + 24]) {
    const changed = Buffer.from(ico)
    changed[at] ^= 1
    assert.throws(() => verifyIco(changed, archive, () => {}))
  }
  const mismatched = new Map([['favicon-16x16.png', png(32)]])
  assert.throws(() => verifyIco(ico, archive, () => {}, mismatched), /ICO\/PNG mismatch/)
})
