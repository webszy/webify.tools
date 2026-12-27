import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { MAX_FRAMES, frameFilename } from '../../app/processing/video-frame-extractor/timestamps.ts'
import { PDF_PAGES, OUTPUT_BYTES } from '../../app/processing/pdf-image/limits.ts'

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

// Only the generator's flat UTF-8 STORE profile. Never expand arbitrary ZIPs,
// consult path names on disk, follow links, or interpret member contents here.
function storedMembers(bytes, names, maxExpandedBytes) {
  assert.ok(Number.isSafeInteger(maxExpandedBytes) && maxExpandedBytes > 0)
  const overhead = [...names].reduce((n, name) => n + 76 + Buffer.byteLength(name) * 2, 22)
  const files = new Map()
  const end = bytes.length - 22
  assert.ok(end > 0 && bytes.length <= maxExpandedBytes + overhead, 'archive budget')
  assert.equal(bytes.readUInt32LE(end), 0x06054b50)
  assert.equal(bytes.readUInt32LE(end + 4), 0) // disk numbers
  assert.equal(bytes.readUInt16LE(end + 20), 0)
  for (const offset of [8, 10]) assert.equal(bytes.readUInt16LE(end + offset), names.size, 'member count')
  const start = bytes.readUInt32LE(end + 16)
  assert.equal(start + bytes.readUInt32LE(end + 12), end)
  let local = 0
  let central = start
  let total = 0
  while (files.size < names.size) {
    assert.ok(central + 46 <= end && local + 30 <= start)
    assert.equal(bytes.readUInt32LE(central), 0x02014b50)
    assert.equal(bytes.readUInt16LE(central + 4), 20)
    assert.equal(bytes.readUInt16LE(central + 6), 20)
    assert.equal(bytes.readUInt16LE(central + 8), 0x0800) // UTF-8, no encryption or descriptor
    assert.equal(bytes.readUInt16LE(central + 10), 0, 'only STORE')
    const size = bytes.readUInt32LE(central + 24)
    assert.equal(size, bytes.readUInt32LE(central + 20), 'compression ratio')
    total += size
    assert.ok(size > 0 && total <= maxExpandedBytes, 'archive budget')
    const length = bytes.readUInt16LE(central + 28)
    // No extra fields, comments, disk changes, Unix modes, links or DOS attributes.
    assert.ok(bytes.subarray(central + 30, central + 42).every(byte => !byte), 'unexpected ZIP attributes')
    assert.equal(bytes.readUInt32LE(central + 42), local)
    assert.equal(bytes.readUInt32LE(local), 0x04034b50)
    assert.ok(bytes.subarray(central + 6, central + 30).equals(bytes.subarray(local + 4, local + 28)), 'header mismatch')
    assert.equal(bytes.readUInt16LE(local + 28), 0)
    const rawName = bytes.subarray(central + 46, central + 46 + length)
    assert.ok(rawName.equals(bytes.subarray(local + 30, local + 30 + length)), 'name mismatch')
    const name = utf8.decode(rawName)
    assert.ok(names.has(name) && !files.has(name), 'unapproved or duplicate member')
    local += 30 + length
    assert.ok(local + size <= start)
    const entry = bytes.subarray(local, local + size)
    assert.equal(crc32(entry), bytes.readUInt32LE(central + 16), 'member CRC')
    assert.notEqual(entry.toString('hex', 0, 2), '504b', 'nested ZIP')
    files.set(name, entry)
    local += size
    central += 46 + length
  }
  assert.equal(central, end)
  assert.equal(local, start)
  return files
}

export function faviconMembers(bytes, archive, vector) {
  const names = new Set([...archive.files, ...Object.keys(archive.png), ...(vector ? [archive.svgOnlyForVector] : [])])
  for (const name of names) assert.match(name, /^[a-z0-9-]+\.[a-z]+$/)
  return storedMembers(bytes, names, archive.maxExpandedBytes)
}

export function pdfImageMembers(bytes, expectedNames, maxExpandedBytes) {
  assert.ok(Array.isArray(expectedNames) && expectedNames.length >= 2 && expectedNames.length <= PDF_PAGES)
  assert.ok(maxExpandedBytes <= OUTPUT_BYTES)
  // The exact names come from the authorized local source stem and page list.
  // No path from the archive is ever used to select a destination on disk.
  const names = new Set(expectedNames)
  assert.equal(names.size, expectedNames.length)
  for (const name of names) {
    assert.match(name, /^[^.\s<>:"/\\|?*\p{Cc}][^<>:"/\\|?*\p{Cc}]{0,119}-page-\d{3}\.(png|jpg)$/u)
  }
  const files = storedMembers(bytes, names, maxExpandedBytes)
  assert.deepEqual([...files.keys()], expectedNames, 'unexpected page order')
  return files
}

export function frameMembers(bytes, timestamps, maxExpandedBytes) {
  assert.ok(Array.isArray(timestamps) && timestamps.length >= 1 && timestamps.length <= MAX_FRAMES)
  assert.ok(maxExpandedBytes <= 64 * 1024 * 1024)
  const names = timestamps.map((time, index) => {
    assert.ok(Number.isFinite(time) && time >= 0 && (index === 0 || time > timestamps[index - 1]))
    const name = frameFilename(index, time)
    assert.match(name, /^frame-\d{3}-(?:\d{2,}h)?\d{2}m\d{2}s\d{3}\.jpg$/)
    return name
  })
  const files = storedMembers(bytes, new Set(names), maxExpandedBytes)
  assert.deepEqual([...files.keys()], names, 'unexpected frame order')
  return files
}
