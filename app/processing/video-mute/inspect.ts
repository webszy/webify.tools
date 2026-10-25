/**
 * Reads the container brand from the file header and formats durations.
 * FFprobe, not this header, decides whether a file can be muted.
 */

export type VideoContainer = 'MP4' | 'WebM' | 'MOV'

/** Bounded ISO/EBML header read; never read the entire video to sniff it. */
const HEADER_BYTES = 4096

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end))
}

function vint(bytes: Uint8Array, offset: number, keepMarker = false) {
  const first = bytes[offset] ?? 0
  let length = 1
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++
  if (length > 8 || offset + length > bytes.length) return undefined
  let value = keepMarker ? first : first & (0xff >> length)
  for (let index = 1; index < length; index++) value = value * 256 + bytes[offset + index]!
  return Number.isSafeInteger(value) ? { length, value } : undefined
}

/** WebM and MKV share the EBML magic. Only the header's DocType distinguishes them. */
function isWebm(bytes: Uint8Array) {
  const header = vint(bytes, 4)
  if (!header) return false
  const end = 4 + header.length + header.value
  if (end > bytes.length) return false
  for (let offset = 4 + header.length; offset < end;) {
    const id = vint(bytes, offset, true)
    if (!id) return false
    const size = vint(bytes, offset + id.length)
    if (!size) return false
    const start = offset + id.length + size.length
    if (start + size.value > end) return false
    if (id.value === 0x4282) return size.value === 4 && ascii(bytes, start, start + 4) === 'webm'
    offset = start + size.value
  }
  return false
}

/**
 * Reads the first bytes of the file. An ISO base media header ("ftyp") is MP4
 * unless the brand is QuickTime; EBML must explicitly declare DocType webm.
 * Never throws: an unreadable header is simply unknown.
 */
export async function detectVideoContainer(file: Blob): Promise<VideoContainer | undefined> {
  try {
    const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer())
    if (header.length >= 12 && ascii(header, 4, 8) === 'ftyp') {
      return ascii(header, 8, 12) === 'qt  ' ? 'MOV' : 'MP4'
    }
    if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3 && isWebm(header)) return 'WebM'
    return undefined
  }
  catch {
    return undefined
  }
}

/**
 * `m:ss` below an hour, `h:mm:ss` above it. Undefined when the browser reports
 * no usable duration, so the caller can show an explicit unavailable value.
 */
export function formatVideoDuration(seconds: number): string | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60) % 60
  const hours = Math.floor(total / 3600)
  const rest = String(total % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}
