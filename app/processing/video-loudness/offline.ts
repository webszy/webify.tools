const warming = new Map<string, Promise<boolean>>()

/** Only static application resources and these two public pages enter this cache. */
export function prepareLoudnessOffline(options: { warm?: boolean } = {}): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (options.warm === false) return prepare(false)
  const key = location.pathname
  const pending = warming.get(key)
  if (pending) return pending
  const task = prepare(true).finally(() => { warming.delete(key) })
  warming.set(key, task)
  return task
}

async function prepare(warm: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return false
  try {
    const registration = await navigator.serviceWorker.register('/video-loudness-sw.js', { scope: '/' })
    const worker = registration.active ?? registration.installing ?? registration.waiting
    if (!worker) return false
    if (worker.state !== 'activated') {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => { cleanup(); reject(new Error('offline-timeout')) }, 15_000)
        const changed = () => {
          if (worker.state === 'activated') { cleanup(); resolve() }
          else if (worker.state === 'redundant') { cleanup(); reject(new Error('offline-unavailable')) }
        }
        const cleanup = () => { clearTimeout(timeout); worker.removeEventListener('statechange', changed) }
        worker.addEventListener('statechange', changed)
        changed()
      })
    }
    if (!warm) return true
    const urls = new Set<string>([window.location.href.split(/[?#]/)[0]!, `${location.origin}/favicon.webp`])
    for (const entry of performance.getEntriesByType('resource')) {
      const url = new URL(entry.name, location.origin)
      if (url.origin === location.origin && (url.pathname.startsWith('/_nuxt/') || url.pathname.startsWith('/ffmpeg/'))) urls.add(url.href)
    }
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel()
      const timeout = setTimeout(() => { channel.port1.close(); resolve(false) }, 20_000)
      channel.port1.onmessage = ({ data }) => { clearTimeout(timeout); channel.port1.close(); resolve(data === true) }
      worker.postMessage({ type: 'CACHE_LOUDNESS', urls: [...urls] }, [channel.port2])
    })
  }
  catch { return false }
}
