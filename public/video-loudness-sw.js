/* A narrow offline cache for the two local loudness tools. Never caches files, APIs, or analytics. */
const CACHE = 'webify-video-loudness-v1'
const PAGE = /^\/(en|zh-cn|zh-tw|ja|es)\/(increase|decrease)-video-volume\/?$/
const STATIC = /^\/(?:_nuxt\/|ffmpeg\/0\.12\.10\/|favicon\.webp$)/
const workerScripts = new Set()
const own = value => {
  try { const url = new URL(value); return url.origin === self.location.origin ? url : null }
  catch { return null }
}

self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()) })

async function store(url) {
  const response = await fetch(url, { credentials: 'same-origin' })
  if (!response.ok || response.type === 'opaque') throw new Error('cache-unavailable')
  await (await caches.open(CACHE)).put(url, response.clone())
  return response
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_LOUDNESS') return
  event.waitUntil((async () => {
    const client = await self.clients.get(event.source?.id)
    const source = client && own(client.url)
    if (!source || !PAGE.test(source.pathname)) { event.ports[0]?.postMessage(false); return }
    if (!Array.isArray(event.data.urls) || event.data.urls.length > 2048) { event.ports[0]?.postMessage(false); return }
    const urls = event.data.urls
    const settled = await Promise.allSettled(urls.map(async value => {
      if (typeof value !== 'string') return
      const url = own(value)
      if (!url || (!PAGE.test(url.pathname) && !STATIC.test(url.pathname))) return
      // Avoid downloading the large core twice if the engine already cached it.
      const cache = await caches.open(CACHE)
      if (STATIC.test(url.pathname) && await cache.match(url.href, { ignoreVary: true })) return
      await store(url.href)
    }))
    const cache = await caches.open(CACHE)
    const coreReady = await cache.match('/ffmpeg/0.12.10/ffmpeg-core.js', { ignoreVary: true })
      && await cache.match('/ffmpeg/0.12.10/ffmpeg-core.wasm.gz', { ignoreVary: true })
    event.ports[0]?.postMessage(Boolean(coreReady) && settled.every(result => result.status === 'fulfilled'))
  })())
})

self.addEventListener('fetch', event => {
  const url = own(event.request.url)
  if (event.request.method !== 'GET' || !url || (!PAGE.test(url.pathname) && !STATIC.test(url.pathname))) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    // Vite varies modules on Origin. These allowlisted same-origin public
    // resources have one representation, including when warmed by fetch().
    const cached = await cache.match(event.request, { ignoreVary: true })
    const client = event.clientId ? await self.clients.get(event.clientId) : null
    const clientUrl = client && own(client.url)
    // Other tools retain their existing network behavior. Cached dependencies
    // can also be read by the FFmpeg worker belonging to an offline loudness tab.
    const fromTool = clientUrl && (PAGE.test(clientUrl.pathname) || workerScripts.has(clientUrl.href) || await cache.match(clientUrl.href, { ignoreVary: true }))
    const relevant = PAGE.test(url.pathname) || url.pathname.startsWith('/ffmpeg/0.12.10/') || fromTool
    if (!relevant && !cached) return fetch(event.request)
    if (fromTool && event.request.destination === 'worker') workerScripts.add(url.href)
    try {
      const response = await fetch(event.request)
      if (response.ok && response.type !== 'opaque') {
        event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}))
      }
      return response
    }
    catch (error) {
      if (cached) return cached
      throw error
    }
  })())
})
