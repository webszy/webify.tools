import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const origin = process.argv[2] ?? 'http://127.0.0.1:3001'
const evidence = 'docs/audits/video-loudness-2026-10-29'
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  page.on('console', m => console.log('BROWSER', m.text()))
  page.on('requestfailed', r => console.log('FAILED', r.url(), r.failure()))
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()) })
  await page.goto(`${origin}/en/video-tools/video-mute`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  const result = await page.evaluate(async (wrapperUrl) => {
    const { FFmpeg } = await import(wrapperUrl)
    const ff = new FFmpeg()
    const logs = []
    ff.on('log', ({ message }) => logs.push(message))
    const payload = await fetch('/ffmpeg/0.12.10/ffmpeg-core.wasm.gz')
    let wasm = await payload.arrayBuffer()
    if (new Uint8Array(wasm)[0] === 0x1f) wasm = await new Response(new Blob([wasm]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
    try {
      await ff.load({ coreURL: `${location.origin}/ffmpeg/0.12.10/ffmpeg-core.js`, wasmURL: url })
      await ff.exec(['-version'])
      const version = logs.splice(0)
      await ff.exec(['-hide_banner', '-filters'])
      const filters = logs.splice(0).filter(line => /loudnorm|alimiter/.test(line))
      await ff.exec(['-hide_banner', '-encoders'])
      const encoders = logs.splice(0).filter(line => /aac|libopus/.test(line))
      await ff.exec(['-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10:d=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-af', 'volume=0.3', '-shortest', 'input.mp4'])
      logs.length = 0
      const analyze = await ff.exec(['-i', 'input.mp4', '-map', '0:a:0', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])
      const inputLogs = logs.splice(0).join('\n')
      const measurement = JSON.parse(inputLogs.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? '{}')
      if (!Number.isFinite(Number(measurement.input_i))) throw new Error(inputLogs)
      const filter = `loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${measurement.input_i}:measured_TP=${measurement.input_tp}:measured_LRA=${measurement.input_lra}:measured_thresh=${measurement.input_thresh}:offset=${measurement.target_offset}:linear=true:print_format=json`
      const normalize = await ff.exec(['-i', 'input.mp4', '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-af', filter, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', 'output.mp4'])
      const normalizationLogs = logs.splice(0).join('\n')
      const outputBytes = (await ff.readFile('output.mp4')).byteLength
      await ff.exec(['-i', 'output.mp4', '-map', '0:a:0', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])
      const outputLogs = logs.splice(0).join('\n')
      const output = JSON.parse(outputLogs.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? '{}')
      return { version, filters, encoders, analyze, normalize, measurement, output, outputBytes, normalizationLogs }
    }
    finally { ff.terminate(); URL.revokeObjectURL(url) }
  }, `/_nuxt/@fs${resolve('node_modules/@ffmpeg/ffmpeg/dist/esm/index.js')}`)
  writeFileSync(`${evidence}/feasibility.json`, JSON.stringify(result, null, 2))
  if (!result.filters.some(line => line.includes('loudnorm')) || result.outputBytes < 100 || Math.abs(Number(result.output.input_i) + 16) > 1) throw new Error(JSON.stringify(result))
  console.log(JSON.stringify(result, null, 2))
}
finally { await browser.close() }
