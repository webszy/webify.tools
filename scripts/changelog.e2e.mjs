import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { changelogEntries } from '../app/data/changelog.ts'
import { chromeOptions } from './lib/local-e2e.mjs'
import { summarizeChangelog } from '../app/utils/changelog.ts'
import { tokenRecords } from '../app/data/token-usage.ts'
import { changelogCopy } from '../app/i18n/changelog.ts'
import { calendarDays, changelogDateKey, resolveCalendarSelection, shiftCalendarMonth } from '../app/utils/calendar.ts'
import { buildLocalePath } from '../app/utils/locale.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-changelog-evidence')
await mkdir(evidence, { recursive: true })
const pending = JSON.parse(await readFile(new URL('../docs/changelog-pending.json', import.meta.url), 'utf8'))
const releaseDates = [...new Set(changelogEntries.map(entry => entry.date))].sort()
const releaseDate = releaseDates.at(-1)
assert.ok(releaseDate, 'At least one verified release is required')
const emptyDate = calendarDays(releaseDate.slice(0, 7)).find(date => date && !releaseDates.includes(date))
assert.ok(emptyDate, 'An empty date is needed for the interaction check')
const today = changelogDateKey(new Date())
const defaultSelection = resolveCalendarSelection(today, undefined, undefined, releaseDates)
const browser = await chromium.launch(chromeOptions())
const { days, modelsByEntry } = summarizeChangelog(changelogEntries, tokenRecords)
const report = { chrome: browser.version(), origin, ssr: [], layouts: [], timezones: [], passed: [], errors: [] }

async function openContext(options) {
  const context = await browser.newContext(options)
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
  })
  const page = await context.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', (message) => {
    if (/hydration.*mismatch|hydration completed but contains/i.test(message.text())) report.errors.push(message.text())
  })
  return { context, page }
}

