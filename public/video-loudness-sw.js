/* Only the canonical loudness pages and their public application assets. */
const PREFIX = 'webify-video-loudness-'
const build = new URL(self.location.href).searchParams.get('build')
const CACHE = PREFIX + build
const PAGE = /^\/(en|zh-cn|zh-tw|ja|es)\/video-tools\/(increase|decrease)-video-volume$/
const WORKER = /^\/_nuxt\/worker-[\w-]+\.js$/
const CORE = '/ffmpeg/0.12.10/ffmpeg-core.'
const META = '/_nuxt/builds/meta/' + build + '.json'
const asset = path => /^\/(?:_nuxt\/[\w.-]+\.(?:m?js|css|webp)|favicon\.webp)$/.test(path)
  || path === META || path === CORE + 'js' || path === CORE + 'wasm.gz'

function allowed(value) {
  try {
    const url = new URL(value, self.location.origin)
    if (url.origin !== self.location.origin || url.search || url.hash || url.username || url.password) return null
    return PAGE.test(url.pathname) || asset(url.pathname) ? url.pathname : null
  }
  catch { return null }
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  if (!build || !/^[\w-]+$/.test(build)) return
  await Promise.all((await caches.keys()).filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  await self.clients.claim()
})()))

async function download(path) {
  const response = await fetch(path, { credentials: 'omit', redirect: 'error' })
  if (response.status !== 200 || response.type !== 'basic') throw new Error('cache-unavailable')
  const type = response.headers.get('content-type') || ''
  if (path.endsWith('.js') && !type.includes('javascript')) throw new Error('invalid-script')
  if (asset(path) && type.includes('text/html')) throw new Error('invalid-asset')
  return response
}

async function prepare(event) {
  const client = await self.clients.get(event.source?.id)
  const page = client && allowed(client.url)
  const urls = event.data.urls
  if (!build || !page || !PAGE.test(page) || !Array.isArray(urls) || urls.length > 2048) return false
  const paths = new Set(urls.map(value => typeof value === 'string' && allowed(value)))
  if (!paths.delete(page) || [...paths].some(path => !path || !asset(path))) return false
  if (!paths.has(META) || !paths.has(CORE + 'js') || !paths.has(CORE + 'wasm.gz') || ![...paths].some(path => WORKER.test(path))) return false

  const html = await download(page)
  const source = await html.clone().text()
  if (!source.includes('buildId:"' + build + '"')) return false
  // Include the document's own preload links even when arriving through SPA navigation.
  for (const match of source.matchAll(/(?:src|href)="(\/_nuxt\/[^"<>]+)"/g)) {
    const path = allowed(match[1])
    if (path) paths.add(path)
  }
  const cache = await caches.open(CACHE)
  const queue = [...paths]
  while (queue.length) {
    await Promise.all(queue.splice(0, 6).map(async path => {
      if (!await cache.match(path, { ignoreVary: true })) await cache.put(path, await download(path))
    }))
  }
  const key = new Request(client.url, { headers: { 'x-webify-required': [...paths].join(' ') } })
  await cache.put(key, html)
  return true
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_LOUDNESS') return
  event.waitUntil(prepare(event).catch(() => false).then(ok => event.ports[0]?.postMessage(ok)))
})

self.addEventListener('fetch', event => {
  const path = allowed(event.request.url)
  if (event.request.method !== 'GET' || !path) return
  event.respondWith((async () => {
    try { return await fetch(event.request) }
    catch (error) {
      const client = event.clientId && await self.clients.get(event.clientId)
      if (client && !PAGE.test(path) && !PAGE.test(new URL(client.url).pathname) && !WORKER.test(new URL(client.url).pathname)) throw error
      const cached = await (await caches.open(CACHE)).match(event.request, { ignoreVary: true })
      if (cached) return cached
      throw error
    }
  })())
})
