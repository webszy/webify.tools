import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function git(...args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() }
  catch { return undefined }
}

export function buildInfo(id, env = process.env, readGit = git) {
  const head = readGit('rev-parse', '--verify', 'HEAD')
  const sha = head ?? env.GITHUB_SHA
  const status = head ? readGit('status', '--porcelain', '--untracked-files=normal') : undefined
  return {
    schemaVersion: 1,
    commitSha: /^[a-f0-9]{40}$/i.test(sha ?? '') ? sha : 'Unknown',
    buildVersion: /^[a-f0-9-]{36}$/i.test(id ?? '') ? id : 'Unknown',
    builtAt: new Date().toISOString(),
    environment: ['local', 'ci', 'preview', 'production'].includes(env.BUILD_ENVIRONMENT) ? env.BUILD_ENVIRONMENT : 'Unknown',
    dirty: status === undefined ? 'Unknown' : status !== '',
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  // Use the same ID as the deployed Nuxt client manifest and offline caches.
  const { id } = JSON.parse(readFileSync('.output/public/_nuxt/builds/latest.json', 'utf8'))
  const metadata = buildInfo(id)
  writeFileSync('.output/public/build-info.json', JSON.stringify(metadata, null, 2) + '\n')
  console.log('Build metadata', metadata)
}
