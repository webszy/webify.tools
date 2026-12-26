// Usage after pnpm build: node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/with-local-worker.mjs <suite> [output] [args...]
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { withLocalWorker } from './lib/local-worker.mjs'

const [, , suite, ...args] = process.argv
const allowed = [
  'mcp-poc/result-validity', 'mcp-poc/locale-continuity', 'mcp-poc/compress-image', 'mcp-poc/agent-mode', 'mcp-poc/execution-recipe',
  'video-mute', 'svg-animation', 'visual-upgrade', 'visual-tools-regression',
  'sensitive-redactors', 'sensitive-redactor-interactions', 'sensitive-redactor-release', 'sensitive-redactor-offline',
]
assert.ok(allowed.includes(suite), 'Choose a local suite: ' + allowed.join(', '))
const script = new URL('./' + suite + '.e2e.mjs', import.meta.url)
await withLocalWorker(async origin => {
  // A failed suite (including an unhandled rejection) must not strand Wrangler.
  const parameters = suite === 'mcp-poc/agent-mode' ? ['--isolated-d1'] : suite.startsWith('mcp-poc/') ? args : [origin, ...args]
  const child = spawn(process.execPath, [
    '--experimental-transform-types', '--import', './scripts/alias-register.mjs', fileURLToPath(script), ...parameters,
  ], { stdio: 'inherit', env: { ...process.env, WEBIFY_TEST_ORIGIN: origin } })
  const [code, signal] = await once(child, 'close')
  assert.equal(code, 0, suite + ' failed: ' + (signal ?? code))
}, {
  analytics: suite === 'mcp-poc/agent-mode' || suite === 'mcp-poc/execution-recipe'
    || (suite === 'mcp-poc/compress-image' && (args.includes('--agent') || args.includes('--smoke')))
    || (suite === 'sensitive-redactor-release' && process.env.WEBIFY_TEST_MOCK_GA === '1'),
})

