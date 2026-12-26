import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { test } from 'node:test'
import { closeBrowser, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import { withLocalWorker } from './lib/local-worker.mjs'

test('local suites reject remote origins, credentials and redirects encoded as paths', () => {
  assert.equal(localOrigin('http://localhost:3001/'), 'http://localhost:3001')
  for (const value of ['https://webify.tools', 'http://localhost.example', 'http://u@localhost', 'http://127.0.0.1/a', 'file:///']) {
    assert.throws(() => localOrigin(value))
  }
})

for (const mode of ['success', 'setup failure', 'timeout']) {
  test('local Worker, browser and state released on ' + mode, async () => {
    let browser, address, directory
    const run = withLocalWorker(async (origin, state) => {
      address = origin
      directory = state
      const session = await openTestPage(origin, {}, context => {
        browser = context.browser()
        if (mode === 'setup failure') throw new Error('synthetic setup failure')
      })
      try {
        const response = await session.page.goto(origin + '/robots.txt')
        assert.equal(response.status(), 200)
        if (mode === 'timeout') await session.page.locator('#never-present').waitFor({ timeout: 100 })
      }
      finally { await closeBrowser(browser) }
    })
    if (mode === 'success') await run
    else if (mode === 'timeout') await assert.rejects(run, { name: 'TimeoutError' })
    else await assert.rejects(run, /synthetic setup failure/)
    assert.equal(browser.isConnected(), false)
    assert.equal(browser.contexts().length, 0)
    await assert.rejects(access(directory), { code: 'ENOENT' })
    await assert.rejects(fetch(address, { signal: AbortSignal.timeout(2000) }), error => error.cause?.code === 'ECONNREFUSED')
  })
}

