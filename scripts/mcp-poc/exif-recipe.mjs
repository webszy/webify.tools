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
      const terminal = [wait.state, 'error', 'cancelled', 'stale'].map(state => '[data-agent-state="' + state + '"]').join(',')
      async function selectImage(name, source, revision, execution, error = null) {
        const file = join(input, name + '.jpg')
        assert.ok(source.length >= recipe.inputs.file.minBytes && source.length < 8192)
        await writeFile(file, source, { flag: 'wx', mode: 0o400 })
        check()
        await control(select.target).setInputFiles(file)
        await root.and(page.locator(terminal)).waitFor({ state: 'attached', timeout: wait.timeoutMs })
        check()
        assert.equal(await root.getAttribute('data-agent-state'), error ? 'error' : wait.state)
        assert.equal(await root.getAttribute('data-agent-error'), error)
        assert.equal(await root.getAttribute('data-agent-input-revision'), String(revision))
        assert.equal(await root.getAttribute('data-agent-execution-revision'), String(revision))
        assert.equal(await root.getAttribute('data-agent-execution-id'), String(execution))
        if (error) {
          assert.equal(await root.getAttribute('data-agent-outcome'), null)
          assert.equal(await result.count(), 0)
          assert.equal(await root.locator('[data-agent-field]').count(), 0)
        }
        assert.ok((await readFile(file)).equals(source))
        return file
      }
      async function inspect(name, revision, execution, outcome) {
        const source = await fixture(name)
        const file = await selectImage(name, source, revision, execution)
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
        await selectImage('invalid', Buffer.from('not an image'), 3, 2, 'input_read_failed')
        // Preserve the JPEG pixels but point its EXIF directory beyond the APP1 segment.
        const damaged = await fixture('metadata')
        const header = damaged.indexOf('Exif\0\0MM')
        assert.ok(header > 0)
        damaged.writeUInt32BE(0xfffa, header + 10)
        await selectImage('malformed', damaged, 4, 3, 'processing_failed')
        await control('replace').click()
        await inspect('basic', 6, 4, 'no_metadata')
      }
      return { matched: Object.keys(exifExpected), missing: 'LensModel', noMetadataChecked: !normal, recoveredFromErrors: !normal, sourceIntact: true }
    }, { normal })
  }
}
