import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'

const origin = process.argv[2] ?? 'http://localhost:3000'
const dir = process.argv[3] ?? '/tmp/svg-optimizer-e2e'
mkdirSync(dir, { recursive: true })
const save = (name, value) => { const path = join(dir, name); writeFileSync(path, value); return path }
const normal = save('normal.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n<!-- ordinary --><!--! license --><metadata>editor data</metadata><rect width="10.123456" height="10" fill="red"/><path d="M20.123456 20.987654L50.654321 80.123456Z"/></svg>')
const tiny = save('tiny.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0.001 0.001"><rect width="0.0004" height="0.0004" fill="red"/></svg>')
const invalid = save('invalid.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect></svg>')
const dense = save('dense.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + Array.from({ length: 20000 }, (_, index) => `<path d="M${index % 100}.123456 0L${index % 100}.654321 100" stroke="red"/>`).join('') + '</svg>')
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', cause => errors.push(cause.message))
const ready = () => page.getByRole('button', { name: 'Download optimized SVG', exact: true }).waitFor({ state: 'visible' }).then(() => page.waitForFunction(() => !document.querySelector('.svg-actions button:last-of-type')?.disabled && document.querySelector('.svg-workspace')?.getAttribute('aria-busy') === 'false'))
async function choose(path, replace = true) {
  await page.locator(replace ? '.svg-replace-input' : '.svg-entry input[type="file"]').setInputFiles(path)
}
async function code() {
  await page.getByRole('radio', { name: 'Optimized', exact: true }).check({ force: true })
  await page.getByRole('radio', { name: 'Code', exact: true }).check({ force: true })
  return page.locator('.svg-code').innerText()
}
let server
try {
  await page.goto(`${origin}/en/image-tools/svg-optimizer`)
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  await page.waitForLoadState('networkidle')
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'index, follow')
  assert.equal(await page.locator('link[hreflang]').count(), 6)
  assert.equal(await page.locator('.tool-facts').count(), 1)
  await page.screenshot({ path: join(dir, '01-entry.png'), fullPage: true })
  await choose(tiny, false)
  await ready()
  assert.equal(await page.getByRole('radio', { name: 'Preserve coordinates', exact: true }).isChecked(), true)
  const tinyCode = await code()
  assert.match(tinyCode, /0\.0004/)
  assert.match(tinyCode, /<rect/)
  await page.getByRole('radio', { name: 'Preview', exact: true }).check({ force: true })
  await page.screenshot({ path: join(dir, '02-tiny-preserved.png'), fullPage: true })

  await choose(normal)
  await ready()
  let output = await code()
  assert.match(output, /ordinary/)
  assert.match(output, /editor data/)
  await page.getByRole('radio', { name: '2', exact: true }).check({ force: true })
  await ready()
  output = await code()
  assert.match(output, /20\.12/)
  assert.doesNotMatch(output, /20\.123456/)
  for (const name of ['Multipass', 'Remove metadata', 'Remove comments']) {
    await page.getByRole('switch', { name: new RegExp(`^${name}`) }).check()
    await ready()
  }
  output = await code()
  assert.doesNotMatch(output, /ordinary|editor data/)
  assert.match(output, /license/)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download optimized SVG', exact: true }).click()
  const download = await downloadPromise
  const downloadPath = join(dir, download.suggestedFilename())
  await download.saveAs(downloadPath)
  assert.equal(readFileSync(downloadPath, 'utf8'), output)

  await choose(invalid)
  await page.getByRole('alert').filter({ hasText: 'This file is not a valid SVG.' }).waitFor()
  await choose(normal)
  await ready()
  await choose(normal)
  await ready()
  await choose(dense)
  await page.getByRole('button', { name: 'Cancel', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await choose(normal)
  await ready()
  assert.equal(await page.locator('.svg-filename').innerText(), 'normal.svg')

  const hits = []
  server = createServer((request, response) => {
    hits.push(request.url)
    response.setHeader('Content-Type', request.url === '/probe.css' ? 'text/css' : 'image/svg+xml')
    response.end(request.url === '/probe.css' ? '.probe{fill:green}' : readFileSync(join(dir, 'safe.svg')))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const probeOrigin = `http://127.0.0.1:${server.address().port}`
  const escaped = save('escaped.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>@\\69mport "${probeOrigin}/probe.css";</style><rect class="probe" width="100" height="100" fill="red"/></svg>`)
  await choose(escaped)
  await ready()
  output = await code()
  assert.doesNotMatch(output, /probe\.css|\\69mport/)
  save('safe.svg', output)
  const proof = await browser.newPage()
  await proof.goto(`${probeOrigin}/safe.svg`)
  await proof.waitForLoadState('networkidle')
  assert.equal(await proof.locator('rect,path').evaluate(element => getComputedStyle(element).fill), 'rgb(255, 0, 0)')
  assert.equal(hits.some(path => path.includes('probe.css')), false)
  save('external-resource-requests.json', JSON.stringify(hits, null, 2))
  await proof.close()

  const responsive = []
  for (const locale of ['en', 'es', 'zh-cn', 'zh-tw', 'ja']) {
    await page.goto(`${origin}/${locale}/image-tools/svg-optimizer`)
    await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
    await page.waitForLoadState('networkidle')
    await choose(normal, false)
    await page.waitForFunction(() => document.querySelector('.svg-workspace')?.getAttribute('aria-busy') === 'false')
    for (const width of [320, 375, 768, 959, 960, 1024, 1440]) {
      await page.setViewportSize({ width, height: width < 640 ? 812 : 900 })
      const state = await page.evaluate(() => ({
        width: innerWidth, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        labels: [...document.querySelectorAll('.svg-segment > span')].map(element => ({ text: element.textContent, overflow: element.scrollWidth > element.clientWidth + 1, height: element.getBoundingClientRect().height })),
      }))
      assert.equal(state.overflow, false, `${locale} ${width}: page overflow`)
      assert.equal(state.labels.some(label => label.overflow), false, `${locale} ${width}: label overflow`)
      responsive.push({ locale, ...state })
      if (locale === 'es' && width === 960) await page.screenshot({ path: join(dir, '03-es-960.png'), fullPage: true })
    }
  }
  save('responsive.json', JSON.stringify(responsive, null, 2))
  assert.deepEqual(errors, [])
  save('results.json', JSON.stringify({ status: 'passed', browserErrors: errors, responsiveCases: responsive.length, cssRequestsBlocked: true, cancellationAndReplacement: true, defaultGeometryPreserved: true }, null, 2))
  console.log(`SVG browser regression checks passed; ${responsive.length} locale/viewport cases. Artifacts: ${dir}`)
}
catch (cause) {
  await page.screenshot({ path: join(dir, 'failure.png'), fullPage: true }).catch(() => {})
  save('failure.json', JSON.stringify({ error: String(cause), browserErrors: errors, url: page.url(), text: await page.locator('body').innerText().catch(() => '') }, null, 2))
  throw cause
}
finally {
  if (server) await new Promise(resolve => server.close(resolve))
  await browser.close()
}
