/** Pinned together. The copy script refuses a different `@ffmpeg/core` version. */
export const FFMPEG_FFMPEG_VERSION = '0.12.15'
export const FFMPEG_UTIL_VERSION = '0.12.2'
export const FFMPEG_CORE_VERSION = '0.12.10'

/**
 * Root-absolute so a locale prefix such as `/ja` cannot change the URL.
 * The version directory is immutable: a new core publishes at a new path.
 */
export const FFMPEG_CORE_BASE = `/ffmpeg/${FFMPEG_CORE_VERSION}`

export function ffmpegCoreUrls(origin: string): { coreURL: string, wasmURL: string } {
  const base = `${origin}${FFMPEG_CORE_BASE}`
  return {
    coreURL: `${base}/ffmpeg-core.js`,
    wasmURL: `${base}/ffmpeg-core.wasm.gz`,
  }
}
