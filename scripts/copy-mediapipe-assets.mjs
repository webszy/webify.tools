import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'

const version = '0.10.21'
const source = new URL('../node_modules/@mediapipe/tasks-vision/', import.meta.url)
const target = new URL(`../public/wasm/mediapipe/${version}/`, import.meta.url)
const pkg = JSON.parse(await readFile(new URL('package.json', source), 'utf8'))
assert.equal(pkg.version, version, 'Use the WASM assets from the pinned MediaPipe version')
assert.equal(pkg.license, 'Apache-2.0')
const runtimeFiles = [
  ['vision_bundle.mjs', 'vision_bundle.mjs'],
  ...['vision_wasm_internal', 'vision_wasm_nosimd_internal'].flatMap(name => ['js', 'wasm'].map(ext => [`wasm/${name}.${ext}`, `${name}.${ext}`])),
]

await mkdir(target, { recursive: true })
for (const [from, to] of runtimeFiles) {
  const asset = new URL(from, source)
  assert.ok((await stat(asset)).size < 25 * 1024 * 1024, `${from} exceeds the Cloudflare asset limit`)
  await copyFile(asset, new URL(to, target))
}
await copyFile(new URL('../public/models/face-detector/1/LICENSE', import.meta.url), new URL('LICENSE', target))
await writeFile(new URL('SOURCE.txt', target), `Google MediaPipe Tasks Vision ${version}\nLicense: Apache License, Version 2.0 (see LICENSE)\nFiles: unmodified JavaScript and WASM from @mediapipe/tasks-vision@${version}.\nSource: https://github.com/google-ai-edge/mediapipe/tree/v${version}\n`)
