import { ProcessingError } from '../errors'
import { inspectPng } from '../image-compression/image'

/** Lossless oxipng pass. Copies the result out of WASM memory before returning it. */
export async function optimizeStillPng(bytes: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const original = inspectPng(bytes)
  if (original.animated) throw new ProcessingError('unsupported-format', 'Animated PNG isn’t supported yet.')
  if (original.width !== width || original.height !== height) {
    throw new ProcessingError('processing-failed', 'Unable to compress this PNG.')
  }
  const optimizer = await import('../image-compression/png/optimizer')
  const codec = await optimizer.preparePngOptimizer()
  const optimized = optimizer.optimizePngBytes(codec, bytes)
  const owned = new Uint8Array(optimized)
  const output = inspectPng(owned)
  if (output.animated || output.width !== width || output.height !== height) {
    throw new ProcessingError('processing-failed', 'Unable to compress this PNG.')
  }
  return owned
}
