import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { imageCompressionError, normalizeQuality, openCompressionImage, validateCompressionImage } from './image'
import type { ImageCompressionInput, ImageCompressionMimeType, ImageCompressionResult, ImageCompressionWorkerPayload, ImageCompressionWorkerResult, LossyImageMimeType } from './types'

async function compressOnMainThread(input: ImageCompressionInput, mimeType: LossyImageMimeType, context: ProcessorContext): Promise<ImageCompressionResult> {
  const { signal, onProgress } = context
  onProgress?.({ value: 0.1, stage: 'preparing', message: 'Preparing image…' })
  const source = await openCompressionImage(input.file, signal)
  let canvas: HTMLCanvasElement | undefined
  try {
    throwIfProcessingAborted(signal)
    const surface = document.createElement('canvas')
    canvas = surface
    surface.width = source.width
    surface.height = source.height
    const drawing = surface.getContext('2d')
    if (!drawing) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
    drawing.drawImage(source.image, 0, 0)
    onProgress?.({ value: 0.7, stage: 'compressing', message: 'Compressing image…' })
    throwIfProcessingAborted(signal)
    const blob = await new Promise<Blob>((resolve, reject) => {
      let settled = false
      const finish = (output?: Blob | null, error?: ProcessingError) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', aborted)
        if (error) reject(error)
        else if (output?.size) resolve(output)
        else reject(new ProcessingError('processing-failed', 'This image is too large for your browser to process.'))
      }
      const aborted = () => finish(undefined, new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
      const timer = setTimeout(() => finish(undefined, new ProcessingError('processing-failed', 'Unable to compress this image.')), 30_000)
      signal?.addEventListener('abort', aborted, { once: true })
      try { surface.toBlob(blob => finish(blob), mimeType, normalizeQuality(input.quality)) }
      catch (cause) { finish(undefined, imageCompressionError(cause)) }
    })
    throwIfProcessingAborted(signal)
    if (blob.type !== mimeType) throw new ProcessingError('unsupported-format', mimeType === 'image/webp'
      ? 'WebP compression isn’t supported by this browser.' : 'JPEG compression isn’t supported by this browser.')
    onProgress?.({ value: 1, stage: 'done', message: 'Done' })
    return { blob, originalSize: input.file.size, compressedSize: blob.size, width: source.width, height: source.height, mimeType }
  }
  finally {
    if (canvas) { canvas.width = 0; canvas.height = 0 }
    source.dispose()
  }
}

export class ImageCompressionProcessor implements Processor<ImageCompressionInput, ImageCompressionResult> {
  private client?: WorkerClient<ImageCompressionWorkerPayload, ImageCompressionWorkerResult>
  private readonly encoderSupport = new Map<LossyImageMimeType, boolean>()

  /** One dedicated Worker per selected-image session, lazily created. */
  private worker(): WorkerClient<ImageCompressionWorkerPayload, ImageCompressionWorkerResult> | undefined {
    if (!this.client && typeof Worker !== 'undefined') {
      try {
        this.client = new WorkerClient(new Worker(new URL('./image-compress.worker.ts', import.meta.url), { type: 'module' }))
      }
      catch { return }
    }
    return this.client
  }

  async process(input: ImageCompressionInput, context: ProcessorContext = {}): Promise<ImageCompressionResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    // Termination also interrupts synchronous PNG WASM work. Shared WorkerClient
    // still settles pending jobs and removes its own transport/abort listeners.
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    let mimeType: ImageCompressionMimeType | undefined
    try {
      mimeType = await validateCompressionImage(input.file, signal)
      throwIfProcessingAborted(signal)
      const client = this.worker()
      if (mimeType === 'image/png') {
        if (!client) throw new ProcessingError('unsupported-format', 'PNG compression isn’t supported by this browser.')
        const bytes = await input.file.arrayBuffer()
        throwIfProcessingAborted(signal)
        const output = await client.run({ kind: 'png', bytes, originalSize: input.file.size }, { ...context, transfer: [bytes] })
        throwIfProcessingAborted(signal)
        if (output.kind !== 'compressed') throw new ProcessingError('worker-error', 'Unexpected compression response.')
        return output.result
      }
      if (client) {
        try {
          if (!this.encoderSupport.has(mimeType)) {
            // Probe inside the actual Worker, including the requested encoder.
            const support = await client.run({ kind: 'support', mimeType }, { signal })
            throwIfProcessingAborted(signal)
            if (support.kind !== 'support') throw new ProcessingError('worker-error', 'Unexpected support response.')
            this.encoderSupport.set(mimeType, support.supported)
          }
          if (this.encoderSupport.get(mimeType)) {
            const output = await client.run({ kind: 'compress', file: input.file, mimeType, quality: normalizeQuality(input.quality) }, context)
            throwIfProcessingAborted(signal)
            if (output.kind !== 'compressed') throw new ProcessingError('worker-error', 'Unexpected compression response.')
            return output.result
          }
        }
        catch (cause) {
          throwIfProcessingAborted(signal)
          if (!(cause instanceof ProcessingError) || cause.code !== 'worker-error') throw cause
          this.dispose()
          // A Worker/CSP support failure can use the same-format Canvas fallback.
        }
      }
      throwIfProcessingAborted(signal)
      return await compressOnMainThread(input, mimeType, context)
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      const message = mimeType === 'image/png' ? 'Unable to compress this PNG.' : 'Unable to compress this image.'
      if (cause instanceof ProcessingError && cause.code === 'worker-error') {
        this.dispose()
        throw new ProcessingError('processing-failed', message, { cause })
      }
      throw imageCompressionError(cause, message)
    }
    finally { signal?.removeEventListener('abort', onAbort) }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
    this.encoderSupport.clear()
  }
}
