import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { openCompressionImage } from '../image-compression/image'
import { ContactSheetError } from './errors'
import type { ContactSheetFormat } from './types'

export const CONTACT_SHEET_ENCODE_TIMEOUT = 45_000

export interface EncodedContactSheet {
  blob: Blob
  mimeType: 'image/png' | 'image/jpeg'
  width: number
  height: number
}

function toBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number | undefined,
  signal: AbortSignal | undefined,
): Promise<Blob> {
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      if (cause) reject(cause)
      else if (!blob?.size) reject(new ContactSheetError('empty', 'The browser produced an empty image.'))
      else resolve(blob)
    }
    const abort = () => finish(undefined, new ProcessingError('cancelled', 'Processing cancelled'))
    const timer = setTimeout(() => finish(undefined, new ContactSheetError('encode', 'Image encoding timed out.')), CONTACT_SHEET_ENCODE_TIMEOUT)
    signal?.addEventListener('abort', abort, { once: true })
    try { canvas.toBlob(blob => finish(blob), mimeType, quality) }
    catch (cause) { finish(undefined, new ContactSheetError('encode', 'Unable to encode this contact sheet.', { cause })) }
  })
}

/** Decode the encoded image and report its real pixel size. */
async function measureImage(blob: Blob, signal?: AbortSignal): Promise<{ width: number, height: number }> {
  const source = await openCompressionImage(new File([blob], 'encoded-image', { type: blob.type }), signal)
  try { return { width: source.width, height: source.height } }
  finally { source.dispose() }
}

/**
 * Encode the finished canvas and prove the result is a real, decodable image of
 * the expected size and format. A browser that silently falls back to PNG for a
 * JPEG request is reported as a failure instead of being saved as `.jpg`.
 */
export async function encodeContactSheet(
  canvas: HTMLCanvasElement,
  format: ContactSheetFormat,
  quality: number,
  signal?: AbortSignal,
): Promise<EncodedContactSheet> {
  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg'
  const ratio = format === 'png' ? undefined : Math.min(1, Math.max(0.01, quality / 100))
  const blob = await toBlob(canvas, mimeType, ratio, signal)
  throwIfProcessingAborted(signal)
  if (blob.type !== mimeType) {
    throw new ContactSheetError('mime', 'This browser cannot export the selected image format.')
  }
  let measured: { width: number, height: number }
  try {
    measured = await measureImage(blob, signal)
  }
  catch (cause) {
    if (cause instanceof ProcessingError && cause.code === 'cancelled') throw cause
    if (cause instanceof ContactSheetError) throw cause
    throw new ContactSheetError('decode', 'The exported image could not be decoded.', { cause })
  }
  throwIfProcessingAborted(signal)
  if (measured.width !== canvas.width || measured.height !== canvas.height) {
    throw new ContactSheetError('decode', 'The exported image has unexpected dimensions.')
  }
  return { blob, mimeType, width: canvas.width, height: canvas.height }
}
