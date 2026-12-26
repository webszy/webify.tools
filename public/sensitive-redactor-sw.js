/* Only static application resources and empty public tool pages. Never user files or APIs. */
const PREFIX = 'webify-sensitive-redactor-'
const build = new URL(self.location.href).searchParams.get('build')
const CACHE = `${PREFIX}${build && /^[\w-]+$/.test(build) ? build : 'v1'}`
const PAGE = /^\/(en|zh-cn|zh-tw|ja|es)\/privacy-tools\/sensitive-(text|file)-redactor$/
const STATIC = /^\/(?:_nuxt\/[\w.-]+\.(?:m?js|css|webp|json)|favicon\.webp)$/
const META = '/_nuxt/builds/meta/' + build + '.json'
const allowed = value => {
  try {
    const url = new URL(value, self.location.origin)
    return url.origin === self.location.origin && !url.hash && !url.search && !url.username && !url.password
      && (PAGE.test(url.pathname) || STATIC.test(url.pathname) || url.pathname === META) ? url : null
  }
  catch { return null }
}
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Retain one build's application resources instead of accumulating every release.
  await Promise.all((await caches.keys()).filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  await self.clients.claim()
})()))
self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_REDACTION') return
  event.waitUntil((async () => {
    const client = await self.clients.get(event.source?.id)
    if (!build || !client || !allowed(client.url) || !PAGE.test(new URL(client.url).pathname) || !Array.isArray(event.data.urls) || event.data.urls.length > 2048) { event.ports[0]?.postMessage(false); return }
    try {
      const cache = await caches.open(CACHE), seen = new Set()
      const pages = new Map()
      const queue = event.data.urls.map(value => typeof value === 'string' && allowed(value))
      if (queue.some(url => !url) || !queue.some(url => /^\/_nuxt\/redaction\.worker-[\w-]+\.js$/.test(url.pathname))
        || !queue.some(url => url.pathname === META)) throw new Error('missing-dependency')
      const directory = new URL('.', client.url).href
      while (queue.length) {
        const batch = queue.splice(0, 4)
        await Promise.all(batch.map(async url => {
          if (seen.has(url.href)) return
          if (seen.size >= 2048) throw new Error('resource-limit')
          seen.add(url.href)
          const response = await fetch(url.href, { credentials: 'omit', redirect: 'error' })
          const type = response.headers.get('content-type') || ''
          if (response.status !== 200 || response.type !== 'basic'
            || (url.pathname.endsWith('.js') && !type.includes('javascript'))
            || (!PAGE.test(url.pathname) && type.includes('text/html'))) throw new Error('cache-unavailable')
          if (PAGE.test(url.pathname)) pages.set(url.href, response.clone())
          else await cache.put(url.href, response.clone())
          if (PAGE.test(url.pathname) || /\.(?:m?js)(?:$|\?)/.test(url.pathname + url.search)) {
            const source = await response.text()
            if (PAGE.test(url.pathname) && !source.includes('buildId:"' + build + '"')) throw new Error('wrong-build')
            const references = PAGE.test(url.pathname)
              ? [...source.matchAll(/(?:src|href)="([^"<>]+)"/g)].map(match => match[1].replaceAll('&amp;', '&'))
              // Vite's lazy import map also lists CSS as plain quoted paths.
              : [...source.matchAll(/["']((?:\.\.?\/|\/_nuxt\/)[^"'\s]+\.(?:m?js|css|json)(?:\?[^"']*)?)["']/g)].map(match => match[1])
            for (const reference of references) {
              const dependency = allowed(new URL(reference, url.href).href)
              if (dependency && !PAGE.test(dependency.pathname) && !seen.has(dependency.href)) queue.push(dependency)
            }
          }
        }))
      }
      if (pages.size !== 2 || !['text', 'file'].every(kind => pages.has(directory + 'sensitive-' + kind + '-redactor'))) throw new Error('missing-page')
      const headers = { 'x-webify-required': [...seen].map(value => new URL(value).pathname).join(' ') }
      for (const [url, response] of pages) await cache.put(new Request(url, { headers }), response)
      event.ports[0]?.postMessage(true)
    }
    catch { event.ports[0]?.postMessage(false) }
  })())
})
self.addEventListener('fetch', event => {
  const url = allowed(event.request.url)
  if (event.request.method !== 'GET' || !url) return
  event.respondWith((async () => {
    try { return await fetch(event.request) }
    catch (error) {
      const cached = await (await caches.open(CACHE)).match(event.request, { ignoreVary: true })
      if (cached) return cached
      throw error
    }
  })())
})
