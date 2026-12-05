import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { imageCompressionError, openCompressionImage, validateCompressionImage } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { compressToTarget, resolveOutputMime, type TargetSizeOutput, type TargetSizeRequest } from './compress'
import { assertEncodableDimensions } from './dimensions'
import { assertEncodedBlob, lossyEncoderQuality, paintTarget, type EncodeRequest } from './paint'
import { assertTargetBytes, normalizeBackground, type ParsedTargetSize } from './units'
import type { TargetSizeInput, TargetSizeResult, TargetSizeWorkerPayload } from './types'

function withTime(output: TargetSizeOutput, started: number): TargetSizeResult {
  return { ...output, processingTimeMs: Math.max(0, Math.round(performance.now() - started)) }
}

function targetFromBytes(bytes: number): ParsedTargetSize {
  return { bytes, amount: bytes / 1000, unit: 'kb', token: 'target' }
}

function requestFrom(input: TargetSizeInput): TargetSizeRequest {
  return {
    target: targetFromBytes(input.targetBytes),
    outputFormat: input.outputFormat,
    allowResize: input.allowResize,
    background: normalizeBackground(input.background),
  }
}

function encodeElement(image: CanvasImageSource, request: EncodeRequest, signal?: AbortSignal): Promise<Blob> {
  throwIfProcessingAborted(signal)
  const canvas = document.createElement('canvas')
  canvas.width = request.width
  canvas.height = request.height
  const context = canvas.getContext('2d')
  if (!context) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
  paintTarget(context, image, request)
  const quality = request.mimeType === 'image/png' || request.quality == null ? undefined : lossyEncoderQuality(request.quality)
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      canvas.width = 0
      canvas.height = 0
      if (cause) reject(cause)
      else {
        try { resolve(assertEncodedBlob(blob, request.mimeType)) }
        catch (error) { reject(error) }
      }
    }
    const aborted = () => finish(undefined, new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
    const timer = setTimeout(() => finish(undefined, new ProcessingError('processing-failed', 'Unable to compress this image.')), 30_000)
    signal?.addEventListener('abort', aborted, { once: true })
    try { canvas.toBlob(blob => finish(blob), request.mimeType, quality) }
    catch (cause) { finish(undefined, imageCompressionError(cause)) }
  })
}

async function readDimensions(file: File, signal?: AbortSignal) {
  const source = await openCompressionImage(file, signal)
  try {
    throwIfProcessingAborted(signal)
    assertEncodableDimensions(source.width, source.height)
    return { width: source.width, height: source.height }
  }
  finally { source.dispose() }
}

export class TargetSizeProcessor implements Processor<TargetSizeInput, TargetSizeResult> {
  private client?: WorkerClient<TargetSizeWorkerPayload, TargetSizeOutput>

  private worker(): WorkerClient<TargetSizeWorkerPayload, TargetSizeOutput> | undefined {
    if (!this.client && typeof Worker !== 'undefined') {
      try {
        this.client = new WorkerClient(new Worker(new URL('./target-size.worker.ts', import.meta.url), { type: 'module' }))
      }
      catch { return }
    }
    return this.client
  }

  async process(input: TargetSizeInput, context: ProcessorContext = {}): Promise<TargetSizeResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    const started = performance.now()
    let mimeType: ImageCompressionMimeType | undefined
    try {
      assertTargetBytes(input.targetBytes)
      mimeType = await validateCompressionImage(input.file, signal)
      throwIfProcessingAborted(signal)
      const request = requestFrom(input)
      context.onProgress?.({ value: 0.02, stage: 'preparing' })
      if (input.file.size <= input.targetBytes && resolveOutputMime(mimeType, input.outputFormat) === mimeType) {
        const size = await readDimensions(input.file, signal)
        const output = await compressToTarget({ blob: input.file, mimeType, ...size }, request, {
          signal,
          onProgress: context.onProgress,
          encode: async () => { throw new ProcessingError('processing-failed', 'Unable to compress this image.') },
          optimizePng: async () => { throw new ProcessingError('processing-failed', 'Unable to compress this PNG.') },
        })
        return withTime(output, started)
      }
      await readDimensions(input.file, signal)
      const client = this.worker()
      if (client) {
        try {
          const output = await client.run({
            file: input.file,
            mimeType,
            targetBytes: input.targetBytes,
            outputFormat: input.outputFormat,
            allowResize: input.allowResize,
            background: request.background,
          }, context)
          throwIfProcessingAborted(signal)
          if (output.outputSize <= 0 || output.blob.size !== output.outputSize) {
            throw new ProcessingError('worker-error', 'Unexpected compression response.')
          }
          return withTime(output, started)
        }
        catch (cause) {
          throwIfProcessingAborted(signal)
          if (!(cause instanceof ProcessingError) || cause.code !== 'worker-error') throw cause
          this.dispose()
        }
      }
      throwIfProcessingAborted(signal)
      return withTime(await this.compressOnMainThread(input.file, mimeType, request, context), started)
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      const message = mimeType === 'image/png' && input.outputFormat !== 'image/jpeg' && input.outputFormat !== 'image/webp'
        ? 'Unable to compress this PNG.'
        : 'Unable to compress this image.'
      throw imageCompressionError(cause, message)
    }
    finally { signal?.removeEventListener('abort', onAbort) }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
  }

  private async compressOnMainThread(file: File, mimeType: ImageCompressionMimeType, request: TargetSizeRequest, context: ProcessorContext): Promise<TargetSizeOutput> {
    const source = await openCompressionImage(file, context.signal)
    try {
      assertEncodableDimensions(source.width, source.height)
      return await compressToTarget({ blob: file, mimeType, width: source.width, height: source.height }, request, {
        signal: context.signal,
        onProgress: context.onProgress,
        encode: request => encodeElement(source.image, request, context.signal),
        optimizePng: async (bytes, width, height) => {
          const { optimizeStillPng } = await import('./png-optimize')
          return optimizeStillPng(bytes, width, height)
        },
      })
    }
    finally { source.dispose() }
  }
}
