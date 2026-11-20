import { ProcessingError } from '../errors'
import { PngError } from '../png/errors'
import { inspectPng } from '../png/inspect'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { serializeProcessingError } from '../worker-protocol'
import { exceedsPixelBudget, MAX_SPRITE_BYTES, normalDefaults, type NormalOptions, type SpriteSize } from './settings'

export type SpriteJob = { file: File, options?: NormalOptions }
export type SpriteReply =
  | { type: 'source', size: SpriteSize }
  | { type: 'map', normal: Uint8Array<ArrayBuffer>, color?: Uint8Array<ArrayBuffer>, metadata?: string }

interface WasmResult {
  normal_png: Uint8Array<ArrayBuffer>
  color_png: Uint8Array<ArrayBuffer>
  metadata: string
  free: () => void
}

interface SpriteWasm {
  default: () => Promise<unknown>
  generate_normal_map: (bytes: Uint8Array, options: string) => WasmResult
}

let modulePromise: Promise<SpriteWasm> | undefined
// A worker belongs to one selected file and is disposed on removal/replacement.
let source: { bytes: Uint8Array, size: SpriteSize } | undefined

function loadWasm() {
  modulePromise ??= (async () => {
    try {
      const url = new URL('/wasm/sprite-normals/d14b067/spritefusion_sprite_normals.js', self.location.origin).href
      const module = await import(/* @vite-ignore */ url) as SpriteWasm
      await module.default()
      return module
    }
    catch {
      modulePromise = undefined
      throw new ProcessingError('worker-error', 'wasmUnavailable')
    }
  })()
  return modulePromise
}

async function readSource(file: File) {
  if (file.size > MAX_SPRITE_BYTES) throw new ProcessingError('invalid-input', 'fileTooLarge')
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const { width, height, isAnimated } = inspectPng(bytes)
    if (isAnimated) throw new ProcessingError('unsupported-format', 'animated')
    const size = { width, height }
    if (exceedsPixelBudget(size, normalDefaults.smoothing)) {
      throw new ProcessingError('invalid-input', 'pixelLimit')
    }
    return { bytes, size }
  }
  catch (cause) {
    if (cause instanceof ProcessingError) throw cause
    throw new ProcessingError('invalid-input', cause instanceof PngError && cause.code === 'invalid-signature' ? 'staticPng' : 'invalidPng')
  }
}

async function run({ file, options }: SpriteJob): Promise<SpriteReply> {
  source ??= await readSource(file)
  if (!options) return { type: 'source', size: source.size }
  if (exceedsPixelBudget(source.size, options.smoothing)) throw new ProcessingError('invalid-input', 'pixelLimit')
  const wasm = await loadWasm()
  try {
    const result = wasm.generate_normal_map(source.bytes, JSON.stringify(options))
    try {
      const normal = result.normal_png
      return options.frame_width
        ? { type: 'map', normal, color: result.color_png, metadata: result.metadata }
        : { type: 'map', normal }
    }
    finally {
      result.free()
    }
  }
  catch (cause) {
    const message = typeof cause === 'string' && cause.startsWith('image decode/encode failed:') ? 'invalidPng' : 'generationFailed'
    throw new ProcessingError('processing-failed', message)
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<SpriteJob>>) => {
  const request = event.data
  if (request.type !== 'process') return
  try {
    const result = await run(request.payload)
    const transfer = result.type === 'map' ? [result.normal.buffer] : []
    if (result.type === 'map' && result.color) transfer.push(result.color.buffer)
    self.postMessage({ type: 'result', jobId: request.jobId, result } satisfies WorkerResponse<SpriteReply>, { transfer })
  }
  catch (cause) {
    self.postMessage({ type: 'error', jobId: request.jobId, error: serializeProcessingError(cause) } satisfies WorkerResponse)
  }
})
