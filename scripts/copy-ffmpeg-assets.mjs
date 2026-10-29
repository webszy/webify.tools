import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

/**
 * Copy the single-thread FFmpeg core into `public/ffmpeg/<version>/`.
 *
 * Video Mute and the loudness tools load these files in the browser. They stay out of the JavaScript
 * bundle so other tools do not download the WebAssembly module. The version is
 * part of the URL, which makes a long cache lifetime safe.
 *
 * `@ffmpeg/core` is GPL-2.0-or-later. The license text and a source notice are
 * copied next to the binary. The UMD build is intentionally not copied.
 */

const EXPECTED_CORE_VERSION = '0.12.10'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const packageJson = join(root, 'node_modules/@ffmpeg/core/package.json')
const source = join(root, 'node_modules/@ffmpeg/core/dist/esm')
const license = join(root, 'scripts/licenses/GPL-2.0.txt')
const targetRoot = join(root, 'public/ffmpeg')

async function exists(path) {
  try {
    await stat(path)
    return true
  }
  catch {
    return false
  }
}

if (!await exists(packageJson)) {
  console.warn('[ffmpeg-assets] @ffmpeg/core is missing; run pnpm install first.')
  process.exit(0)
}

const installed = JSON.parse(await readFile(packageJson, 'utf8'))
if (installed.version !== EXPECTED_CORE_VERSION) {
  console.error(`[ffmpeg-assets] expected @ffmpeg/core@${EXPECTED_CORE_VERSION}, found ${installed.version}`)
  process.exit(1)
}

const javascript = await readFile(join(source, 'ffmpeg-core.js'))
const wasm = await readFile(join(source, 'ffmpeg-core.wasm'))
if (!javascript.includes('export default createFFmpegCore')) {
  console.error('[ffmpeg-assets] ESM ffmpeg-core.js did not contain the expected default export')
  process.exit(1)
}
if (wasm[0] !== 0x00 || wasm[1] !== 0x61 || wasm[2] !== 0x73 || wasm[3] !== 0x6d) {
  console.error('[ffmpeg-assets] ffmpeg-core.wasm is missing the WebAssembly magic number')
  process.exit(1)
}

// Cloudflare static assets reject a single file over 25 MiB. The unmodified
// core is larger than that, so the deployed file is a gzip of those same bytes.
const compressed = gzipSync(wasm)
const assetLimit = 25 * 1024 * 1024
if (compressed.byteLength >= assetLimit) {
  console.error(`[ffmpeg-assets] compressed core is ${compressed.byteLength} bytes, over the ${assetLimit} byte asset limit`)
  process.exit(1)
}

const target = join(targetRoot, EXPECTED_CORE_VERSION)
await rm(targetRoot, { recursive: true, force: true })
await mkdir(target, { recursive: true })
await cp(join(source, 'ffmpeg-core.js'), join(target, 'ffmpeg-core.js'))
await writeFile(join(target, 'ffmpeg-core.wasm.gz'), compressed)
await cp(license, join(target, 'LICENSE'))
await writeFile(join(target, 'SOURCE.txt'), `FFmpeg WebAssembly core used by Webify.tools Video Mute and Video Loudness tools
Package: @ffmpeg/core@${EXPECTED_CORE_VERSION}
License: GPL-2.0-or-later (see LICENSE in this directory)
Files: unmodified dist/esm/ffmpeg-core.js from the npm package, and ffmpeg-core.wasm.gz
which is a gzip of the unmodified dist/esm/ffmpeg-core.wasm (${wasm.byteLength} bytes).
The browser inflates that gzip before WebAssembly compilation. The raw wasm is not
uploaded because Cloudflare static assets limit one file to 25 MiB.
Source: https://github.com/ffmpegwasm/ffmpeg.wasm (package version ${EXPECTED_CORE_VERSION})

The JavaScript wrapper @ffmpeg/ffmpeg (0.12.15) and the helper @ffmpeg/util (0.12.2)
are MIT licensed. The core contains GPL-enabled FFmpeg and linked codec libraries;
using stream copy instead of x264 encoding does not change the core's GPL license.
Build scripts and dependency source versions: https://github.com/ffmpegwasm/ffmpeg.wasm
Licensing: https://ffmpegwasm.netlify.app/docs/faq/
This core is single-threaded and does
not require Cross-Origin-Opener-Policy or Cross-Origin-Embedder-Policy headers.
`)

console.log(`[ffmpeg-assets] wrote ESM core ${EXPECTED_CORE_VERSION} (${compressed.byteLength} byte gzip of ${wasm.byteLength} byte wasm)`)
