// Optional manual comparison only. A locally supplied snapshot never becomes a Webify baseline.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { chromeOptions, closeBrowser } from './lib/local-e2e.mjs'

async function inspect(directory) {
  if (!directory) return { status: 'BLOCKED', reason: 'No local FlowCraft snapshot. Supply FLOWCRAFT_REFERENCE_DIR or a directory argument.' }
  const index = resolve(directory, 'index.html')
  const files = ['assets/css/00-22p82llcoxbse.css', 'assets/css/01-35ixt6fmpia-n.css', 'styles.css']
  let styles
  try {
    await readFile(index, 'utf8')
    styles = await Promise.all(files.map(file => readFile(resolve(directory, file), 'utf8')))
  }
  catch (error) { return { status: 'BLOCKED', reason: error.message } }
  const browser = await chromium.launch(chromeOptions())
  try {
    const context = await browser.newContext({ offline: true, javaScriptEnabled: false })
    const page = await context.newPage()
    const failed = []
    page.on('requestfailed', request => failed.push(request.url()))
    await page.goto(pathToFileURL(index).href)
    for (const content of styles) await page.addStyleTag({ content })
    const reference = await page.evaluate(() => {
      const variables = Object.fromEntries(['--background', '--foreground', '--primary', '--muted-foreground', '--border', '--color-violet', '--color-night']
        .map(key => [key, getComputedStyle(document.documentElement).getPropertyValue(key)]))
      const describe = element => ({ text: element.textContent, background: getComputedStyle(element).backgroundColor, color: getComputedStyle(element).color })
      return {
        variables,
        body: { color: getComputedStyle(document.body).color, background: getComputedStyle(document.body).backgroundColor },
        buttons: [...document.querySelectorAll('button')].slice(0, 4).map(describe),
        actions: [...document.querySelectorAll('button,a')].filter(el => /Get Started|Start Your|Book a/.test(el.textContent)).slice(0, 4).map(describe),
      }
    })
    if (failed.length || !Object.values(reference.variables).some(Boolean)) {
      return { status: 'BLOCKED', reason: 'Incomplete local snapshot or missing styles', failed, reference }
    }
    return { status: 'CAPTURED', reference }
  }
  finally { await closeBrowser(browser) }
}

const result = await inspect(process.argv[2] || process.env.FLOWCRAFT_REFERENCE_DIR)
console.log(JSON.stringify(result, null, 2))
if (result.status === 'BLOCKED') process.exitCode = 2
