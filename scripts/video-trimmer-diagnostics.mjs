// Reproducible capability and timestamp diagnostics using synthetic media only.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = resolve(process.argv[3] ?? 'docs/audits/video-trimmer-2026-11-01')
mkdirSync(evidence, { recursive: true })
const temporary = mkdtempSync(join(tmpdir(), 'trimmer-diagnostics-'))
const webm = process.argv.includes('--webm')
const path = join(temporary, webm ? 'test.webm' : 'test.mp4')
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=24:duration=12', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=12', '-c:v', webm ? 'libvpx' : 'libx264', '-g', '48', ...(webm ? [] : ['-bf', '2', '-sc_threshold', '0']), '-c:a', webm ? 'libopus' : 'aac', path])
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.fulfill({ status: 200, body: '' }))
  await page.goto(`${origin}/en/video-trimmer`)
  const result = await page.evaluate(async ({ moduleUrl, data, webm }) => {
    const module = await import(moduleUrl)
    const engine = module.createTrimEngine()
    const events = []
    const traced = new Proxy(engine, {
      get(target, name) {
        if (typeof target[name] !== 'function') return target[name]
        return async (...args) => {
          const entry = { operation: name, args: ['exec', 'ffprobe'].includes(name) ? args[0] : undefined }
          events.push(entry)
          if (name === 'exec') {
            const options = args[1] ?? {}
            args[1] = { ...options, onLog(line) { (entry.logs ??= []).push(line); options.onLog?.(line) } }
          }
          try {
            const value = await target[name](...args)
            entry.result = name === 'readText' ? value : typeof value === 'number' ? value : undefined
            return value
          }
          catch (error) { entry.error = error.message; throw error }
        }
      },
    })
    try {
      await traced.load()
      const capabilities = await module.trimCapabilities(traced, {})
      const file = new File([new Uint8Array(data)], webm ? 'synthetic.webm' : 'synthetic.mp4', { type: webm ? 'video/webm' : 'video/mp4' })
      const source = await module.inspectTrimSource(file, traced, {})
      let output; let failure
      try { output = await module.trimVideo(file, source, { range: webm ? { start: 2000, end: 6000 } : { start: 1250, end: 4750 }, action: 'keep', mode: 'fast' }, traced, {}) }
      catch (error) { failure = error.message }
      return { capabilities, source, failure, output: output && { summary: output.summary, segments: output.segments }, events }
    }
    finally { engine.terminate() }
  }, { moduleUrl: `/_nuxt/@fs${resolve('app/processing/video-trimmer/processor.ts')}`, data: [...readFileSync(path)], webm })
  writeFileSync(join(evidence, webm ? 'engine-webm-diagnostics.json' : 'engine-diagnostics.json'), JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
}
finally { await browser.close(); rmSync(temporary, { recursive: true, force: true }) }
