import { inspectPng } from '../png/inspect'
import { ProcessingError } from '../errors'
import { serializeProcessingError, type WorkerRequest, type WorkerResponse } from '../worker-protocol'
import type { PngdeerPayload, PngdeerResult } from './processor'
import { inspectJpeg, validatePngdeerImage } from './validation'

interface Compressed { readonly png: Uint8Array, readonly jpeg: Uint8Array, free(): void }
interface PngdeerModule { default(): Promise<unknown>, compress(input: Uint8Array, target?: number, preview?: number): Compressed, compress_jpeg(input: Uint8Array, target?: number): Compressed }

self.onmessage = async ({ data }: MessageEvent<WorkerRequest<PngdeerPayload>>) => {
  if (data.type !== 'process') return // CPU-bound cancellation is Worker termination by the owner.
  const { jobId, payload } = data
  const send = (message: WorkerResponse<PngdeerResult>) => self.postMessage(message)
  try {
    const input = new Uint8Array(payload.bytes)
    const info = validatePngdeerImage(input)
    send({ type: 'progress', jobId, progress: { value: 0, stage: 'preparing', message: 'loading' } })
    let codec: PngdeerModule
    try {
      const url = new URL('/vendor/pngdeer/e7446d6e/pngdeer_wasm.js', self.location.origin).href
      codec = await import(/* @vite-ignore */ url) as PngdeerModule
      await codec.default()
    }
    catch { throw new ProcessingError('processing-failed', 'init') }
    send({ type: 'progress', jobId, progress: { value: 0, stage: 'processing', message: 'compressing' } })
    // Undefined target and preview select upstream's automatic quality and default preview strategy.
    const compressed = info.mimeType === 'image/jpeg' ? codec.compress_jpeg(input, undefined) : codec.compress(input, undefined, undefined)
    let output: Uint8Array
    try { output = (info.mimeType === 'image/jpeg' ? compressed.jpeg : compressed.png).slice() }
    finally { compressed.free() }
    const outputInfo = info.mimeType === 'image/jpeg' ? inspectJpeg(output) : inspectPng(output)
    if (outputInfo.width !== info.width || outputInfo.height !== info.height) throw new ProcessingError('processing-failed', 'failed')
    const keptOriginal = output.byteLength >= input.byteLength
    const bytes = keptOriginal ? input : output
    const blob = new Blob([new Uint8Array(bytes)], { type: info.mimeType })
    send({ type: 'result', jobId, result: { blob, width: info.width, height: info.height, originalSize: input.byteLength, keptOriginal, mimeType: info.mimeType } })
  }
  catch (cause) {
    const error = cause instanceof ProcessingError ? cause : new ProcessingError('processing-failed', /memory|allocation|unreachable|bounds/i.test(String(cause)) ? 'memory' : 'failed')
    send({ type: 'error', jobId, error: serializeProcessingError(error) })
  }
}
