import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright-core'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

function bundleComposite() {
  const files = [
    new URL('../app/processing/png/errors.ts', import.meta.url),
    new URL('../app/processing/png/limits.ts', import.meta.url),
    new URL('../app/processing/png/composite.ts', import.meta.url),
  ]
  const source = files.map((file) => {
    const stripped = stripTypeScriptTypes(readFileSync(file, 'utf8'), { mode: 'strip' })
    return stripped
      .replace(/import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
      .replace(/import\s+\{[\s\S]*?\}\s+from\s+['"][^'"]+['"];?/g, '')
      .replace(/^export\s+(?=(?:async\s+)?(?:function|class|const|let)\b)/gm, '')
      .replace(/^export\s+\{[\s\S]*?\};?/gm, '')
  }).join('\n')
  return `${source}\nglobalThis.AlphaPng = { compositeToRgb, measureSourceAlpha, parseOpaqueHex, rgbaToRgb, PngError };\n`
}

function within(actual, expected) {
  return actual.every((value, index) => Math.abs(value - expected[index]) <= 1)
}

test('canvas compositing uses the real browser and keeps RGB order', async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  const page = await browser.newPage()
  try {
    await page.setContent('<!doctype html><title>composite</title>')
    await page.addScriptTag({ content: bundleComposite() })
    const result = await page.evaluate(() => {
      const api = globalThis.AlphaPng
      function source(pixels, width, height) {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d', { willReadFrequently: true })
        const image = context.createImageData(width, height)
        image.data.set(pixels)
        context.putImageData(image, 0, 0)
        return canvas
      }
      function run(pixels, width, height, color) {
        const image = api.compositeToRgb(source(pixels, width, height), { backgroundColor: color })
        return { width: image.width, height: image.height, data: [...image.data] }
      }
      const cases = {
        clearWhite: run([255, 0, 0, 0], 1, 1, '#FFFFFF'),
        clearBlack: run([255, 0, 0, 0], 1, 1, '#000000'),
        opaqueRed: run([255, 0, 0, 255], 1, 1, '#000000'),
        halfBlue: run([255, 0, 0, 128], 1, 1, '#0000FF'),
        many: run([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255], 2, 2, '#112233'),
        edge: run([255, 0, 0, 255, 255, 0, 0, 128, 255, 0, 0, 0], 3, 1, '#FFFFFF'),
      }
      const rejected = ['#FFF', '#FFFFFF80', 'transparent', 'red', '#GGGGGG'].map((color) => {
        try {
          api.compositeToRgb(source([0, 0, 0, 0], 1, 1), { backgroundColor: color })
          return ''
        }
        catch (error) {
          return error instanceof api.PngError ? error.code : 'other'
        }
      })
      const transparent = api.measureSourceAlpha(source([0, 0, 0, 0], 1, 1))
      const solid = api.measureSourceAlpha(source([1, 2, 3, 255], 1, 1))
      return { cases, rejected, transparent, solid }
    })

    assert.deepEqual(result.cases.clearWhite, { width: 1, height: 1, data: [255, 255, 255] })
    assert.deepEqual(result.cases.clearBlack, { width: 1, height: 1, data: [0, 0, 0] })
    assert.deepEqual(result.cases.opaqueRed, { width: 1, height: 1, data: [255, 0, 0] })
    assert.equal(result.cases.halfBlue.width, 1)
    assert.ok(within(result.cases.halfBlue.data, [128, 0, 127]), result.cases.halfBlue.data.join(','))
    assert.deepEqual(result.cases.many.data, [255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255])
    assert.deepEqual(result.cases.edge.data.slice(0, 3), [255, 0, 0])
    assert.ok(within(result.cases.edge.data.slice(3, 6), [255, 127, 127]), result.cases.edge.data.slice(3, 6).join(','))
    assert.deepEqual(result.cases.edge.data.slice(6), [255, 255, 255])
    assert.deepEqual(result.rejected, ['invalid-color', 'invalid-color', 'invalid-color', 'invalid-color', 'invalid-color'])
    assert.equal(result.transparent, true)
    assert.equal(result.solid, false)
  }
  finally {
    await browser.close()
  }
})
