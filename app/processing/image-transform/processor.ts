import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { imageCompressionError, openCompressionImage, validateCompressionImage } from '../image-compression/image'
import { ImageCompressionProcessor } from '../image-compression/processor'
import type { ImageCompressionMimeType } from '../image-compression/types'
import type { ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { canvasLimits, transformEncoderQuality } from './constraints'
import type { DecodedHeic } from './heic.worker'
import { removeImageMetadata } from './metadata'

export interface ImageTransformInput {
  kind: 'convert' | 'resize' | 'heic' | 'metadata' | 'png'
  file: File
  mimeType?: ImageCompressionMimeType
  width?: number
  height?: number
}
export interface ImageTransformResult {
  blob: Blob
  width: number
  height: number
  mimeType: ImageCompressionMimeType
}

export function transformFilename(name: string, mimeType: ImageCompressionMimeType, kind: ImageTransformInput['kind']) {
  const safeName = [...name].map(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character).join('')
  const base = safeName.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  const suffix = { convert: 'converted', resize: 'resized', heic: 'converted', metadata: 'cleaned', png: 'optimized' }[kind]
  return `${base}-${suffix}.${{ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mimeType]}`
}

function encode(canvas: HTMLCanvasElement, mimeType: ImageCompressionMimeType, signal?: AbortSignal): Promise<Blob> {
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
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
    try { canvas.toBlob(blob => finish(blob), mimeType, transformEncoderQuality) }
    catch (cause) { finish(null, cause) }
  })
}

export class ImageTransformProcessor {
  private readonly png = new ImageCompressionProcessor()
  private heic?: WorkerClient<ArrayBuffer, DecodedHeic>

  async process(input: ImageTransformInput, context: ProcessorContext = {}): Promise<ImageTransformResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    let source: Awaited<ReturnType<typeof openCompressionImage>> | undefined
    let canvas: HTMLCanvasElement | undefined
    try {
      if (input.kind === 'png') {
        if (await validateCompressionImage(input.file, signal) !== 'image/png') throw new ProcessingError('unsupported-format', 'Choose a static PNG.')
        const result = await this.png.process({ file: input.file }, context)
        // An optimizer can make an already optimized image larger.
        return { ...result, blob: result.blob.size < input.file.size ? result.blob : input.file }
      }
      const originalType = input.kind === 'heic' ? 'image/jpeg' : await validateCompressionImage(input.file, signal)
      const mimeType = input.mimeType ?? originalType
      let decoded: DecodedHeic | undefined
      if (input.kind === 'heic') {
        context.onProgress?.({ value: 0.1, message: 'Decoding HEIC…' })
        if (typeof Worker === 'undefined') throw new ProcessingError('unsupported-format', 'HEIC conversion requires browser Worker support.')
        this.heic ??= new WorkerClient(new Worker(new URL('./heic.worker.ts', import.meta.url), { type: 'module' }))
        const bytes = await input.file.arrayBuffer()
        throwIfProcessingAborted(signal)
        decoded = await this.heic.run(bytes, { signal, transfer: [bytes] })
      }
      else source = await openCompressionImage(input.file, signal)
      throwIfProcessingAborted(signal)
      const width = input.kind === 'resize' ? input.width! : (decoded ?? source)!.width
      const height = input.kind === 'resize' ? input.height! : (decoded ?? source)!.height
      if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) throw new ProcessingError('invalid-input', 'Width and height must be positive integers.')
      if (input.kind === 'metadata') {
        const bytes = await input.file.arrayBuffer()
        throwIfProcessingAborted(signal)
        return { blob: removeImageMetadata(new Uint8Array(bytes), originalType), width, height, mimeType: originalType }
      }
      if (width > canvasLimits.maxDimension || height > canvasLimits.maxDimension || width * height > canvasLimits.maxPixels) {
        throw new ProcessingError('processing-failed', 'This image is too large for your browser to process. Choose smaller dimensions.')
      }
      canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      const drawing = canvas.getContext('2d')
      if (!drawing) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
      if (decoded) {
        drawing.putImageData(new ImageData(decoded.data, decoded.width, decoded.height), 0, 0)
        if (mimeType === 'image/jpeg') {
          drawing.globalCompositeOperation = 'destination-over'
          drawing.fillStyle = '#fff'; drawing.fillRect(0, 0, width, height)
        }
      }
      else {
        // JPEG has no alpha channel: give transparent images a white backdrop.
        if (mimeType === 'image/jpeg') { drawing.fillStyle = '#fff'; drawing.fillRect(0, 0, width, height) }
        drawing.drawImage(source!.image, 0, 0, width, height)
      }
      context.onProgress?.({ value: 0.7, message: 'Encoding image…' })
      const blob = await encode(canvas, mimeType, signal)
      throwIfProcessingAborted(signal)
      return { blob, width, height, mimeType }
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      this.dispose()
      throw imageCompressionError(cause, 'Unable to process this image.')
    }
    finally {
      signal?.removeEventListener('abort', onAbort)
      source?.dispose()
      if (canvas) { canvas.width = 0; canvas.height = 0 }
    }
  }

  dispose() { this.png.dispose(); this.heic?.dispose(); this.heic = undefined }
}
