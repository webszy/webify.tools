import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { openCompressionImage } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { assertImageSize, BLACK_WHITE_PREVIEW_SIDE, convertBlackAndWhitePixels } from './image'
import type { BlackAndWhiteInput, BlackAndWhiteResult } from './image'

async function encode(canvas: HTMLCanvasElement | OffscreenCanvas, mimeType: ImageCompressionMimeType, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  return new Promise<Blob>((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: ProcessingError) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      if (cause) reject(cause)
      else if (!blob?.size) reject(new ProcessingError('processing-failed', 'encode'))
      else if (blob.type !== mimeType) reject(new ProcessingError('unsupported-format', 'unsupported'))
      else resolve(blob)
    }
    const aborted = () => finish(undefined, new ProcessingError('cancelled'))
    const timer = setTimeout(() => finish(undefined, new ProcessingError('processing-failed', 'encode')), 30_000)
    signal?.addEventListener('abort', aborted, { once: true })
    try {
      if ('convertToBlob' in canvas) {
        void canvas.convertToBlob({ type: mimeType, quality: 1 })
          .then(blob => finish(blob), () => finish(undefined, new ProcessingError('processing-failed', 'encode')))
      }
      else canvas.toBlob(blob => finish(blob), mimeType, 1)
    }
    catch { finish(undefined, new ProcessingError('processing-failed', 'encode')) }
  })
}

export async function renderBlackAndWhite(input: BlackAndWhiteInput, worker: boolean, signal?: AbortSignal): Promise<BlackAndWhiteResult> {
  let bitmap: ImageBitmap | undefined
  let source: Awaited<ReturnType<typeof openCompressionImage>> | undefined
  let canvas: OffscreenCanvas | HTMLCanvasElement | undefined
  try {
    throwIfProcessingAborted(signal)
    if (typeof createImageBitmap === 'function') {
      try { bitmap = await createImageBitmap(input.file, { imageOrientation: 'from-image' }) }
      catch { throw new ProcessingError('invalid-input', 'invalid') }
    }
    else if (!worker) source = await openCompressionImage(input.file, signal)
    else throw new ProcessingError('unsupported-format', 'unsupported')
    throwIfProcessingAborted(signal)
    const image = bitmap ?? source!.image
    const sourceWidth = bitmap?.width ?? source!.width
    const sourceHeight = bitmap?.height ?? source!.height
    assertImageSize(sourceWidth, sourceHeight)
    const scale = input.preview ? Math.min(1, BLACK_WHITE_PREVIEW_SIDE / Math.max(sourceWidth, sourceHeight)) : 1
    const width = Math.max(1, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))
    if (worker) {
      if (typeof OffscreenCanvas !== 'function') throw new ProcessingError('unsupported-format', 'unsupported')
      canvas = new OffscreenCanvas(width, height)
    }
    else {
      canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
    }
    const drawing = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!drawing) throw new ProcessingError('processing-failed', 'tooLarge')
    drawing.drawImage(image, 0, 0, width, height)
    bitmap?.close()
    bitmap = undefined
    source?.dispose()
    source = undefined
    const original = input.includeOriginal ? await encode(canvas, 'image/png', signal) : undefined
    // Bound temporary ImageData to about 256K pixels, including in the fallback.
    const rows = Math.max(1, Math.floor(262144 / width))
    for (let y = 0; y < height; y += rows) {
      throwIfProcessingAborted(signal)
      const strip = drawing.getImageData(0, y, width, Math.min(rows, height - y))
      convertBlackAndWhitePixels(strip.data, input.mode, input.threshold)
      drawing.putImageData(strip, 0, y)
      if (!worker) await new Promise(resolve => setTimeout(resolve, 0))
    }
    if (input.mimeType === 'image/jpeg') {
      drawing.globalCompositeOperation = 'destination-over'
      drawing.fillStyle = '#fff'
      drawing.fillRect(0, 0, width, height)
    }
    const blob = await encode(canvas, input.mimeType, signal)
    return { blob, original, width, height, sourceWidth, sourceHeight, mimeType: input.mimeType }
  }
  finally {
    bitmap?.close()
    source?.dispose()
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}
