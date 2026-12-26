import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const fixture = name => readFile(new URL('../../app/processing/exif-viewer/fixtures/' + name + '.jpg', import.meta.url))
export const exifExpected = { Model: 'Inspector fixture', DateTimeOriginal: '2024-02-03 12:34:56' }

export async function runExif(trial) {
  for (const normal of [false, true]) {
    await trial('exif-viewer', async ({ page, root, control, recipe, input, check }) => {
      const [, , , select, wait, verify, read] = recipe.steps
      assert.equal(select.trigger, 'automatic')
      assert.equal(recipe.output.type, 'local-data')
      assert.equal(read.action, 'read_result')
      const fields = [...Object.keys(exifExpected), 'LensModel']
      assert.ok(fields.every(key => recipe.parameters.fields.allowed.includes(key)))
      const result = control(read.target)
      async function inspect(name, revision, execution, outcome) {
        const file = join(input, name + '.jpg')
        const source = await fixture(name)
        assert.ok(source.length >= recipe.inputs.file.minBytes && source.length < 8192)
        await writeFile(file, source, { flag: 'wx', mode: 0o400 })
        check()
        await control(select.target).setInputFiles(file)
        await page.locator('[data-agent-state="' + wait.state + '"]').waitFor({ timeout: wait.timeoutMs })
        const expected = { inputRevision: revision, executionId: execution, outcome }
        const current = async () => {
          check()
          for (const key of verify.matchRoot) {
            const attr = 'data-agent-' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
            for (const node of [root, result]) assert.equal(await node.getAttribute(attr), String(expected[key]))
          }
          assert.equal(await root.getAttribute('data-agent-execution-revision'), String(revision))
          assert.equal(await root.getAttribute('data-agent-input-type'), 'image/jpeg')
          assert.equal(await root.getAttribute('data-agent-error'), null)
          assert.equal(await control('download').count(), 0)
          assert.equal(await control('submit').count(), 0)
        }
        await current()
        const data = {}
        for (const field of fields) {
          const node = result.locator('[' + read.attribute + '="' + field + '"]')
          const count = await node.count()
          assert.ok(count <= 1)
          if (count) data[field] = await node.textContent()
        }
        await current()
        assert.deepEqual(data, outcome === 'metadata' ? exifExpected : {})
        assert.ok((await readFile(file)).equals(source))
        const attrs = await root.evaluate(root => [root, ...root.querySelectorAll('*')].flatMap(el =>
          [...el.attributes].filter(attr => attr.name.startsWith('data-agent-')).map(attr => attr.value)))
        assert.doesNotMatch(attrs.join(' '), /Inspector fixture|2024[-:]02|34\.3416|108\.9398|blob:|\.jpg/)
      }
      await inspect('metadata', 1, 1, 'metadata')
      if (!normal) {
        await control('replace').click()
        assert.equal(await control('result').count(), 0)
        assert.equal(await root.getAttribute('data-agent-state'), 'idle')
        await inspect('basic', 3, 2, 'no_metadata')
      }
      return { matched: Object.keys(exifExpected), missing: 'LensModel', noMetadataChecked: !normal, sourceIntact: true }
    }, { normal })
  }
}
