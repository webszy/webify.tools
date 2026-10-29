import { ffmpegCoreUrls } from './assets'
import { isMuteCancellation, VideoMuteError } from './errors'
import { MANAGED_VIRTUAL_FILES, type ManagedVirtualFile } from './names'
import { wasmBytesFromHostedPayload } from './wasmPayload'

const PROBE_TIMEOUT_MS = 60_000
const EXEC_TIMEOUT_MS = 180_000

export interface EngineProgress {
  (ratio: number): void
}

export interface EngineCall {
  signal?: AbortSignal
  onProgress?: EngineProgress
  /** Local diagnostics only; callers must not forward media logs to telemetry. */
  onLog?: (message: string) => void
}

export interface VideoEngine {
  readonly loaded: boolean
  load(signal?: AbortSignal): Promise<void>
  writeFile(path: ManagedVirtualFile, data: Uint8Array): Promise<void>
  readFile(path: ManagedVirtualFile): Promise<Uint8Array>
  readText(path: ManagedVirtualFile): Promise<string>
  deleteFile(path: ManagedVirtualFile): Promise<void>
  exec(args: readonly string[], options?: EngineCall): Promise<number>
  ffprobe(args: readonly string[], options?: EngineCall): Promise<number>
  listDir(path?: string): Promise<string[]>
  terminate(): void
}

interface FfmpegApi {
  loaded: boolean
  load(config: { coreURL: string, wasmURL: string }, options?: { signal?: AbortSignal }): Promise<boolean>
  on(event: 'progress', callback: (event: { progress: number }) => void): void
  off(event: 'progress', callback: (event: { progress: number }) => void): void
  on(event: 'log', callback: (event: { message: string }) => void): void
  off(event: 'log', callback: (event: { message: string }) => void): void
  exec(args: string[], timeout?: number, options?: { signal?: AbortSignal }): Promise<number>
  ffprobe(args: string[], timeout?: number, options?: { signal?: AbortSignal }): Promise<number>
  writeFile(path: string, data: Uint8Array, options?: { signal?: AbortSignal }): Promise<boolean>
  readFile(path: string, encoding?: string): Promise<Uint8Array | string>
  deleteFile(path: string): Promise<boolean>
  listDir(path: string): Promise<Array<{ name: string }>>
  terminate(): void
}

/**
 * Browser-only wrapper around `@ffmpeg/ffmpeg`'s built-in worker.
 * The core URLs point at this site. Nothing here runs during SSR: `load`
 * is the first point that touches `Worker` or the package.
 */
export function createVideoEngine(): VideoEngine {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined' || typeof window === 'undefined') {
    throw new VideoMuteError('engine-load-failed')
  }
  let ffmpeg: FfmpegApi | undefined
  let terminated = false
  const fail = (error: unknown, fallback: 'engine-load-failed' | 'probe-failed' | 'process-failed'): never => {
    if (terminated || isMuteCancellation(error)) throw new VideoMuteError('cancelled', { cause: error })
    throw new VideoMuteError(fallback, { cause: error })
  }

  return {
    get loaded() {
      return Boolean(ffmpeg?.loaded) && !terminated
    },
    async load(signal) {
      if (terminated) throw new VideoMuteError('cancelled')
      if (ffmpeg?.loaded) return
      try {
        const { FFmpeg } = await import('@ffmpeg/ffmpeg')
        if (terminated || signal?.aborted) throw new VideoMuteError('cancelled')
        ffmpeg = new FFmpeg()
        const urls = ffmpegCoreUrls(window.location.origin)
        const hosted = await fetch(urls.wasmURL, { signal, credentials: 'same-origin' })
        if (!hosted.ok) throw new VideoMuteError('engine-load-failed')
        const wasm = await wasmBytesFromHostedPayload(new Uint8Array(await hosted.arrayBuffer()))
        if (terminated || signal?.aborted) throw new VideoMuteError('cancelled')
        const wasmBuffer = new ArrayBuffer(wasm.byteLength)
        new Uint8Array(wasmBuffer).set(wasm)
        const wasmObjectUrl = URL.createObjectURL(new Blob([wasmBuffer], { type: 'application/wasm' }))
        try {
          await ffmpeg.load({ coreURL: urls.coreURL, wasmURL: wasmObjectUrl }, { signal })
        }
        finally {
          URL.revokeObjectURL(wasmObjectUrl)
        }
        if (terminated || signal?.aborted) throw new VideoMuteError('cancelled')
      }
      catch (error) {
        throw fail(error, 'engine-load-failed')
      }
    },
    async writeFile(path, data) {
      if (!ffmpeg?.loaded) throw new VideoMuteError('engine-load-failed')
      const copy = new Uint8Array(data.byteLength)
      copy.set(data)
      try {
        await ffmpeg.writeFile(path, copy)
      }
      catch (error) {
        throw fail(error, 'process-failed')
      }
    },
    async readFile(path) {
      if (!ffmpeg?.loaded) throw new VideoMuteError('engine-load-failed')
      try {
        const data = await ffmpeg.readFile(path)
        if (typeof data === 'string') return new TextEncoder().encode(data)
        const copy = new Uint8Array(data.byteLength)
        copy.set(data)
        return copy
      }
      catch (error) {
        throw fail(error, 'process-failed')
      }
    },
    async readText(path) {
      if (!ffmpeg?.loaded) throw new VideoMuteError('engine-load-failed')
      try {
        const data = await ffmpeg.readFile(path, 'utf8')
        return typeof data === 'string' ? data : new TextDecoder().decode(data)
      }
      catch (error) {
        throw fail(error, 'process-failed')
      }
    },
    async deleteFile(path) {
      if (!ffmpeg?.loaded) return
      await ffmpeg.deleteFile(path)
    },
    async exec(args, options) {
      if (!ffmpeg?.loaded) throw new VideoMuteError('engine-load-failed')
      const current = ffmpeg
      const onProgress = ({ progress }: { progress: number }) => {
        if (options?.signal?.aborted || terminated) return
        if (typeof progress === 'number' && progress > 0 && progress < 1) options?.onProgress?.(progress)
      }
      const onLog = ({ message }: { message: string }) => {
        if (!options?.signal?.aborted && !terminated) options?.onLog?.(message)
      }
      current.on('progress', onProgress)
      if (options?.onLog) current.on('log', onLog)
      try {
        return await current.exec([...args], EXEC_TIMEOUT_MS, { signal: options?.signal })
      }
      catch (error) {
        throw fail(error, 'process-failed')
      }
      finally {
        current.off('progress', onProgress)
        if (options?.onLog) current.off('log', onLog)
      }
    },
    async ffprobe(args, options) {
      if (!ffmpeg?.loaded) throw new VideoMuteError('engine-load-failed')
      try {
        return await ffmpeg.ffprobe([...args], PROBE_TIMEOUT_MS, { signal: options?.signal })
      }
      catch (error) {
        throw fail(error, 'probe-failed')
      }
    },
    async listDir(path = '/') {
      if (!ffmpeg?.loaded) return []
      const nodes = await ffmpeg.listDir(path)
      return nodes.map(node => node.name)
    },
    terminate() {
      terminated = true
      ffmpeg?.terminate()
      ffmpeg = undefined
    },
  }
}

export async function deleteManagedFiles(engine: VideoEngine): Promise<void> {
  for (const name of MANAGED_VIRTUAL_FILES) {
    try {
      await engine.deleteFile(name)
    }
    catch {
      // A missing virtual file is already clean.
    }
  }
}
