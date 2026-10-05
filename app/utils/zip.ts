export interface ZipEntry {
  name: string
  blob: Blob
}

const MAX_UINT32 = 0xffffffff
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  return value >>> 0
})

function crc32(bytes: Uint8Array): number {
  let crc = MAX_UINT32
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff]!
  return (crc ^ MAX_UINT32) >>> 0
}

/** Store already-compressed images in a standard ZIP, without recompressing them. */
export async function createZipArchive(entries: readonly ZipEntry[], signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted()
  if (entries.length > 0xffff) throw new RangeError('Too many files for a ZIP archive.')
  const encoder = new TextEncoder()
  const names = new Set<string>()
  const files = entries.map((entry) => {
    if (!entry.name || /[/\\]/.test(entry.name) || entry.name.includes('\0') || ['.', '..'].includes(entry.name) || names.has(entry.name)) {
      throw new Error('ZIP filenames must be unique, nonempty basenames.')
    }
    names.add(entry.name)
    const name = encoder.encode(entry.name)
    if (name.length > 0xffff || entry.blob.size > MAX_UINT32) throw new RangeError('This file is too large for a ZIP archive.')
    return { ...entry, name }
  })
  const size = files.reduce((total, entry) => total + 30 + entry.name.length + entry.blob.size + 46 + entry.name.length, 22)
  if (size > MAX_UINT32) throw new RangeError('These files are too large for a ZIP archive.')

  const date = new Date()
  const year = Math.min(2107, Math.max(1980, date.getFullYear()))
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const parts: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0

  for (const entry of files) {
    signal?.throwIfAborted()
    const checksum = crc32(new Uint8Array(await entry.blob.arrayBuffer()))
    signal?.throwIfAborted()
    const local = new Uint8Array(30)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0x0800, true) // UTF-8 filename.
    localView.setUint16(10, dosTime, true)
    localView.setUint16(12, dosDate, true)
    localView.setUint32(14, checksum, true)
    localView.setUint32(18, entry.blob.size, true)
    localView.setUint32(22, entry.blob.size, true)
    localView.setUint16(26, entry.name.length, true)
    parts.push(local, entry.name, entry.blob)

    const central = new Uint8Array(46)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(12, dosTime, true)
    centralView.setUint16(14, dosDate, true)
    centralView.setUint32(16, checksum, true)
    centralView.setUint32(20, entry.blob.size, true)
    centralView.setUint32(24, entry.blob.size, true)
    centralView.setUint16(28, entry.name.length, true)
    centralView.setUint32(42, offset, true)
    directory.push(central, entry.name)
    directorySize += central.length + entry.name.length
    offset += local.length + entry.name.length + entry.blob.size
  }

  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, directorySize, true)
  endView.setUint32(16, offset, true)
  signal?.throwIfAborted()
  return new Blob([...parts, ...directory, end], { type: 'application/zip' })
}
