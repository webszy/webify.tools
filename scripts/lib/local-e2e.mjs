import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

// Canonical metadata is independent of the server that actually receives requests.
export function localOrigin(value = process.env.WEBIFY_TEST_ORIGIN, fallbackPort = '3001') {
  const port = process.env.WEBIFY_TEST_PORT || fallbackPort
  if (!value) assert.ok(/^\d+$/.test(port) && Number(port) > 0 && Number(port) <= 65535, 'Invalid test port')
  const url = new URL(value || 'http://127.0.0.1:' + port)
  assert.ok(['http:', 'https:'].includes(url.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    && !url.username && !url.password && url.href === url.origin + '/', 'Local E2E requires a loopback origin without path, credentials or query')
  return url.origin
}

export function canonicalOrigin() {
  const url = new URL(process.env.WEBIFY_TEST_CANONICAL || process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000')
  assert.ok(['http:', 'https:'].includes(url.protocol) && url.href === url.origin + '/', 'Expected an absolute canonical origin')
  return url.origin
}

export function evidenceDirectory(name, output) {
  if (output) return resolve(output)
  const root = resolve('.cache/e2e')
  mkdirSync(root, { recursive: true })
  const directory = mkdtempSync(resolve(root, name + '-'))
  console.log('Evidence', directory)
  return directory
}

export function chromeOptions(executablePath = process.env.CHROME_PATH) {
  return {
    ...process.platform === 'darwin'
      ? { executablePath: fileURLToPath(new URL('./chrome-macos.sh', import.meta.url)), env: { ...process.env, CHROME_PATH: executablePath ?? '' } }
      : executablePath ? { executablePath } : { channel: 'chrome' },
    headless: true,
    args: [
      '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-quic',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]',
      '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=localhost;127.0.0.1;[::1]',
    ],
  }
}

export async function closeBrowser(browser) {
  try {
    const closed = await Promise.allSettled(browser.contexts().map(context => context.close()))
    const errors = closed.filter(item => item.status === 'rejected').map(item => item.reason)
    if (errors.length) throw new AggregateError(errors, 'Browser context cleanup failed')
  }
  finally { await browser.close() }
}

export async function openTestPage(origin, options = {}, setup, launch = () => chromium.launch(chromeOptions())) {
  // Never follow a health check redirect to a hosted deployment.
  const response = await fetch(localOrigin(origin) + '/robots.txt', { redirect: 'error', signal: AbortSignal.timeout(10_000) })
  await response.body?.cancel()
  assert.equal(response.status, 200, 'Local server is not ready at ' + origin)
  const browser = await launch()
  try {
    const context = await browser.newContext(options)
    await setup?.(context)
    const page = await context.newPage()
    return { browser, context, page }
  }
  catch (error) {
    await closeBrowser(browser)
    throw error
  }
}
