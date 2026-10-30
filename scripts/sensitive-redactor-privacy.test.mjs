import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp, defineEventHandler, toWebHandler } from 'h3'
import privacy from '../server/middleware/sensitive-redactor-privacy.ts'

test('sensitive page headers suppress transformation without changing other routes', async () => {
  const app = createApp().use(privacy).use(defineEventHandler(() => 'public page'))
  const request = toWebHandler(app)
  for (const path of ['/en/privacy-tools/sensitive-text-redactor', '/zh-cn/privacy-tools/sensitive-file-redactor', '/EN/PRIVACY-TOOLS/SENSITIVE-TEXT-REDACTOR', '/en/privacy-tools/%73ensitive-file-redactor']) {
    const response = await request(new Request(`https://webify.tools${path}`))
    assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  }
  for (const path of ['/en/privacy-tools/screenshot-redactor', '/en/about', '/api/tool-stats', '/en/privacy-tools/sensitive-file-redactor/extra']) {
    const response = await request(new Request(`https://webify.tools${path}`))
    assert.equal(response.headers.get('cache-control'), null)
  }
})
