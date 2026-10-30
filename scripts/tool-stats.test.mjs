import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3'
import { getPlatformProxy } from 'wrangler'
import { tools } from '../app/data/tools.ts'
import pixelHandler from '../server/api/stats/[tool].get.ts'
import statsHandler from '../server/api/tool-stats.get.ts'

function api(env) {
  const app = createApp()
  app.use(defineEventHandler((event) => { event.context.cloudflare = { env } }))
  const router = createRouter()
  router.get('/api/stats/:tool', pixelHandler)
  router.get('/api/tool-stats', statsHandler)
  app.use(router)
  const handle = toWebHandler(app)
  return (path, method = 'GET') => handle(new Request(`http://localhost${path}`, { method }))
}

test('pixel and batch stats use the real local D1 binding', async (t) => {
  const platform = await getPlatformProxy({ configPath: 'wrangler.jsonc', persist: false, remoteBindings: false })
  t.after(() => platform.dispose())
  const db = platform.env.DB
  const migration = await readFile(new URL('../drizzle/0001_tool_opens.sql', import.meta.url), 'utf8')
  await db.prepare(migration).run()
  const request = api(platform.env)

  await t.test('empty database returns no invented counts', async () => {
    const response = await request('/api/tool-stats')
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {})
    assert.equal(response.headers.get('cache-control'), 'public, max-age=30, s-maxage=60')
  })

  await t.test('repeated opens atomically increment 0 -> 1 -> 2 -> 3 and return a transparent GIF', async () => {
    for (let count = 1; count <= 3; count++) {
      const response = await request(`/api/stats/compress-image?t=${count}`)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/gif')
      assert.match(response.headers.get('cache-control'), /no-store/)
      assert.equal(response.headers.get('pragma'), 'no-cache')
      const bytes = Buffer.from(await response.arrayBuffer())
      assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a')
      assert.equal(bytes.readUInt16LE(6), 1)
      assert.equal(bytes.readUInt16LE(8), 1)
      assert.notEqual(bytes.indexOf(Buffer.from([0x21, 0xf9, 4, 1])), -1)
      assert.deepEqual(await (await request('/api/tool-stats')).json(), { 'compress-image': count })
    }
  })

  await t.test('concurrent requests do not lose increments; different tools get different rows', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => request(`/api/stats/compress-image?t=parallel${i}`)))
    await request('/api/stats/resize-image?t=other')
    assert.deepEqual(await (await request('/api/tool-stats')).json(), { 'compress-image': 23, 'resize-image': 1 })
  })

  await t.test('invalid, long, localized, and coming-soon IDs never create rows', async () => {
    const rejected = ['random-garbage', ...tools.filter(tool => tool.status === 'coming').map(tool => tool.id), '__proto__', 'x'.repeat(101),
      '%27%3BDELETE%20FROM%20tool_stats%3B--']
    for (const tool of rejected) {
      const response = await request(`/api/stats/${tool}`)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/gif')
    }
    // A localized path or an empty segment can never resolve to a ready tool ID.
    for (const path of ['/api/stats/', '/api/stats/%2Fzh-cn%2Fimage-tools%2Fcompress-image']) {
      await request(path)
    }
    await request('/api/stats/compress-image', 'HEAD')
    assert.deepEqual((await db.prepare('SELECT tool_id, open_count FROM tool_stats ORDER BY tool_id').all()).results,
      [{ tool_id: 'compress-image', open_count: 23 }, { tool_id: 'resize-image', open_count: 1 }])
  })

  await t.test('stats expose only ready tool IDs and counts, never timestamp metadata', async () => {
    const unavailableId = tools.find(tool => tool.status === 'coming')?.id ?? 'unregistered-tool'
    await db.prepare('INSERT INTO tool_stats VALUES (?, ?, ?)').bind(unavailableId, 99, 0).run()
    const counts = await (await request('/api/tool-stats')).json()
    assert.deepEqual(counts, { 'compress-image': 23, 'resize-image': 1 })
    const columns = await db.prepare('PRAGMA table_info(tool_stats)').all()
    assert.deepEqual(columns.results.map(row => row.name), ['tool_id', 'open_count', 'updated_at'])
  })
})

test('unavailable D1 still serves the pixel; stats fail without exposing database errors', async () => {
  const request = api({})
  const pixel = await request('/api/stats/compress-image')
  assert.equal(pixel.status, 200)
  assert.equal(pixel.headers.get('content-type'), 'image/gif')
  const stats = await request('/api/tool-stats')
  assert.equal(stats.status, 503)
  assert.equal(stats.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await stats.json(), {})
})
