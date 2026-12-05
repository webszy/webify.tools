import { ProcessingError } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { MAX_QUALITY, MIN_QUALITY } from './constants'

export interface EncodeRequest {
  mimeType: ImageCompressionMimeType
  quality: number | null
  width: number
  height: number
  background: string
}

type PaintContext = Pick<CanvasRenderingContext2D, 'imageSmoothingEnabled' | 'imageSmoothingQuality' | 'fillStyle' | 'fillRect' | 'drawImage'>

export function lossyEncoderQuality(quality: number): number {
  const clamped = Math.min(MAX_QUALITY, Math.max(MIN_QUALITY, Number.isFinite(quality) ? quality : 82))
  return clamped / 100
}

/** Draw the original decoded image at the requested size. Never uses a previous encode. */
export function paintTarget(context: PaintContext, image: CanvasImageSource, request: EncodeRequest): void {
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  if (request.mimeType === 'image/jpeg') {
    context.fillStyle = request.background
    context.fillRect(0, 0, request.width, request.height)
  }
  context.drawImage(image, 0, 0, request.width, request.height)
}

export function assertEncodedBlob(blob: Blob | null | undefined, mimeType: ImageCompressionMimeType): Blob {
  if (!blob?.size) throw new ProcessingError('processing-failed', 'Unable to compress this image.')
  if (blob.type !== mimeType) throw new ProcessingError('unsupported-format', 'The selected output format is not supported by this browser.')
  return blob
}
