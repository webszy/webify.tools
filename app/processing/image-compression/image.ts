import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { compressionQuality } from './constraints'
import type { CompressionImageMetadata, ImageCompressionMimeType } from './types'

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

function matchesText(bytes: Uint8Array, offset: number, text: string): boolean {
  return [...text].every((character, index) => bytes[offset + index] === character.charCodeAt(0))
}

/** Recognise actual file bytes; an extension alone is never trusted. */
export function detectImageFormat(bytes: Uint8Array): ImageCompressionMimeType | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return 'image/png'
  if (bytes.length >= 16 && matchesText(bytes, 0, 'RIFF') && matchesText(bytes, 8, 'WEBP')) return 'image/webp'
}

export function normalizeQuality(quality: number = compressionQuality.default): number {
  return Math.min(compressionQuality.max, Math.max(compressionQuality.min, Number.isFinite(quality) ? quality : compressionQuality.default)) / 100
}

export function calculateSizeSavings(originalSize: number, compressedSize: number) {
  const savedBytes = Math.max(0, originalSize - compressedSize)
  return {
    savedBytes,
    savedRatio: originalSize > 0 ? savedBytes / originalSize : 0,
    isSmaller: originalSize > 0 && compressedSize < originalSize,
  }
}

export function compressedImageFilename(name: string, mimeType: ImageCompressionMimeType): string {
  const safeName = [...name].map(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character).join('')
  const basename = safeName.replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  const extension = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[mimeType]
  return `${basename}-compressed.${extension}`
}

export function formatImageBytes(bytes: number): string {
  return formatBytes(bytes, ['KB', 'MB', 'GB'])
}

export function formatBinaryBytes(bytes: number): string {
  return formatBytes(bytes, ['KiB', 'MiB', 'GiB'])
}

