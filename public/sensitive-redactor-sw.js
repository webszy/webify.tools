/* Only static application resources and empty public tool pages. Never user files or APIs. */
const PREFIX = 'webify-sensitive-redactor-'
const build = new URL(self.location.href).searchParams.get('build')
const CACHE = `${PREFIX}${build && /^[\w-]+$/.test(build) ? build : 'v1'}`
const PAGE = /^\/(en|zh-cn|zh-tw|ja|es)\/privacy-tools\/sensitive-(text|file)-redactor\/?$/
const STATIC = /^\/(?:_nuxt\/|favicon\.webp$)/
const allowed = value => {
  try {
    const url = new URL(value, self.location.origin)
    return url.origin === self.location.origin && !url.hash && (PAGE.test(url.pathname) && !url.search || STATIC.test(url.pathname)) ? url : null
  }
  catch { return null }
}
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Retain one build's application resources instead of accumulating every release.
  await Promise.all((await caches.keys()).filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  await self.clients.claim()
})()))
self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_REDACTION') return
  event.waitUntil((async () => {
    const client = await self.clients.get(event.source?.id)
    if (!client || !PAGE.test(new URL(client.url).pathname) || !Array.isArray(event.data.urls) || event.data.urls.length > 2048) { event.ports[0]?.postMessage(false); return }
    try {
      const cache = await caches.open(CACHE), seen = new Set()
      const queue = event.data.urls.filter(value => typeof value === 'string').map(allowed).filter(Boolean)
      while (queue.length) {
        const batch = queue.splice(0, 4)
        await Promise.all(batch.map(async url => {
          if (seen.has(url.href)) return
          if (seen.size >= 2048) throw new Error('resource-limit')
          seen.add(url.href)
          const response = await fetch(url.href, { credentials: 'omit' })
          if (!response.ok || response.type === 'opaque') throw new Error('cache-unavailable')
          await cache.put(url.href, response.clone())
          if (PAGE.test(url.pathname) || /\.(?:m?js)(?:$|\?)/.test(url.pathname + url.search)) {
            const source = await response.text()
            const references = PAGE.test(url.pathname)
              ? [...source.matchAll(/(?:src|href)="([^"<>]+)"/g)].map(match => match[1].replaceAll('&amp;', '&'))
              // Vite's lazy import map also lists CSS as plain quoted paths.
              : [...source.matchAll(/["']((?:\.\.?\/|\/_nuxt\/)[^"'\s]+\.(?:m?js|css|json)(?:\?[^"']*)?)["']/g)].map(match => match[1])
            for (const reference of references) {
              const dependency = allowed(new URL(reference, url.href).href)
              if (dependency && !seen.has(dependency.href)) queue.push(dependency)
            }
          }
        }))
      }
      event.ports[0]?.postMessage(true)
    }
    catch { event.ports[0]?.postMessage(false) }
  })())
})
self.addEventListener('fetch', event => {
  const url = allowed(event.request.url)
  if (event.request.method !== 'GET' || !url) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(event.request, { ignoreVary: true })
    const client = event.clientId ? await self.clients.get(event.clientId) : null
    const fromTool = client && (PAGE.test(new URL(client.url).pathname) || await cache.match(client.url, { ignoreVary: true }))
    if (!PAGE.test(url.pathname) && !fromTool && !cached) return fetch(event.request)
    try {
      const response = await fetch(event.request)
      if (response.ok && response.type !== 'opaque') event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}))
      return response
    }
    catch (error) { if (cached) return cached; throw error }
  })())
})
