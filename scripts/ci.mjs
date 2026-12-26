// Run the repository's existing test programs. Each browser suite gets a fresh local D1.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { accessSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { constants } from 'node:os'
import { join } from 'node:path'
import { withLocalWorker } from './lib/local-worker.mjs'

const flags = ['--experimental-transform-types', '--import', './scripts/alias-register.mjs']
const root = '.cache/ci'
const site = JSON.parse(readFileSync('wrangler.jsonc', 'utf8')).vars.NUXT_PUBLIC_SITE_URL
const mode = process.argv[2]
const browserTests = ['scripts/local-e2e.test.mjs', 'scripts/png-composite.browser.test.mjs']
const tests = globSync(['app/**/*.test.ts', 'server/**/*.test.ts', 'scripts/**/*.test.mjs'])
  .filter(path => !browserTests.includes(path)).sort()
const core = [
  ['mcp-poc/compress-image', '--matrix'],
  ['document-metadata'], ['sensitive-redactors'],
  ['sensitive-redactor-offline', 'file', '--no-http-cache'],
  ['video-loudness', '--offline-only', '--no-http-cache'],
  ['video-mute'], ['svg-animation'], ['changelog'],
]
const extended = [
  ['mcp-poc/result-validity', '--matrix'], ['mcp-poc/locale-continuity'],
  ['tool-content'], ['visual-upgrade'], ['visual-tools-regression'],
  ['sensitive-redactor-interactions'], ['sensitive-redactor-release'],
  ['sensitive-redactor-offline', 'file'], ['sensitive-redactor-offline', 'text'],
  ['sensitive-redactor-offline', 'text', '--no-http-cache'],
  ['video-loudness'], ['video-loudness', '--offline-only'],
  ['video-loudness', '--offline-only', '--decrease'],
  ['video-loudness', '--offline-only', '--decrease', '--no-http-cache'],
  ['svg-animation', 'firefox'], ['svg-animation', 'webkit'],
  ['qr-generator', 'firefox'], ['qr-generator', 'webkit'],
]
const discovery = ['check-seo', 'check-geo', 'video-loudness-discovery.e2e']
const script = name => 'scripts/' + name + '.mjs'

async function run(args, env = {}) {
  console.log('Running', args.length > 30 ? tests.length + ' test files' : args.join(' '))
  const child = spawn(process.execPath, [...flags, ...args], { stdio: 'inherit', env: { ...process.env, ...env } })
  const [code, signal] = await once(child, 'close')
  if (code !== 0) {
    writeFileSync(join(root, 'failure.json'), JSON.stringify({ args, code, signal }))
    const exitCode = code ?? (128 + constants.signals[signal])
    throw Object.assign(new Error(args[0] + ' failed with ' + (signal ?? code)), { exitCode })
  }
}

async function verifyBuild(origin) {
  const get = async (path) => {
    const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    assert.equal(response.status, 200, path)
    return response
  }
  const metadata = await (await get('/build-info.json')).json()
  assert.deepEqual(metadata, JSON.parse(readFileSync('.output/public/build-info.json', 'utf8')))
  assert.equal(metadata.schemaVersion, 1)
  assert.equal(metadata.buildVersion, (await (await get('/_nuxt/builds/latest.json')).json()).id)
  assert.equal(new Date(metadata.builtAt).toISOString(), metadata.builtAt)
  if (process.env.GITHUB_ACTIONS === 'true') {
    assert.equal(metadata.commitSha, process.env.GITHUB_SHA)
    assert.equal(metadata.dirty, false)
    assert.equal(metadata.environment, 'ci')
  }
  for (const path of ['/llms.txt', '/llms-full.txt']) {
    const response = await get(path)
    assert.match(response.headers.get('content-type'), /^text\/plain/i)
    assert.equal(await response.text(), readFileSync('public' + path, 'utf8'), path)
  }
  for (const path of ['/api/me', '/api/billing/summary', '/api/billing/history', '/api/billing/orders/test-order', '/api/billing/checkout', '/api/webhooks/creem']) {
    const method = path.endsWith('/checkout') || path.endsWith('/creem') ? 'POST' : 'GET'
    const response = await fetch(origin + path, { method, redirect: 'error', signal: AbortSignal.timeout(15000) })
    await response.body?.cancel()
    assert.equal(response.status, 404, method + ' ' + path + ' must be excluded')
  }
  console.log('Verified local build and 6 excluded business endpoints', metadata)
}

async function main() {
  mkdirSync(root, { recursive: true })
  if (mode === 'plan') {
    assert.ok(tests.length && tests.includes('scripts/tool-stats.test.mjs'))
    for (const path of [...tests, ...browserTests, ...discovery.map(script), script('sensitive-redactor-format-audit'),
      ...[...core, ...extended].map(([name]) => script(name + '.e2e'))]) accessSync(path)
    console.log({ testFiles: tests.length, discovery, core, extended })
  }
  else if (mode === 'test') {
    await run(['--test', '--test-concurrency=4', ...tests])
    await run([script('sensitive-redactor-format-audit'), join(root, 'formats')])
  }
  else if (mode === 'discovery') {
    await withLocalWorker(async (origin) => {
      await verifyBuild(origin)
      for (const name of discovery) {
        const args = name.endsWith('.e2e') ? [join(root, 'volume')] : [site, join(root, name + '.json')]
        await run([script(name), origin, ...args])
      }
    })
  }
  else {
    assert.ok(['core', 'extended'].includes(mode), 'Choose plan, test, discovery, core or extended')
    await run(['--test', browserTests[mode === 'core' ? 0 : 1]])
    for (const [name, ...options] of mode === 'core' ? core : extended) {
      const evidence = join(root, [name, ...options.map(value => value.replace(/^--/, ''))].join('-'))
      await withLocalWorker(async (origin) => {
        const args = name.startsWith('mcp-poc/') ? options : [origin, evidence, ...options]
        await run([script(name + '.e2e'), ...args], { WEBIFY_TEST_ORIGIN: origin, WEBIFY_TEST_CANONICAL: site })
      }, { analytics: name === 'sensitive-redactor-release' })
    }
  }
}

// An uncaught rejection resets Node's exit status to 1. Report the original
// child status after withLocalWorker has shut down the server and removed D1.
try { await main() }
catch (error) {
  console.error(error)
  process.exitCode = error.exitCode || 1
}
