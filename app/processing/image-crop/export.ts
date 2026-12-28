import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { MAX_CROP_DIMENSION, MAX_CROP_PIXELS } from './constraints'
import { outputCrop, type CropBounds, type CropRect } from './geometry'

export { MAX_CROP_DIMENSION, MAX_CROP_PIXELS } from './constraints'

export function assertCropSourceSize(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new ProcessingError('invalid-input', 'Unable to read this image.')
  }
  if (width > MAX_CROP_DIMENSION || height > MAX_CROP_DIMENSION || width * height > MAX_CROP_PIXELS) {
    throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
  }
}

function encode(canvas: HTMLCanvasElement, mimeType: ImageCompressionMimeType, quality: number, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  const ratio = mimeType === 'image/png' ? undefined : Math.min(1, Math.max(0.01, quality / 100))
  return new Promise<Blob>((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      if (cause) reject(cause)
      else if (!blob?.size) reject(new ProcessingError('processing-failed', 'Unable to encode this image. Try smaller dimensions.'))
      else if (blob.type !== mimeType) reject(new ProcessingError('unsupported-format', 'The selected output format is not supported by this browser.'))
      else resolve(blob)
    }
    const aborted = () => finish(null, new ProcessingError('cancelled', 'Processing cancelled'))
    const timer = setTimeout(() => finish(null, new ProcessingError('processing-failed', 'Image encoding timed out.')), 30_000)
    signal?.addEventListener('abort', aborted, { once: true })
    try { canvas.toBlob(blob => finish(blob), mimeType, ratio) }
    catch (cause) { finish(null, cause) }
  })
}

export async function renderCropImage(
  image: CanvasImageSource,
  rect: CropRect,
  bounds: CropBounds,
  mimeType: ImageCompressionMimeType,
  quality: number,
  signal?: AbortSignal,
) {
  throwIfProcessingAborted(signal)
  const crop = outputCrop(rect, bounds)
  if (crop.x < 0 || crop.y < 0 || crop.width < 1 || crop.height < 1 || crop.x + crop.width > bounds.width || crop.y + crop.height > bounds.height) {
    throw new ProcessingError('invalid-input', 'The crop area is invalid.')
  }
  assertCropSourceSize(crop.width, crop.height)
  const canvas = document.createElement('canvas')
  try {
    canvas.width = crop.width
    canvas.height = crop.height
    const context = canvas.getContext('2d')
    if (!context) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
    if (mimeType === 'image/jpeg') {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, crop.width, crop.height)
    }
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height)
    throwIfProcessingAborted(signal)
    const blob = await encode(canvas, mimeType, quality, signal)
    return { blob, width: crop.width, height: crop.height, mimeType }
  }
  finally {
    canvas.width = 0
    canvas.height = 0
  }
}
