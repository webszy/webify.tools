import { Unzip, UnzipInflate, zipSync } from 'fflate'
import { pngCrc32 } from '../../png/crc'
import { REDACTION_LIMITS as limits, RedactionError } from '../validation'

interface Entry { name: string, size: number, compressed: number, crc: number, method: number }

/** Preflight the central directory AND local records before allocating any output. */
export function readOfficeZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const fail = () => { throw new RedactionError('unsafeArchive') }
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let end = -1
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break }
    }
    if (end < 0 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) return fail()
    const count = view.getUint16(end + 10, true), directorySize = view.getUint32(end + 12, true), directoryOffset = view.getUint32(end + 16, true)
    if (!count || count > limits.zipEntries || count !== view.getUint16(end + 8, true) || directoryOffset + directorySize !== end) return fail()
    const entries = new Map<string, Entry>(), lowerNames = new Set<string>(), ranges: Array<[number, number]> = []
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let offset = directoryOffset, total = 0
    for (let i = 0; i < count; i++) {
      if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) return fail()
      const flags = view.getUint16(offset + 8, true), method = view.getUint16(offset + 10, true)
      const crc = view.getUint32(offset + 16, true), compressed = view.getUint32(offset + 20, true), size = view.getUint32(offset + 24, true)
      const nameLength = view.getUint16(offset + 28, true), extra = view.getUint16(offset + 30, true), comment = view.getUint16(offset + 32, true), local = view.getUint32(offset + 42, true)
      if (offset + 46 + nameLength + extra + comment > end || !nameLength || flags & 0x1 || flags & ~0x080e || ![0, 8].includes(method) || view.getUint16(offset + 34, true)) return fail()
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
      // Reject ambiguous paths, shadow names, traversal and ZIP64 size sentinels.
      // eslint-disable-next-line no-control-regex -- Archive paths must reject control bytes.
      if (/^[/\\]|[\\\0-\x1f:]/.test(name) || name.split('/').some(part => part === '.' || part === '..') || lowerNames.has(name.toLowerCase())) return fail()
      lowerNames.add(name.toLowerCase())
      if (size > limits.zipEntryBytes || compressed > bytes.length || size > Math.max(4096, compressed * limits.zipRatio) || (total += size) > limits.zipTotalBytes) return fail()
      if (local + 30 > directoryOffset || view.getUint32(local, true) !== 0x04034b50 || view.getUint16(local + 6, true) !== flags || view.getUint16(local + 8, true) !== method) return fail()
      const localNameLength = view.getUint16(local + 26, true), localExtra = view.getUint16(local + 28, true)
      if (localNameLength !== nameLength || decoder.decode(bytes.subarray(local + 30, local + 30 + localNameLength)) !== name) return fail()
      let dataEnd = local + 30 + localNameLength + localExtra + compressed
      if (dataEnd > directoryOffset) return fail()
      if (flags & 8) {
        const descriptor = dataEnd + (view.getUint32(dataEnd, true) === 0x08074b50 ? 4 : 0)
        if (descriptor + 12 > directoryOffset || view.getUint32(descriptor, true) !== crc || view.getUint32(descriptor + 4, true) !== compressed || view.getUint32(descriptor + 8, true) !== size) return fail()
        dataEnd = descriptor + 12
      }
      else if (view.getUint32(local + 14, true) !== crc || view.getUint32(local + 18, true) !== compressed || view.getUint32(local + 22, true) !== size) return fail()
      ranges.push([local, dataEnd])
      entries.set(name, { name, size, compressed, crc, method })
      offset += 46 + nameLength + extra + comment
    }
    if (offset !== end) return fail()
    ranges.sort((a, b) => a[0] - b[0])
    if (ranges.some((range, i) => i > 0 && range[0] < ranges[i - 1]![1])) return fail()
    const output = new Map<string, Uint8Array>()
    let actualTotal = 0
    const unzip = new Unzip(file => {
      const expected = entries.get(file.name)
      if (!expected || output.has(file.name) || file.compression !== expected.method) return fail()
      const chunks: Uint8Array[] = []
      let size = 0
      file.ondata = (error, chunk, final) => {
        if (error || (size += chunk.length) > expected.size || (actualTotal += chunk.length) > limits.zipTotalBytes) return fail()
        chunks.push(chunk)
        if (final) {
          if (size !== expected.size) return fail()
          const value = new Uint8Array(size)
          let position = 0
          for (const part of chunks) { value.set(part, position); position += part.length }
          if (pngCrc32(value) !== expected.crc) return fail()
          output.set(file.name, value)
        }
      }
      file.start()
    })
    unzip.register(UnzipInflate)
    // Bounded pushes prevent a forged DEFLATE stream from expanding in one huge allocation.
    for (let i = 0; i < bytes.length; i += 4096) unzip.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length)
    if (output.size !== entries.size) return fail()
    return output
  }
  catch (cause) { if (cause instanceof RedactionError) throw cause; return fail() }
}

/** Rebuilt output contains only explicitly generated parts, no original ZIP envelope. */
export function writeOfficeZip(entries: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(entries).map(([name, text]) => [name, new TextEncoder().encode(text)])), { level: 0 })
}