function formatBytes(bytes: number, units: string[]): string {
  if (bytes < 1024) return `${bytes} B`
  const exponent = Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(bytes / 1024 ** exponent)} ${units[exponent - 1]}`
}

function unreadableImage(): ProcessingError {
  return new ProcessingError('invalid-input', 'Unable to read this image.')
}

function pngHeader(bytes: Uint8Array): { width: number, height: number } {
  if (bytes.length < 33 || detectImageFormat(bytes) !== 'image/png') throw unreadableImage()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(8) !== 13 || !matchesText(bytes, 12, 'IHDR')) throw unreadableImage()
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  if (!width || !height) throw unreadableImage()
  return { width, height }
}

function pngChunk(bytes: Uint8Array, offset: number, size: number) {
  if (bytes.length < 8) throw unreadableImage()
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)
  const end = offset + length + 12
  if (end > size) throw unreadableImage()
  return { type: String.fromCharCode(...bytes.subarray(4, 8)), length, end }
}

/** Pure, bounded chunk parsing. Pixel data and CRCs are checked by the decoder. */
export function inspectPng(bytes: Uint8Array) {
  const dimensions = pngHeader(bytes)
  let offset = 8
  let hasImageData = false
  while (offset < bytes.length) {
    const chunk = pngChunk(bytes.subarray(offset, offset + 8), offset, bytes.length)
    if (chunk.type === 'acTL') return { ...dimensions, animated: true }
    if (chunk.type === 'IDAT' && chunk.length > 0) hasImageData = true
    if (chunk.type === 'IEND') {
      if (chunk.length || !hasImageData) throw unreadableImage()
      return { ...dimensions, animated: false }
    }
    offset = chunk.end
  }
  throw unreadableImage()
}

async function validateStaticPng(file: File, header: Uint8Array, signal?: AbortSignal): Promise<void> {
  pngHeader(header)
  let offset = 8
  let hasImageData = false
  // Read only chunk headers on selection; skip the compressed pixel payloads.
  while (offset < file.size) {
    throwIfProcessingAborted(signal)
    const bytes = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer())
    throwIfProcessingAborted(signal)
    const chunk = pngChunk(bytes, offset, file.size)
    if (chunk.type === 'acTL') throw new ProcessingError('unsupported-format', 'Animated PNG isn’t supported yet.')
    if (chunk.type === 'IDAT' && chunk.length > 0) hasImageData = true
    if (chunk.type === 'IEND') {
      if (chunk.length || !hasImageData) throw unreadableImage()
      return
    }
    offset = chunk.end
  }
  throw unreadableImage()
}

export async function validateCompressionImage(file: File, signal?: AbortSignal): Promise<ImageCompressionMimeType> {
  throwIfProcessingAborted(signal)
  if (!file.size) throw new ProcessingError('invalid-input', 'This image is empty. Choose another image.')
  const header = new Uint8Array(await file.slice(0, 40).arrayBuffer())
  throwIfProcessingAborted(signal)
  const mimeType = detectImageFormat(header)
  if (!mimeType || (file.type && file.type.toLowerCase() !== mimeType)) {
    throw new ProcessingError('unsupported-format', 'Unsupported image format. Choose a JPEG, WebP, or static PNG.')
  }
  if (mimeType === 'image/png') await validateStaticPng(file, header, signal)
  if (mimeType === 'image/webp' && matchesText(header, 12, 'VP8X') && (header[20]! & 0x02)) {
    throw new ProcessingError('unsupported-format', 'Animated WebP isn’t supported yet.')
  }
  throwIfProcessingAborted(signal)
  return mimeType
}

export function imageCompressionError(cause: unknown, message = 'Unable to compress this image.'): ProcessingError {
  if (cause instanceof ProcessingError) return cause
  const details = cause instanceof Error ? `${cause.name} ${cause.message}` : String(cause)
  if (/RangeError|QuotaExceededError|IndexSizeError|out of memory|memory access|allocation|canvas.*size|size.*canvas/i.test(details)) {
    return new ProcessingError('processing-failed', 'This image is too large for your browser to process.', { cause })
  }
  return new ProcessingError('processing-failed', message, { cause })
}

/** The returned source owns its temporary URL; callers must dispose it. */
export async function openCompressionImage(file: File, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  const image = new Image()
  image.decoding = 'async'
  const url = URL.createObjectURL(file)
  const dispose = () => { image.removeAttribute('src'); URL.revokeObjectURL(url) }
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false
      const cleanup = () => {
        clearTimeout(timer)
        image.removeEventListener('load', loaded)
        image.removeEventListener('error', failed)
        signal?.removeEventListener('abort', aborted)
      }
      const finish = (error?: ProcessingError) => {
        if (settled) return
        settled = true
        cleanup()
        if (error) reject(error)
        else resolve()
      }
      const loaded = () => finish(image.naturalWidth && image.naturalHeight ? undefined : unreadableImage())
      const failed = () => finish(unreadableImage())
      const aborted = () => finish(new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
      const timer = setTimeout(() => finish(unreadableImage()), 30_000)
      image.addEventListener('load', loaded)
      image.addEventListener('error', failed)
      signal?.addEventListener('abort', aborted, { once: true })
      try {
        image.src = url
        if (image.complete) loaded()
      }
      catch (cause) { finish(imageCompressionError(cause, 'Unable to read this image.')) }
    })
    throwIfProcessingAborted(signal)
    return { image, width: image.naturalWidth, height: image.naturalHeight, dispose }
  }
  catch (cause) { dispose(); throw imageCompressionError(cause, 'Unable to read this image.') }
}

export async function readCompressionImageMetadata(file: File, signal?: AbortSignal): Promise<CompressionImageMetadata> {
  const mimeType = await validateCompressionImage(file, signal)
  const source = await openCompressionImage(file, signal)
  try {
    throwIfProcessingAborted(signal)
    return { width: source.width, height: source.height, mimeType }
  }
  finally { source.dispose() }
}
