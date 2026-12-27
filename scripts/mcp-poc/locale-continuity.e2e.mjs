import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { createLab, origin } from './local-session.mjs'

const cache = fileURLToPath(new URL('../../.cache/mcp-phase15/', import.meta.url))
await mkdir(cache, { recursive: true })
const evidence = await mkdtemp(join(cache, 'locale-'))
console.log(evidence)
const lab = await createLab({ reuseBuildAssets: true })
const probe = process.argv.includes('--probe')
const report = []
const requested = process.argv.slice(2).filter(value => !value.startsWith('--'))
const queue = tools.filter(tool => tool.status === 'ready' && (!requested.length || requested.includes(tool.id)))

async function check(tool) {
  const trial = await lab.session({ tool })
  const { page } = trial
  const entry = { id: tool.id, retained: [], layouts: [], network: trial.network }
  report.push(entry)
  try {
    const response = await page.goto(`${origin}/en${tool.url}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    assert.equal(response.status(), 200)
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false, null, { timeout: 45000 })
    await page.locator('.dockbar-border-light').waitFor({ state: 'attached', timeout: 45000 })
    const heading = page.locator('main h1').first()
    const element = await heading.elementHandle()
    for (const locale of supportedLocales.slice(0, probe ? 2 : undefined)) {
      if (locale.code !== 'en') {
        await page.locator('header.sticky button[aria-label]').last().click()
        await page.getByRole('menuitem', { name: locale.name, exact: true }).click()
        await page.waitForURL(`${origin}/${locale.code}${tool.url}`)
      }
      await page.locator(`html[lang="${locale.htmlLang}"]`).waitFor({ state: 'attached' })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await heading.waitFor()
      if (locale.code !== 'en') {
        const retained = await element.evaluate(node => node.isConnected)
        entry.retained.push(retained)
        if (!probe) assert.ok(retained, `remounted on ${locale.code}`)
      }
      if (!probe) {
        const title = (await heading.innerText()).trim()
        assert.ok(title.length)
        for (const width of [1440, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 900 })
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          const layout = await page.locator('main').evaluate(root => {
            const entry = root.querySelector('.file-picker')?.getBoundingClientRect()
            const clipped = [...root.querySelectorAll('button')].filter(item => {
              const rect = item.getBoundingClientRect()
              return rect.width > 5 && rect.height > 5 && (rect.left < -1 || rect.right > innerWidth + 1 || item.scrollWidth > item.clientWidth + 2)
            }).map(item => item.className)
            return {
              overflow: document.documentElement.scrollWidth - innerWidth, clipped,
              picker: entry?.width ? [entry.width, Math.round(entry.left + entry.right - document.documentElement.clientWidth)] : null,
              rawKey: /\b(?:pages|tools|common|errors)\.[\w-]+\./.test(root.innerText),
            }
          })
          entry.layouts.push({ locale: locale.code, width, title, ...layout })
          if (layout.overflow > 1 || layout.rawKey || layout.clipped.length) {
            await page.screenshot({ path: join(evidence, `${tool.id}-${locale.code}-${width}.png`), animations: 'disabled' })
            process.exitCode = 1
          }
        }
        await page.setViewportSize({ width: 1440, height: 960 })
      }
      trial.checkSession()
    }
    entry.network = await trial.finish()
    console.log(tool.id, entry.retained)
  }
  catch (error) {
    entry.error = error.message.slice(0, 240)
    console.error(tool.id, entry.error, trial.network)
    process.exitCode = 1
  }
  finally { await trial.close() }
}

try {
  while (queue.length) await Promise.all(queue.splice(0, 2).map(check))
}
finally {
  await lab.close()
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
}
