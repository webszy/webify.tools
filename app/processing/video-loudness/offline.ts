import { offlineAvailable, offlineController, requestCache } from '../offline-controller'
import { ffmpegCoreUrls } from '../video-mute/assets'

const warming = new Map<string, Promise<boolean>>()

export function prepareLoudnessOffline(build: string, warm = true): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (!warm || !navigator.onLine) return prepare(build, false)
  const key = location.pathname
  const pending = warming.get(key)
  if (pending) return pending
  const task = prepare(build, true).finally(() => { warming.delete(key) })
  warming.set(key, task)
  return task
}

async function prepare(build: string, warm: boolean): Promise<boolean> {
  try {
    if (!navigator.onLine) return offlineAvailable('video-loudness', build)
    const worker = await offlineController('video-loudness', build, '/')
    if (!worker) return false
    if (!warm || await offlineAvailable('video-loudness', build)) return true
    const { coreURL, wasmURL } = ffmpegCoreUrls(location.origin)
    const urls = new Set([location.origin + location.pathname, coreURL, wasmURL,
      location.origin + '/favicon.webp', location.origin + '/_nuxt/builds/meta/' + build + '.json'])
    // Include lazy engine chunks and the FFmpeg worker loaded during analysis.
    for (const entry of performance.getEntriesByType('resource')) {
      const url = new URL(entry.name, location.origin)
      if (url.origin === location.origin && /^\/_nuxt\/[\w.-]+\.(?:m?js|css|webp)$/.test(url.pathname) && !url.search && !url.hash) urls.add(url.href)
    }
    return await requestCache(worker, 'CACHE_LOUDNESS', urls, 20_000)
  }
  catch { return false }
}
