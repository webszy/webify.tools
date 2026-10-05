import assert from 'node:assert/strict'
import test from 'node:test'
import { createZipArchive } from './zip.ts'

test('ZIP central directory points to intact stored files with UTF-8 names and correct CRC', async () => {
  const entries = [
    { name: 'frame-001.jpg', blob: new Blob(['123456789']) },
    { name: '截图-002.jpg', blob: new Blob([new Uint8Array([0, 255, 1, 128])]) },
    { name: 'empty.jpg', blob: new Blob([]) },
  ]
  const archive = await createZipArchive(entries)
  assert.equal(archive.type, 'application/zip')
  const buffer = await archive.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const end = bytes.length - 22
  assert.equal(view.getUint32(end, true), 0x06054b50)
  assert.equal(view.getUint16(end + 8, true), entries.length)
  assert.equal(view.getUint16(end + 10, true), entries.length)
  const directoryOffset = view.getUint32(end + 16, true)
  assert.equal(directoryOffset + view.getUint32(end + 12, true), end)
  let cursor = directoryOffset
  for (const [index, entry] of entries.entries()) {
    assert.equal(view.getUint32(cursor, true), 0x02014b50)
    assert.equal(view.getUint16(cursor + 8, true), 0x0800)
    assert.equal(view.getUint16(cursor + 10, true), 0)
    const nameLength = view.getUint16(cursor + 28, true)
    assert.equal(new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength)), entry.name)
    assert.equal(view.getUint32(cursor + 20, true), entry.blob.size)
    assert.equal(view.getUint32(cursor + 24, true), entry.blob.size)
    const local = view.getUint32(cursor + 42, true)
    assert.equal(view.getUint32(local, true), 0x04034b50)
    assert.equal(view.getUint16(local + 6, true), 0x0800)
    assert.equal(view.getUint16(local + 8, true), 0)
    assert.equal(view.getUint16(local + 26, true), nameLength)
    assert.equal(view.getUint32(local + 14, true), view.getUint32(cursor + 16, true))
    if (index === 0) assert.equal(view.getUint32(local + 14, true), 0xcbf43926)
    if (index === 2) assert.equal(view.getUint32(local + 14, true), 0)
    const payload = local + 30 + nameLength
    assert.deepEqual(bytes.slice(payload, payload + entry.blob.size), new Uint8Array(await entry.blob.arrayBuffer()))
    cursor += 46 + nameLength
  }
  assert.equal(cursor, end)
})

test('empty ZIP is a valid empty central directory', async () => {
  const archive = await createZipArchive([])
  const view = new DataView(await archive.arrayBuffer())
  assert.equal(archive.size, 22)
  assert.equal(view.getUint32(0, true), 0x06054b50)
  assert.equal(view.getUint16(10, true), 0)
  assert.equal(view.getUint32(12, true), 0)
  assert.equal(view.getUint32(16, true), 0)
})

test('ZIP aborts before and during file reads', async () => {
  const alreadyAborted = new AbortController()
  alreadyAborted.abort()
  await assert.rejects(createZipArchive([], alreadyAborted.signal), { name: 'AbortError' })
  const current = new AbortController()
  let resolveRead!: (buffer: ArrayBuffer) => void
  class SlowBlob extends Blob {
    override arrayBuffer() { return new Promise<ArrayBuffer>((resolve) => { resolveRead = resolve }) }
  }
  const pending = createZipArchive([{ name: 'frame.jpg', blob: new SlowBlob(['abc']) }], current.signal)
  current.abort()
  resolveRead(new ArrayBuffer(3))
  await assert.rejects(pending, { name: 'AbortError' })
})

test('ZIP rejects invalid names and classic ZIP limits before reading large data', async () => {
  const blob = new Blob(['frame'])
  for (const name of ['', '..', '.', '../frame.jpg', 'folder/frame.jpg', 'folder\\frame.jpg', 'frame\0.jpg']) {
    await assert.rejects(createZipArchive([{ name, blob }]), /basenames/)
  }
  await assert.rejects(createZipArchive([{ name: 'frame.jpg', blob }, { name: 'frame.jpg', blob }]), /unique/)
  await assert.rejects(createZipArchive([{ name: 'a'.repeat(65536), blob }]), /too large/)
  await assert.rejects(createZipArchive(Array(65536).fill({ name: 'frame.jpg', blob })), /Too many/)
  class LargeBlob extends Blob {
    override get size() { return 0x80000000 }
    override async arrayBuffer(): Promise<ArrayBuffer> { throw new Error('Must reject before reading') }
  }
  await assert.rejects(createZipArchive([{ name: 'a.jpg', blob: new LargeBlob() }, { name: 'b.jpg', blob: new LargeBlob() }]), /too large/)
})
