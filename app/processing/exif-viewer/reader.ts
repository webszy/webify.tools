import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { detectImageFormat, openCompressionImage } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'

export interface ImageMetadataInspection {
  mimeType: ImageCompressionMimeType
  width: number
  height: number
  raw: Record<string, unknown>
  metadataError: string
}

const parserOptions = {
  tiff: true, exif: true, gps: true, interop: true,
  xmp: true, iptc: true, ihdr: true,
  jfif: false, icc: false, ifd1: false, makerNote: false,
  userComment: true, reviveValues: false, translateKeys: true,
  translateValues: true, mergeOutput: true,
}

const text = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length))

/** exifr has no WebP reader. Skip pixel chunks and extract only the EXIF payload. */
export async function extractWebpExif(file: Blob, signal?: AbortSignal): Promise<Uint8Array | null> {
  throwIfProcessingAborted(signal)
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (header.length !== 12 || text(header, 0, 4) !== 'RIFF' || text(header, 8, 4) !== 'WEBP') throw new Error('Invalid WebP container')
  const limit = new DataView(header.buffer).getUint32(4, true) + 8
  if (limit > file.size || limit < 12) throw new Error('Invalid WebP length')
  let offset = 12
  while (offset < limit) {
    throwIfProcessingAborted(signal)
    const chunk = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer())
    if (chunk.length !== 8 || offset + 8 > limit) throw new Error('Invalid WebP chunk')
    const length = new DataView(chunk.buffer).getUint32(4, true)
    const end = offset + 8 + length + length % 2
    if (end > limit) throw new Error('Invalid WebP chunk length')
    if (text(chunk, 0, 4) === 'EXIF') {
      const payload = new Uint8Array(await file.slice(offset + 8, offset + 8 + length).arrayBuffer())
      throwIfProcessingAborted(signal)
      // WebP writers use both bare TIFF and the JPEG Exif prefix.
      return text(payload, 0, 6) === 'Exif\0\0' ? payload.subarray(6) : payload
    }
    offset = end
  }
  throwIfProcessingAborted(signal)
  return null
}

/** No network input is accepted. The parser loads only when a local file is selected. */
export async function readParsedMetadata(input: Blob | Uint8Array, mimeType: ImageCompressionMimeType, signal?: AbortSignal): Promise<Record<string, unknown>> {
  throwIfProcessingAborted(signal)
  const module = await import('exifr')
  // Node resolves the UMD entry; Vite resolves the ESM entry.
  const parse = module.parse ?? module.default.parse
  throwIfProcessingAborted(signal)
  let source: Blob | Uint8Array = input
  if (mimeType === 'image/webp') {
    const blob = input instanceof Blob ? input : new Blob([new Uint8Array(input)])
    const payload = await extractWebpExif(blob, signal)
    if (!payload) return {}
    source = payload
  }
  const result: unknown = await parse(source, parserOptions)
  throwIfProcessingAborted(signal)
  if (!result || typeof result !== 'object') return {}
  const values = result as Record<string, unknown>
  const readable = Object.keys(values).filter(key => key !== 'errors')
  // exifr reports some malformed segments as errors rather than throwing.
  if (!readable.length && Array.isArray(values.errors) && values.errors.length) throw new Error('Unreadable metadata')
  return values
}

/** Browser dimensions use the existing decoder, without re-encoding the original. */
export async function readImageMetadata(file: File, signal?: AbortSignal): Promise<ImageMetadataInspection> {
  throwIfProcessingAborted(signal)
  const header = new Uint8Array(await file.slice(0, 40).arrayBuffer())
  throwIfProcessingAborted(signal)
  const mimeType = detectImageFormat(header)
  if (!mimeType || !file.size) throw new ProcessingError('invalid-input', 'Unable to read this image.')
  // Do not call the compression validator: inspection can safely use native APNG preview.
  const source = await openCompressionImage(file, signal)
  const { width, height } = source
  source.dispose()
  let raw: Record<string, unknown> = {}
  let metadataError = ''
  try {
    raw = await readParsedMetadata(file, mimeType, signal)
    if (Array.isArray(raw.errors) && raw.errors.length) metadataError = 'Unable to read image metadata.'
  }
  catch {
    throwIfProcessingAborted(signal)
    metadataError = 'Unable to read image metadata.'
  }
  throwIfProcessingAborted(signal)
  return { mimeType, width, height, raw, metadataError }
}
