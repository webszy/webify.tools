import assert from 'node:assert/strict'
import { link, lstat, mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { chromeOptions, closeBrowser, localOrigin } from '../lib/local-e2e.mjs'
import { registration } from '../../app/agent/registry.ts'
import { tools } from '../../app/data/tools.ts'

export const origin = localOrigin(undefined, '43138')
assert.equal(new URL(origin).hostname, '127.0.0.1', 'The isolated session requires IPv4 loopback')
const compression = tools.find(tool => tool.id === 'compress-image')
export const toolPath = `/en${compression.url}`
const marker = 'MCP_SYNTH_'
const maxBytes = 2 * 1024 * 1024
const maxPixels = 1024 * 1024
export const labLimits = Object.freeze({ bytes: maxBytes, pixels: maxPixels, outputBytes: maxBytes, time: 120_000 })
const extensions = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }

async function generateImages(blank, directory) {
  const files = {}
  for (const [key, mime, width, height, quality] of [
    ['normal', 'image/jpeg', 320, 192, 1],
    ['optimized', 'image/jpeg', 320, 192, 0.02],
    ['replacement', 'image/webp', 288, 176, 0.99],
    ['lossless', 'image/png', 256, 160],
    ['broken', 'image/jpeg', 0, 0],
  ]) {
    const data = key === 'broken' ? Buffer.from('Invalid synthetic JPEG') : Buffer.from(await blank.evaluate(({ mime, width, height, quality }) => {
      const canvas = new OffscreenCanvas(width, height)
      const drawing = canvas.getContext('2d')
      const pixels = drawing.createImageData(width, height)
      for (let index = 0; index < pixels.data.length; index += 4) {
        const column = index / 4 % width
        const row = Math.floor(index / 4 / width)
        pixels.data[index] = (column * 23 + row * 7) % 253
        pixels.data[index + 1] = (column * 5 + row * 31) % 251
        pixels.data[index + 2] = (column ^ row) % 239
        pixels.data[index + 3] = mime === 'image/png' && column < 32 ? 128 : 255
      }
      drawing.putImageData(pixels, 0, 0)
      return canvas.convertToBlob({ type: mime, quality }).then(async blob => Array.from(new Uint8Array(await blob.arrayBuffer())))
    }, { mime, width, height, quality }))
    assert.ok(data.length > 0 && data.length <= maxBytes && width * height <= maxPixels)
    const stem = marker + (key === 'normal' ? 'long-name-'.repeat(8) : '') + key
    const name = `${stem}.${extensions[mime]}`
    const path = join(directory, name)
    await writeFile(path, data, { flag: 'wx', mode: 0o400 })
    files[key] = { name, path, data, width, height, mime, compressed: `${stem}-compressed.${extensions[mime]}` }
  }
  return files
}

async function verifyBytes(blank, file, data, outcome) {
  const signature = data.subarray(0, 12).toString('hex')
  const mime = signature.startsWith('ffd8ff') ? 'image/jpeg'
    : signature.startsWith('89504e470d0a1a0a') ? 'image/png'
      : /^52494646.{8}57454250$/.test(signature) ? 'image/webp' : null
  assert.equal(mime, file.mime)
  assert.ok(outcome === 'unchanged' ? data.equals(file.data) : outcome === 'compressed' && data.length < file.data.length)
  const decoded = await blank.evaluate(async ({ candidate, source, mime, pixelsLimit }) => {
    async function decode(encoded) {
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }))
      const { width, height } = bitmap
      try {
        if (width * height > pixelsLimit) throw new Error('Unexpected decoded dimensions')
        if (!source) return { width, height }
        const drawing = new OffscreenCanvas(width, height).getContext('2d')
        drawing.drawImage(bitmap, 0, 0)
        return { width, height, pixels: drawing.getImageData(0, 0, width, height).data }
      }
      finally { bitmap.close() }
    }
    const { width, height, pixels } = await decode(candidate)
    const original = source ? (await decode(source)).pixels : null
    return { width, height, pixelsMatch: original ? pixels.every((value, index) => value === original[index]) : null }
  }, { candidate: data.toString('base64'), source: mime === 'image/png' ? file.data.toString('base64') : null, mime, pixelsLimit: file.width * file.height })
  assert.deepEqual(decoded, { width: file.width, height: file.height, pixelsMatch: mime === 'image/png' ? true : null })
  return { mime, ...decoded }
}

async function preserved(file) {
  const info = await lstat(file.path)
  return info.isFile() && info.nlink === 1 && await realpath(file.path) === file.path && (await readFile(file.path)).equals(file.data)
}

