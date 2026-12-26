// Informational only. Measure the already-built Worker, never a remote URL.
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { withLocalWorker } from './lib/local-worker.mjs'
import { closeBrowser, openTestPage } from './lib/local-e2e.mjs'

function inventory(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map((entry) => {
    const path = join(entry.parentPath, entry.name)
    const bytes = readFileSync(path)
    const compressed = path.endsWith('.gz')
    return {
      file: path.slice(directory.length + 1),
      disk: bytes.length,
      raw: compressed ? gunzipSync(bytes).length : bytes.length,
      gzip: compressed ? bytes.length : gzipSync(bytes).length,
    }
  }).sort((a, b) => b.disk - a.disk)
}

function total(files) {
  const sum = key => files.reduce((acc, file) => acc + file[key], 0)
  return { count: files.length, disk: sum('disk'), raw: sum('raw'), gzip: sum('gzip') }
}

const assets = inventory('.output/public')
const server = inventory('.output/server')
const js = assets.filter(({ file }) => /\.m?js$/.test(file))
const workers = js.filter(({ file }) => /worker|[.-]sw\.js$/i.test(file))
const wasm = assets.filter(({ file }) => /\.wasm(?:\.gz)?$/.test(file))
const totals = { assets: total(assets), js: total(js), wasm: total(wasm), workers: total(workers), server: total(server) }
const pages = []
await withLocalWorker(async (origin) => {
  for (const route of ['/', '/en/image-tools/compress-image', '/en/privacy-tools/document-metadata-remover', '/en/video-tools/increase-video-volume']) {
    const { page, browser } = await openTestPage(origin, { viewport: { width: 1440, height: 960 } })
    try {
      for (const visit of ['cold', 'repeat']) {
        const response = await page.goto(origin + route, { waitUntil: 'networkidle' })
        assert.equal(response.status(), 200, route)
        assert.equal(new URL(page.url()).pathname, route)
        const resources = await page.evaluate(() => ['navigation', 'resource'].flatMap(type => performance.getEntriesByType(type)
          .filter(entry => new URL(entry.name).origin === location.origin)
          .map(entry => ({ file: new URL(entry.name).pathname.slice(1), transfer: entry.transferSize, decoded: entry.decodedBodySize }))))
        const loaded = files => files.filter(asset => resources.some(resource => resource.file === asset.file))
        const record = {
          route, visit, transfer: resources.reduce((n, item) => n + item.transfer, 0),
          js: total(loaded(js)), workers: total(loaded(workers)), wasm: total(loaded(wasm)), resources,
        }
        pages.push(record)
        console.log(route, visit, record.transfer, record.js)
      }
    }
    finally { await closeBrowser(browser) }
  }
})
const metadata = JSON.parse(readFileSync('.output/public/build-info.json', 'utf8'))
const report = { metadata, totals, pages, assets, server }
mkdirSync('.cache', { recursive: true })
writeFileSync('.cache/build-size.json', JSON.stringify(report, null, 2) + '\n')
console.log('Build size in bytes', totals)