async function waitForHydration(page) {
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

function dayButton(page, date) {
  return page.locator(`button.calendar-day[value="${date}"]`)
}

try {
  const redirect = await fetch(`${origin}/changelog?date=${releaseDate}`, { redirect: 'manual' })
  assert.equal(redirect.status, 301)
  assert.equal(new URL(redirect.headers.get('location'), origin).href, `${origin}/en/changelog?date=${releaseDate}`)

  for (const { code, htmlLang } of supportedLocales) {
    const copy = changelogCopy[code]
    const path = buildLocalePath(code, '/changelog')
    const { context, page } = await openContext({ javaScriptEnabled: false })
    try {
      for (const date of releaseDates) {
        const response = await page.goto(`${origin}${path}?date=${date}`)
        assert.equal(response.status(), 200, path)
        const html = await response.text()
        for (const entry of pending.entries) assert.ok(!html.includes(`data-changelog-entry="${entry.id}"`), entry.id)
        assert.equal(await page.locator('html').getAttribute('lang'), htmlLang)
        assert.equal(await page.locator('main h1').textContent(), copy.title)
        assert.equal(await page.title(), copy.seoTitle)
        assert.ok((await page.locator('link[rel="canonical"]').getAttribute('href')).endsWith(path))
        assert.equal(await page.locator(`footer a[href="${path}"]`).textContent(), copy.title)
        assert.equal(await page.locator('#changelog-date time').getAttribute('datetime'), date)
        assert.equal(await page.locator('meta[name="description"]').getAttribute('content'), copy.seoDescription)
        assert.equal(await page.locator('header p.changelog-note').textContent(), copy.releaseNote)
        assert.equal(await page.locator('header dd .changelog-note').count(), Number([...days.values()].some(day => day.incomplete)))
        assert.deepEqual(await page.locator('[data-incomplete]').allTextContents(), days.get(date).incomplete ? [copy.incompleteNote] : [])
        const entries = changelogEntries.filter(entry => entry.date === date)
        assert.equal(await page.locator('[data-changelog-entry]').count(), entries.length)
        for (const entry of entries) {
          const target = buildLocalePath(code, entry.url)
          const item = page.locator(`[data-changelog-entry="${entry.id}"]`)
          const link = item.locator('a')
          assert.equal(await link.getAttribute('href'), target)
          assert.ok((await link.textContent()).trim(), entry.id)
          const expected = (modelsByEntry.get(entry.id) ?? []).flatMap(record => [
            ...(record.model ? [copy.developmentModel, record.model] : []),
            ...(record.reasoningEffort ? [copy.reasoningEffort, record.reasoningEffort] : []),
          ])
          assert.deepEqual(await item.locator('.entry-model dt, .entry-model dd').allTextContents(), expected, entry.id)
          const destination = await context.request.get(`${origin}${target}`, { maxRedirects: 0 })
          assert.equal(destination.status(), 200, target)
          await destination.dispose()
        }
        report.ssr.push({ code, date, entries: entries.length })
      }
      await dayButton(page, emptyDate).click()
      await page.waitForURL(`**${path}?date=${emptyDate}`)
      assert.equal(await page.locator('#changelog-details p').textContent(), copy.emptyDay)
      const neighbors = [releaseDates.findLast(date => date < emptyDate), releaseDates.find(date => date > emptyDate)].filter(Boolean)
      assert.deepEqual(await page.locator('.release-links a').evaluateAll(links => links.map(link => link.getAttribute('href'))),
        neighbors.map(date => `${path}?date=${date}`))
    }
    finally { await context.close() }

    const active = await openContext({ viewport: { width: 1440, height: 960 } })
    try {
      await active.page.goto(`${origin}${path}?date=${releaseDate}`)
      await waitForHydration(active.page)
      for (const width of [1440, 768, 390, 320]) {
        await active.page.setViewportSize({ width, height: 960 })
        const layout = await active.page.evaluate(() => {
          const grid = document.querySelector('.calendar-grid')
          const selected = grid.querySelector('[aria-pressed="true"]')
          return {
            columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
            overflow: document.documentElement.scrollWidth - innerWidth,
            selectedBorder: getComputedStyle(selected).boxShadow,
          }
        })
        assert.equal(layout.columns, 7, `${code} ${width}`)
        assert.ok(layout.overflow <= 0, `${code} ${width} overflows by ${layout.overflow}px`)
        assert.notEqual(layout.selectedBorder, 'none', `${code} ${width} selection style`)
        report.layouts.push({ code, width, ...layout })
        if (code === 'en' && [1440, 390].includes(width)) {
          await active.page.screenshot({
            path: join(evidence, `changelog-${width}.png`),
            fullPage: true,
            style: 'vite-plugin-checker-error-overlay, #nuxt-devtools-container { display: none !important; }',
          })
        }
      }
    }
    finally { await active.context.close() }
  }

  for (const timezoneId of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
    const { context, page } = await openContext({ timezoneId })
    try {
      await page.goto(`${origin}/en/changelog`)
      await waitForHydration(page)
      assert.equal(await page.locator('.changelog-month time').getAttribute('datetime'), defaultSelection.month)
      assert.equal(await page.locator('#changelog-date time').getAttribute('datetime'), defaultSelection.date)
      const current = dayButton(page, today)
      assert.equal(await current.getAttribute('aria-current'), 'date')
      assert.equal(await page.getByRole('button', { name: 'Next month' }).isDisabled(), true)
      assert.notEqual(await current.locator('time').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)')
      report.timezones.push({ timezoneId, today, ...defaultSelection })
    }
    finally { await context.close() }
  }

  const { context, page } = await openContext({})
  try {
    const future = shiftCalendarMonth(defaultSelection.month, 1)
    await page.goto(`${origin}/en/changelog?month=${future}`)
    await waitForHydration(page)
    assert.equal(await page.locator('.changelog-month time').getAttribute('datetime'), defaultSelection.month)
    await page.goto(`${origin}/en/changelog?month=2024-01`)
    await waitForHydration(page)
    await page.getByRole('link', { name: 'Previous month' }).click()
    await page.locator('.changelog-month time[datetime="2023-12"]').waitFor()
    await page.getByRole('link', { name: 'Next month' }).click()
    await page.locator('.changelog-month time[datetime="2024-01"]').waitFor()
    await page.getByRole('link', { name: 'Next month' }).click()
    await page.locator('.changelog-month time[datetime="2024-02"]').waitFor()
    assert.equal(await page.locator('.calendar-day').count(), 29)
    assert.equal(await dayButton(page, '2024-02-01').evaluate(day => [...day.parentElement.children].indexOf(day)), 4)

    // February 2015 fills all four corners, with no leading or trailing blanks.
    await page.goto(`${origin}/en/changelog?month=2015-02`)
    await waitForHydration(page)
    for (const [date, corner] of [['01', 'TopLeft'], ['07', 'TopRight'], ['22', 'BottomLeft'], ['28', 'BottomRight']]) {
      const day = dayButton(page, `2015-02-${date}`)
      await day.click()
      await day.and(page.locator('[aria-pressed="true"]')).waitFor()
      const { radius, innerRadius } = await day.evaluate((button, corner) => {
        const grid = getComputedStyle(button.parentElement)
        const property = `border${corner}Radius`
        return {
          radius: parseFloat(getComputedStyle(button)[property]),
          innerRadius: parseFloat(grid[property]) - parseFloat(grid.borderTopWidth),
        }
      }, corner)
      assert.equal(radius, innerRadius, `${corner} selection should follow the grid's inner edge`)
    }
    report.passed.push('Selection follows all four rounded calendar corners')

    await page.goto(`${origin}/en/changelog?date=${releaseDate}`)
    await waitForHydration(page)
    const empty = dayButton(page, emptyDate)
    await empty.focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(`**/en/changelog?date=${emptyDate}`)
    assert.equal(await empty.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#changelog-details p').textContent(), changelogCopy.en.emptyDay)
    await dayButton(page, releaseDate).click()
    await page.waitForURL(`**/en/changelog?date=${releaseDate}`)
    assert.equal(await page.locator('#changelog-date time').getAttribute('datetime'), releaseDate)
    report.passed.push('Month navigation, year boundary, leap year, keyboard selection, empty date and future blocking')
  }
  finally { await context.close() }
  assert.deepEqual(report.errors, [])
  console.log(`Changelog Chrome audit passed: ${report.ssr.length} SSR locale/date combinations, ${report.layouts.length} layouts, ${report.timezones.length} time zones.`)
}
finally {
  await browser.close()
  await writeFile(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
}