export async function checkVideoIsolation(page) {
  const state = await page.evaluate(async () => ({
    controlled: Boolean(navigator.serviceWorker.controller),
    registrations: (await navigator.serviceWorker.getRegistrations()).length,
    storageAttempts: window.__videoStorageAttempts,
    caches: (await caches.keys()).length,
  }))
  assert.ok(!state.controlled && !state.registrations, 'Existing service worker requires a new context')
  assert.deepEqual(state, { controlled: false, registrations: 0, storageAttempts: 0, caches: 0 })
  return state
}

export async function createLab({ reuseBuildAssets = false } = {}) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'webify-compression-'))
  const inputs = join(root, 'inputs')
  let browser
  async function closeLab() {
    try { if (browser) await closeBrowser(browser) }
    finally { await rm(root, { recursive: true, force: true }) }
  }
  try {
    await mkdir(inputs, { mode: 0o700 })
    const options = chromeOptions()
    browser = await chromium.launch({
      ...options, chromiumSandbox: true,
      args: [
        ...options.args.filter(arg => !/^--(?:host-resolver-rules|proxy-bypass-list|proxy-server)=/.test(arg)),
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1',
      ],
    })
    const offline = await browser.newContext({ offline: true, serviceWorkers: 'block' })
    const blank = await offline.newPage()
    const files = await generateImages(blank, inputs)
    // The two full-site matrices create hundreds of isolated contexts. Keep
    // only public, immutable Nuxt bundles in the test process for this run.
    const bundles = new Map()
    // All contexts share one loopback Worker and Playwright's HTTP agent.
    // Cap the whole lab, including simultaneous locale checks.
    const waiting = []
    let available = 4
    async function session({ width = 1440, height = 960, deviceScaleFactor = 1, holdWorker = false, acceptDownloads = true, tool, agent = false, mockAnalytics = false, expectedPage, assets } = {}) {
      assert.ok(!agent || ((!tool || registration(tool.id)) && !mockAnalytics), 'Agent audit requires a registered tool without a mock tag')
      const output = await mkdtemp(join(root, 'output-'))
      const sandboxPreview = tool?.id === 'markdown-to-html'
      const auditVideo = agent && ['9', '10'].includes(registration(tool?.id)?.schemaVersion)
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce', acceptDownloads,
        ...(!sandboxPreview && !auditVideo && { serviceWorkers: 'block' }),
      })
      if (auditVideo) {
        // Fresh non-persistent profile. Count attempts even if the app catches
        // a denied registration or only reads an existing offline cache.
        await context.addInitScript(() => {
          let attempts = 0
          Object.defineProperty(window, '__videoStorageAttempts', { get: () => attempts })
          for (const [api, names] of [[ServiceWorkerContainer, ['register']], [CacheStorage, ['has', 'open', 'delete', 'match']]]) {
            for (const name of names) {
              Object.defineProperty(api.prototype, name, {
                value: async () => { attempts++; throw new Error('Offline storage denied') },
                writable: false, configurable: false,
              })
            }
          }
        })
      }
      if (sandboxPreview) {
        // Playwright's default blocker reads navigator.serviceWorker in every
        // frame, which throws for an opaque sandbox. Block the registration
        // method before page scripts without reading that protected property.
        await context.addInitScript(() => {
          if (typeof ServiceWorkerContainer !== 'undefined') {
            Object.defineProperty(ServiceWorkerContainer.prototype, 'register', {
              value: async () => { throw new Error('Service Worker registration denied') },
              writable: false, configurable: false,
            })
          }
        })
      }
      const network = {
        local: 0, pixelBlocked: 0, popularityBlocked: 0, analyticsBlocked: 0, analyticsMocked: 0, socketBlocked: 0, adsBlocked: 0,
        rejected: 0, markerHits: 0, errors: 0, workerRequests: 0, wasmRequests: 0, uploads: 0, viteClient: false, httpAttempts: 0,
      }
      context.on('serviceworker', () => { network.rejected++ })
      // Count attempts independently of the route handlers, including aborted requests.
      context.on('request', request => {
        if (/^https?:/.test(request.url())) network.httpAttempts++
      })
      const workerGate = Promise.withResolvers()
      const started = Promise.withResolvers()
      const preloads = []
      let armed = Boolean(tool)
      let navigated = false
      await context.routeWebSocket('**/*', socket => {
        network.socketBlocked++
        const url = new URL(socket.url())
        if (url.hostname !== '127.0.0.1' || (agent && (!network.viteClient || !['/', '/_nuxt/'].includes(url.pathname)))) network.rejected++
        if (socket.url().includes(marker)) network.markerHits++
      })
      await context.route('**/*', async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (expectedPage && request.isNavigationRequest()) {
          if (navigated || url.href !== expectedPage || request.frame() !== page.mainFrame()) {
            network.navigationBlocked = true
            network.rejected++
            return route.abort()
          }
          navigated = true
        }
        if (agent && /dock-center\./.test(url.pathname)) network.rejected++
        const tagged = (request.url() + JSON.stringify(request.headers())).includes(marker)
        if (tagged) network.markerHits++
        if (request.method() !== 'GET' || request.postDataBuffer()) {
          network.uploads++
          network.rejected++
          return route.abort()
        }
        if (tagged) {
          network.rejected++
          return route.abort()
        }
        if (url.origin !== origin) {
          if (mockAnalytics && url.href === 'https://www.googletagmanager.com/gtag/js?id=G-WEBIFYTEST') {
            network.analyticsMocked++
            return route.fulfill({ contentType: 'application/javascript', body: '' })
          }
          if (/google-analytics|googletagmanager|cloudflareinsights/.test(url.hostname)) network.analyticsBlocked++
          else if (/doubleclick|googlesyndication|adservice/.test(url.hostname)) network.adsBlocked++
          else network.rejected++
          return route.abort()
        }
        if (url.pathname === `/api/stats/${tool?.id ?? 'compress-image'}` || url.pathname === '/api/tool-stats') {
          if (url.pathname === '/api/tool-stats') network.popularityBlocked++
          else network.pixelBlocked++
          return route.fulfill({ status: 204 })
        }
        if (url.pathname === '/_nuxt/@vite/client') network.viteClient = true
        const localized = url.pathname.match(/^\/(en|zh-cn|zh-tw|ja|es)(\/.+)$/)
        const allowed = request.isNavigationRequest()
          ? localized?.[2] === (tool ?? compression).url && url.search === (agent ? '?mode=agent' : '')
          : /^\/(?:_nuxt\/|_nuxt_icon\/|__nuxt_devtools__\/|favicon\.webp$|site\.webmanifest$|pwa-\d+x\d+\.png$|fonts\/)/.test(url.pathname)
            || (tool && /^\/(?:ffmpeg|models\/face-detector|wasm\/(?:mediapipe|sprite-normals)|vendor\/pngdeer|pdfjs)\//.test(url.pathname))
            || (tool?.id === 'face-blur' && url.pathname === '/face-blur-worker.js')
        // Multi-tool production-build tests also pin exact filenames, with no dynamic query.
        if (!allowed || (assets && !request.isNavigationRequest() && (url.search || !assets.has(url.pathname)))) {
          network.rejected++
          return route.abort()
        }
        if (/\/image-compress\.worker(?:\.ts|-[\w-]+\.js)$/.test(url.pathname)) {
          if (!armed) preloads.push(url.href)
          else {
            network.workerRequests++
            started.resolve()
            if (holdWorker) await workerGate.promise
          }
        }
        if (url.pathname.endsWith('.wasm')) network.wasmRequests++
        const bundle = reuseBuildAssets && !agent && !request.isNavigationRequest()
          && !url.search && !request.headers().range && !request.headers().authorization
          && /^\/_nuxt\/[\w.-]+\.(?:js|css|webp)$/.test(url.pathname)
        if (available > 0) available--
        else await new Promise(resolve => waiting.push(resolve))
        let response
        let replied = false
        try {
          const saved = bundle && bundles.get(url.pathname)
          if (saved) {
            replied = true
            await route.fulfill(saved)
            network.local++
            network.buildAssetHits = (network.buildAssetHits ?? 0) + 1
            return
          }
          // Reuse sockets during a burst of module imports. Ask the server
          // to close the last connections as the queue drains.
          response = await route.fetch({
            headers: { ...request.headers(), connection: waiting.length ? 'keep-alive' : 'close' },
            maxRedirects: 0, maxRetries: 0, timeout: 30_000,
          })
          if (!response.ok()) {
            replied = true
            if (expectedPage && response.status() >= 300 && response.status() < 400) network.navigationBlocked = true
            if (tool && !tagged) console.error(tool.id, response.status(), url.pathname)
            network.errors++
            return await route.abort()
          }
          if (bundle && response.status() === 200) {
            const headers = response.headers()
            const policy = headers['cache-control'] ?? ''
            if (/\bpublic\b/i.test(policy) && /\bimmutable\b/i.test(policy)
              && !/private|no-store|no-cache/i.test(policy) && !headers['set-cookie']
              && (!headers.vary || /^accept-encoding$/i.test(headers.vary))) {
              const body = await response.body()
              const built = await readFile(join('.output/public', url.pathname))
              assert.ok(body.equals(built), 'Worker returned a different Nuxt bundle')
              // Playwright returns decoded bytes and supplies the new length.
              for (const key of ['connection', 'transfer-encoding', 'content-encoding', 'content-length']) delete headers[key]
              bundles.set(url.pathname, { status: 200, headers, body })
            }
          }
          replied = true
          network.local++
          await route.fulfill({ response })
        }
        catch (error) {
          network.errors++
          network.transport = error.message.match(/ECONNRESET|ECONNREFUSED|EADDRNOTAVAIL|EPIPE|ETIMEDOUT|socket hang up|Timeout/)?.[0] ?? 'unknown'
          network.stage = replied ? 'deliver' : 'fetch'
          // A failed fulfill/abort has already consumed the route. Keep the first
          // failure visible to checkNetwork without attempting a second reply.
          if (!replied) {
            try { await route.abort() }
            catch { network.errors++ }
          }
        }
        finally {
          const resume = waiting.shift()
          if (resume) resume()
          else available++
          try { await response?.dispose() }
          catch { network.errors++ }
        }
      })
      const page = await context.newPage()
      const previewChecks = []
      if (expectedPage) {
        context.on('page', () => { network.navigationBlocked = true })
        page.on('framenavigated', frame => {
          if (frame === page.mainFrame() && frame.url() === expectedPage) return
          if (tool?.id !== 'markdown-to-html' || frame.parentFrame() !== page.mainFrame() || frame.url() !== 'about:srcdoc') {
            network.navigationBlocked = true
            return
          }
          // Only the page's existing, opaque preview is permitted. Never navigate
          // to a downloaded file. The request allowlist also applies to frames.
          previewChecks.push(frame.frameElement().then(async element => {
            const isolated = await element.evaluate(node =>
              node.matches('[data-agent-tool="markdown-to-html"] iframe.markdown-preview[srcdoc][sandbox=""][referrerpolicy="no-referrer"]')
              && node.srcdoc.includes("default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"))
            if (!isolated) network.navigationBlocked = true
            else network.sandboxPreviews = (network.sandboxPreviews ?? 0) + 1
            await element.dispose()
          }).catch(() => { network.navigationBlocked = true }))
        })
      }
      page.setDefaultTimeout(15000)
      const downloads = []
      page.on('download', item => downloads.push(item))
      page.on('pageerror', error => {
        if (tool) console.error(tool.id, error.name, error.message.slice(0, 160))
        network.errors++
      })
      page.on('console', message => {
        const text = message.text()
        if (tool?.id === 'svg-animation-presets' && text === "Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed and the 'allow-scripts' permission is not set.") {
          network.sandboxBlocks = (network.sandboxBlocks ?? 0) + 1
          return
        }
        if (tool?.id === 'face-blur' && text === 'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.') {
          network.cpuDelegate = true
          return
        }
        if (network.socketBlocked && (text.startsWith('[vite] failed to connect to websocket.')
          || (text.startsWith('Failed to send error to Vite server:') && text.includes('/_nuxt/@vite/client')))) {
          network.hmrNotices = (network.hmrNotices ?? 0) + 1
          return
        }
        if (message.type() === 'error' || text.includes(marker) || (agent && /hydration.*mismatch/i.test(text))) {
          if (tool) console.error(tool.id, message.type(), message.text().slice(0, 160))
          network.errors++
        }
      })
      function checkNetwork() {
        assert.ok(!network.navigationBlocked)
        assert.equal(network.rejected + network.markerHits + network.errors + network.adsBlocked + network.analyticsBlocked, 0, JSON.stringify(network))
        if (agent) assert.equal(network.pixelBlocked + network.popularityBlocked + network.analyticsMocked, 0, JSON.stringify(network))
      }
      function checkSession() {
        assert.equal(context.pages().length, 1)
        assert.equal(new URL(page.url()).origin, origin)
        checkNetwork()
      }
      async function input(file) {
        checkSession()
        assert.ok(Object.values(files).includes(file) && await preserved(file))
        return file.path
      }
      let closing
      async function bounded(promise, timeoutMs, message) {
        let timer
        try {
          const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs) })
          await Promise.race([promise, timeout])
        }
        finally { clearTimeout(timer) }
      }
      async function shutdown() {
        // A held worker must be released before waiting for its route handler.
        workerGate.resolve()
        try {
          // During early contract rejection hydration may still be issuing requests.
          // Stop the document while its network restrictions are still in place.
          if (expectedPage && !armed) await page.close()
          await bounded(context.unrouteAll({ behavior: 'wait' }), 30_000, 'Network did not drain before shutdown')
        }
        finally { await context.close() }
      }
      function close() { return closing ??= shutdown() }
      async function finish() {
        await Promise.all(previewChecks)
        checkSession()
        await close()
        checkNetwork()
        if (agent) assert.equal(network.httpAttempts, network.local, JSON.stringify(network))
        return { ...network }
      }
      async function armWorker() {
        // The built SSR page preloads the script before the user starts a job.
        armed = true
        const links = await page.locator('link[rel="modulepreload"]').evaluateAll(nodes => nodes.map(link => link.href))
        assert.ok(preloads.length <= 1 && preloads.every(url => links.includes(url)), 'Unexpected Worker request before processing')
        network.workerPreloads = preloads.length
      }
      function waitForWorker() {
        return bounded(started.promise, 15_000, 'Worker request not observed')
      }
      return { mode: agent ? 'agent' : 'normal', page, output, input, downloads, checkSession, network, close, finish, armWorker, waitForWorker, releaseWorker: workerGate.resolve }
    }

    async function receipt(file, status, reason, processingOutcome) {
      assert.ok(Object.values(files).includes(file))
      return {
        toolId: 'compress-image', status, reason, processingOutcome,
        processingCompleted: ['compressed', 'unchanged'].includes(processingOutcome),
        downloadRequested: false, downloadCompleted: false, fileSaved: false, outputVerified: false,
        originalPreserved: await preserved(file), outputCount: 0, originalSizeBytes: file.data.length, outputSizeBytes: null,
      }
    }

    async function save(trial, download, file, outcome, timeoutMs, checkCurrent, limits = labLimits) {
      trial.checkSession()
      const result = await receipt(file, 'failed', 'download_failed', outcome)
      assert.ok(result.processingCompleted && result.originalPreserved)
      assert.ok(download.url().startsWith(`blob:${origin}/`))
      assert.equal(trial.downloads.at(-1), download)
      result.downloadRequested = true
      let timer
      try {
        const expired = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs, 'timeout') })
        const failure = await Promise.race([download.failure(), expired])
        if (failure !== null) return { result: { ...result, reason: failure === 'timeout' ? 'timeout' : 'download_failed' } }
      }
      finally { clearTimeout(timer) }
      result.downloadCompleted = true
      const size = (await lstat(await download.path())).size
      if (size > Math.min(maxBytes, limits.outputBytes)) return { result: { ...result, reason: 'resource_limit' } }
      const expected = outcome === 'unchanged' ? file.name : file.compressed
      assert.equal(download.suggestedFilename(), expected)
      const directory = trial.output
      assert.ok(directory.startsWith(`${root}/output-`) && await realpath(directory) === directory && (await lstat(directory)).isDirectory())
      const target = join(directory, expected)
      const stage = join(await mkdtemp(join(root, 'staging-')), 'download')
      await download.saveAs(stage)
      try {
        const info = await lstat(stage)
        assert.ok(info.isFile() && info.size > 0 && info.size === size)
        const bytes = await readFile(stage)
        let verification
        try { verification = await verifyBytes(blank, file, bytes, outcome) }
        catch {
          return { result: { ...result, status: 'unverified', reason: 'verification_failed', originalPreserved: await preserved(file) } }
        }
        await checkCurrent()
        trial.checkSession()
        try { await link(stage, target) }
        catch (error) {
          if (error.code !== 'EEXIST') throw error
          return { result: { ...result, reason: 'collision', originalPreserved: await preserved(file) } }
        }
        try {
          const disk = await readFile(target)
          result.outputSizeBytes = disk.length
          result.originalPreserved = await preserved(file)
          trial.checkSession()
          result.outputVerified = result.originalPreserved && disk.equals(bytes) && await realpath(target) === target
          if (!result.outputVerified) return { result: { ...result, status: 'unverified', reason: 'verification_failed' } }
          return { result: { ...result, fileSaved: true, status: 'delivered', reason: null, outputCount: 1 }, verification }
        }
        finally {
          // The exclusive link above succeeded. Never remove a pre-existing collision.
          if (!result.outputVerified) await unlink(target)
        }
      }
      finally { await unlink(stage) }
    }
    return { browser, blank, root, files, session, receipt, save, preserved, close: closeLab }
  }
  catch (error) {
    await closeLab()
    throw error
  }
}
