import assert from 'node:assert/strict'
import test from 'node:test'
import { getExecutionRecipe } from '../../app/agent/recipe.ts'
import { createZipArchive } from '../../app/utils/zip.ts'
import { frameMembers } from './stored-zip.mjs'
import { samplePlan } from './video-sampling.mjs'

const video = { width: 320, height: 180, duration: 6 }

test('contact sheet respects UI-only sizes, conditional quality and midpoint sampling', () => {
  const { recipe } = getExecutionRecipe('video-contact-sheet', 'en')
  const { layout, times } = samplePlan(recipe, video, { frames: 4, columns: 3, spacing: 8, timestamps: false })
  assert.deepEqual(times, [0.75, 2.25, 3.75, 5.25])
  assert.deepEqual([layout.width, layout.height, layout.rows, layout.cells.length], [992, 384, 2, 4])
  for (const params of [{ columns: 6 }, { spacing: '2' }, { frames: 3 }, { spacing: 25 }, { quality: 92 }, { format: 'jpg', quality: 39 }, { numbers: 1 }]) {
    assert.throws(() => samplePlan(recipe, video, params))
  }
})

test('frame extraction requires an explicit subset or archive and rejects off-step or oversized selections', () => {
  const { recipe } = getExecutionRecipe('video-frame-extractor', 'en')
  assert.ok(samplePlan(recipe, video, { output: 'frames', positions: [8, 1] }).reuse)
  assert.deepEqual(samplePlan(recipe, video, { output: 'zip', frameCount: 1 }).times, [3])
  const interval = { mode: 'interval', intervalSeconds: 1.2, output: 'zip' }
  assert.equal(samplePlan(recipe, video, interval).times.length, 5)
  for (const params of [{}, { output: 'zip', frameCount: 101 }, { output: 'frames', positions: [1, 1] },
    { output: 'frames', positions: [11] }, { ...interval, positions: [1] }, { ...interval, intervalSeconds: 0.11 },
    { ...interval, intervalSeconds: 0 }, { ...interval, frameCount: 1 }]) assert.throws(() => samplePlan(recipe, video, params))
  assert.throws(() => samplePlan(recipe, { ...video, duration: 11 }, { ...interval, intervalSeconds: 0.1 }))
})

test('frame ZIP membership derives from the authorized timestamps in order', async () => {
  const entries = ['frame-001-00m00s000.jpg', 'frame-002-00m01s200.jpg'].map(name => ({ name, blob: new Blob(['sample']) }))
  const bytes = async rows => Buffer.from(await (await createZipArchive(rows)).arrayBuffer())
  const data = await bytes(entries)
  assert.equal(frameMembers(data, [0, 1.2], 12).size, 2)
  assert.throws(() => frameMembers(data, [0, 1.1], 12))
  const swapped = await bytes(entries.reverse())
  assert.throws(() => frameMembers(swapped, [0, 1.2], 12), /order/)
})
