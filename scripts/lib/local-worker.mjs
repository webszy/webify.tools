import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

// Run the pinned CLI directly so the process we stop is the one serving the build.
const cli = 'node_modules/wrangler/wrangler-dist/cli.js'
const address = '127.0.0.1'

async function health(origin) {
  const response = await fetch(origin + '/api/tool-stats', { redirect: 'error', signal: AbortSignal.timeout(10_000) })
  assert.equal(response.status, 200, 'Local Worker or D1 unavailable')
  await response.json()
}

export async function withLocalWorker(run, { analytics = false, mcp = false } = {}) {
  await access('.output/server/index.mjs')
  await access(cli)
  const state = await mkdtemp(join(tmpdir(), 'webify-e2e-worker-'))
  const env = {
    ...process.env, CI: 'true', NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true',
    WRANGLER_REGISTRY_PATH: join(state, 'registry'), CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
  }
  const config = join(state, 'wrangler.json')
  const local = ['--config', config, '--local', '--persist-to', state]
  try {
    // Nitro has already emitted ESM chunks. Load them directly without starting
    // an esbuild watcher that can deadlock while the preview shuts down.
    const source = JSON.parse(await readFile('wrangler.jsonc', 'utf8'))
    await writeFile(config, JSON.stringify({
      name: source.name,
      main: resolve(source.main),
      base_dir: resolve('.output/server'),
      find_additional_modules: true,
      rules: [{ type: 'ESModule', globs: ['**/*.mjs'], fallthrough: true }],
      compatibility_date: source.compatibility_date,
      compatibility_flags: source.compatibility_flags,
      ratelimits: source.ratelimits,
      assets: { ...source.assets, directory: resolve(source.assets.directory) },
      d1_databases: source.d1_databases.map(database => ({ ...database, migrations_dir: resolve(database.migrations_dir) })),
      vars: {
        ...source.vars,
        NUXT_MCP_ENABLED: String(mcp),
        NUXT_PUBLIC_GA_MEASUREMENT_ID: analytics ? 'G-WEBIFYTEST' : 'disabled',
      },
    }))
    await promisify(execFile)(process.execPath, [cli, 'd1', 'migrations', 'apply', 'DB', ...local], { env, timeout: 60_000 })
    const server = spawn(process.execPath, [
      cli, 'dev', '--no-bundle', ...local, '--ip', address, '--port', '0', '--inspector-port', '0', '--show-interactive-dev-session=false',
    ], { env, stdio: ['ignore', 'pipe', 'pipe'] })
    // Child processes can fail during shutdown even if Wrangler itself returns 130.
    let diagnostics = ''
    server.stderr.setEncoding('utf8').on('data', chunk => {
      diagnostics += chunk
      process.stderr.write(chunk)
    })
    const ready = Promise.withResolvers()
    const timer = setTimeout(() => ready.reject(new Error('Local Worker did not start')), 60_000)
    let output = ''
    server.stdout.setEncoding('utf8').on('data', chunk => {
      process.stdout.write(chunk)
      output = (output + chunk).slice(-4096)
      const match = /Ready on (http:\/\/127\.0\.0\.1:\d+)\s/.exec(output)
      if (match) ready.resolve(match[1])
    })
    const closed = new Promise(resolve => {
      server.on('error', error => ready.reject(error))
      server.once('close', (code, signal) => {
        ready.reject(new Error('Worker exited before ready: ' + (signal ?? code)))
        resolve({ code, signal })
      })
    })
    try {
      const origin = await ready.promise
      clearTimeout(timer)
      await health(origin)
      const result = await run(origin, state)
      await health(origin)
      return result
    }
    finally {
      clearTimeout(timer)
      const stopping = server.exitCode === null && server.signalCode === null && server.kill('SIGINT')
      const deadline = setTimeout(() => server.kill('SIGKILL'), 10_000)
      const { code, signal } = await closed
      clearTimeout(deadline)
      // Wrangler translates our SIGINT into 128 + SIGINT on Unix.
      assert.doesNotMatch(diagnostics, /fatal error:|deadlock!|UnhandledPromiseRejection|uncaught exception/i)
      assert.ok(stopping && (code === 0 || code === 130 || signal === 'SIGINT'), 'Unexpected Worker exit: ' + (signal ?? code))
    }
  }
  finally { await rm(state, { recursive: true, force: true }) }
}

