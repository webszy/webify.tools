import { offlineAvailable, offlineController, requestCache } from '../offline-controller'
import { createRedactionWorker } from './worker'
import { WorkerClient } from '../worker-client'
import type { RedactionTask, RedactionResult } from './jobs'

/** Explicit opt-in: only code, styles, icons and empty public pages enter CacheStorage. */
export async function prepareRedactionOffline(buildId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !window.isSecureContext || !('serviceWorker' in navigator)) return false
  let client: WorkerClient<RedactionTask, RedactionResult> | undefined
  let workerTimeout: ReturnType<typeof setTimeout> | undefined
  try {
    const language = location.pathname.split('/')[1]
    const worker = await offlineController('sensitive-redactor', buildId, '/' + language + '/privacy-tools/')
    if (!worker) return false
    client = new WorkerClient(createRedactionWorker())
    workerTimeout = setTimeout(() => client?.dispose(), 30_000)
    // Both editor pages are cached below, so both processing paths must be warm
    // even when offline preparation starts on the text editor.
    const ready = await client.run({ kind: 'warm', files: true })
    if (ready.kind !== 'warm') return false
    const urls = new Set(ready.resources)
    for (const entry of performance.getEntriesByType('resource')) {
      const url = new URL(entry.name)
      if (url.origin === location.origin && /^\/_nuxt\/[\w.-]+\.(?:m?js|css|webp)$/.test(url.pathname) && !url.search && !url.hash) urls.add(url.href)
    }
    for (const kind of ['text', 'file']) urls.add(`${location.origin}/${language}/privacy-tools/sensitive-${kind}-redactor`)
    urls.add(`${location.origin}/favicon.webp`)
    urls.add(location.origin + '/_nuxt/builds/meta/' + buildId + '.json')
    return await requestCache(worker, 'CACHE_REDACTION', urls, 45_000) && await offlineAvailable('sensitive-redactor', buildId)
  }
  catch { return false }
  finally { clearTimeout(workerTimeout); client?.dispose() }
}
