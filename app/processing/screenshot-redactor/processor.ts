import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { validateCompressionImage } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { toRedactionError } from './messages'
import { assertExportDimensions, paintRedactedImage } from './render'
import type { RedactionRegion, ScreenshotRedactionInput, ScreenshotRedactionResult, ScreenshotRedactionWorkerPayload, ScreenshotRedactionWorkerResult } from './types'
import { OUTPUT_QUALITY } from './types'

function report(context: ProcessorContext, value: number, stage: string, message: string): void {
  context.onProgress?.({ value, stage, message })
}

async function decodeBitmap(file: File, signal?: AbortSignal): Promise<ImageBitmap> {
  throwIfProcessingAborted(signal)
  if (typeof createImageBitmap !== 'function') throw new ProcessingError('processing-failed', 'Unable to export this image.')
  let bitmap: ImageBitmap | undefined
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    throwIfProcessingAborted(signal)
    if (!bitmap.width || !bitmap.height) throw new ProcessingError('invalid-input', 'Unable to read this image.')
    const decoded = bitmap
    bitmap = undefined
    return decoded
  }
  catch (cause) {
    bitmap?.close()
    throwIfProcessingAborted(signal)
    const mapped = toRedactionError(cause)
    if (mapped.message === 'This image is too large for your browser to process.') throw mapped
    throw new ProcessingError('invalid-input', 'Unable to read this image.', { cause })
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, mimeType: ImageCompressionMimeType, signal?: AbortSignal): Promise<Blob> {
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      if (cause) reject(cause)
      else if (!blob?.size) reject(new ProcessingError('processing-failed', 'Unable to export this image.'))
      else if (blob.type !== mimeType) reject(new ProcessingError('processing-failed', 'Unable to export this image.'))
      else resolve(blob)
    }
    const aborted = () => finish(undefined, new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
    const timer = setTimeout(() => finish(undefined, new ProcessingError('processing-failed', 'Unable to export this image.')), 30_000)
    signal?.addEventListener('abort', aborted, { once: true })
    try {
      canvas.toBlob(blob => finish(blob), mimeType, mimeType === 'image/png' ? undefined : OUTPUT_QUALITY)
    }
    catch (cause) { finish(undefined, cause) }
  })
}

async function redactOnMainThread(
  file: File,
  regions: readonly RedactionRegion[],
  mimeType: ImageCompressionMimeType,
  context: ProcessorContext,
): Promise<ScreenshotRedactionResult> {
  const { signal } = context
  report(context, 0.15, 'preparing', 'Preparing image…')
  const bitmap = await decodeBitmap(file, signal)
  let canvas: HTMLCanvasElement | undefined
  try {
    throwIfProcessingAborted(signal)
    assertExportDimensions(bitmap.width, bitmap.height)
    canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const drawing = canvas.getContext('2d', { willReadFrequently: true })
    if (!drawing) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
    report(context, 0.45, 'redacting', 'Applying redactions…')
    paintRedactedImage(drawing, bitmap, bitmap.width, bitmap.height, regions, bitmap.width, bitmap.height, signal)
    throwIfProcessingAborted(signal)
    report(context, 0.8, 'encoding', 'Encoding image…')
    const blob = await encodeCanvas(canvas, mimeType, signal)
    throwIfProcessingAborted(signal)
    report(context, 1, 'done', 'Done')
    return { blob, width: bitmap.width, height: bitmap.height, mimeType }
  }
  finally {
    bitmap.close()
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}

function supportsWorkerExport(): boolean {
  return typeof Worker !== 'undefined'
    && typeof OffscreenCanvas !== 'undefined'
    && typeof OffscreenCanvas.prototype.convertToBlob === 'function'
    && typeof createImageBitmap === 'function'
}

export class ScreenshotRedactionProcessor implements Processor<ScreenshotRedactionInput, ScreenshotRedactionResult> {
  private client?: WorkerClient<ScreenshotRedactionWorkerPayload, ScreenshotRedactionWorkerResult>
  private workerUnavailable = false

  private worker(): WorkerClient<ScreenshotRedactionWorkerPayload, ScreenshotRedactionWorkerResult> | undefined {
    if (this.workerUnavailable || !supportsWorkerExport()) return
    if (!this.client) {
      try {
        this.client = new WorkerClient(new Worker(new URL('./screenshot-redactor.worker.ts', import.meta.url), { type: 'module' }))
      }
      catch {
        this.workerUnavailable = true
        return
      }
    }
    return this.client
  }

  async process(input: ScreenshotRedactionInput, context: ProcessorContext = {}): Promise<ScreenshotRedactionResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    let mimeType: ImageCompressionMimeType | undefined
    try {
      if (!input.regions.length) throw new ProcessingError('invalid-input', 'Unable to export this image.')
      mimeType = await validateCompressionImage(input.file, signal)
      throwIfProcessingAborted(signal)
      const regions = input.regions.map(region => ({ ...region }))
      const client = this.worker()
      if (client) {
        try {
          const output = await client.run({ kind: 'redact', file: input.file, regions, mimeType }, context)
          throwIfProcessingAborted(signal)
          if (output.kind !== 'redacted') throw new ProcessingError('worker-error', 'Unexpected redaction response.')
          return output.result
        }
        catch (cause) {
          throwIfProcessingAborted(signal)
          if (!(cause instanceof ProcessingError) || cause.code !== 'worker-error') throw cause
          this.workerUnavailable = true
          this.dispose()
        }
      }
      throwIfProcessingAborted(signal)
      return await redactOnMainThread(input.file, regions, mimeType, context)
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      throw toRedactionError(cause)
    }
    finally {
      signal?.removeEventListener('abort', onAbort)
    }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
  }
}

