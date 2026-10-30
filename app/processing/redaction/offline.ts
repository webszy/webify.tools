import { WorkerClient } from '../worker-client'
import type { RedactionTask, RedactionResult } from './jobs'

/** Explicit opt-in: only code, styles, icons and empty public pages enter CacheStorage. */
export async function prepareRedactionOffline(buildId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !window.isSecureContext || !('serviceWorker' in navigator)) return false
  let client: WorkerClient<RedactionTask, RedactionResult> | undefined
  let workerTimeout: ReturnType<typeof setTimeout> | undefined
  try {
    if (!/^[\w-]+$/.test(buildId)) return false
    const registration = await navigator.serviceWorker.register(`/sensitive-redactor-sw.js?build=${encodeURIComponent(buildId)}`, { scope: `/${location.pathname.split('/')[1]}/privacy-tools/` })
    const worker = registration.active ?? registration.installing ?? registration.waiting
    if (!worker) return false
    if (worker.state !== 'activated') await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => { cleanup(); reject(new Error()) }, 15_000)
      const changed = () => { if (worker.state === 'activated') { cleanup(); resolve() }; if (worker.state === 'redundant') { cleanup(); reject(new Error()) } }
      const cleanup = () => { clearTimeout(timeout); worker.removeEventListener('statechange', changed) }
      worker.addEventListener('statechange', changed); changed()
    })
    client = new WorkerClient(new Worker(new URL('./redaction.worker.ts', import.meta.url), { type: 'module' }))
    workerTimeout = setTimeout(() => client?.dispose(), 30_000)
    // Both editor pages are cached below, so both processing paths must be warm
    // even when offline preparation starts on the text editor.
    const ready = await client.run({ kind: 'warm', files: true })
    if (ready.kind !== 'warm') return false
    const urls = new Set<string>([...ready.resources, ...performance.getEntriesByType('resource').map(entry => entry.name)])
    const language = location.pathname.split('/')[1]
    for (const kind of ['text', 'file']) urls.add(`${location.origin}/${language}/privacy-tools/sensitive-${kind}-redactor`)
    urls.add(`${location.origin}/favicon.webp`)
    if (/^[\w-]+$/.test(buildId)) urls.add(`${location.origin}/_nuxt/builds/meta/${buildId}.json`)
    return await new Promise<boolean>(resolve => {
      const channel = new MessageChannel()
      const timeout = setTimeout(() => { channel.port1.close(); resolve(false) }, 45_000)
      channel.port1.onmessage = ({ data }) => { clearTimeout(timeout); channel.port1.close(); resolve(data === true) }
      worker.postMessage({ type: 'CACHE_REDACTION', urls: [...urls] }, [channel.port2])
    })
  }
  catch { return false }
  finally { clearTimeout(workerTimeout); client?.dispose() }
}
