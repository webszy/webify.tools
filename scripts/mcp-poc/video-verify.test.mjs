import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { saveFrameGroup } from './staged-download.mjs'
import { authorizeTracks, inspectVideo, verifyVideo, videoFixture } from './video-verify.mjs'

test('a second default audio track must not silently authorize dropping the first', async t => {
  const input = await mkdtemp(join(tmpdir(), 'webify-video-test-'))
  t.after(() => rm(input, { recursive: true, force: true }))
  const file = await videoFixture(input, 'multi')
  const source = await inspectVideo(file.data)
  assert.equal(source.primaryAudioStreamIndex, 2)
  assert.deepEqual(source.extraTracks, [1])
  for (const grant of [[], [2], [1, 1], [0, 1]]) assert.throws(() => authorizeTracks(source, grant))
  authorizeTracks(source, [1])
  await assert.rejects(verifyVideo(file.data, file.data), assert.AssertionError)
  await assert.rejects(inspectVideo(file.data.subarray(0, 16)), /ffprobe failed/)
})

test('a playable unmodified clip cannot pass a requested change in loudness', async t => {
  const input = await mkdtemp(join(tmpdir(), 'webify-volume-test-'))
  t.after(() => rm(input, { recursive: true, force: true }))
  const file = await videoFixture(input)
  await assert.rejects(verifyVideo(file.data, file.data, {
    direction: 'increase', target: -14, originalLufs: -18.8, outputLufs: -14, truePeak: -10,
  }), /direction/)
})

test('selected frames stop before delivery on extra members or a stale batch', async t => {
  const output = await mkdtemp(join(tmpdir(), 'webify-frame-test-'))
  t.after(() => rm(output, { recursive: true, force: true }))
  const requested = ['frame-5', 'frame-1']
  const members = requested.map(kind => ({ kind, name: kind + '.jpg' }))
  let received = 0
  const options = {
    output, requested, members, limit: 100, deadline: performance.now() + 5000,
    async receive({ kind }) {
      received++
      const path = join(output, 'candidate')
      await writeFile(path, kind, { flag: 'wx' })
      return { path: () => path, failure: () => null, delete: () => unlink(path), cancel() {} }
    },
    check: count => assert.equal(count, 0, 'stale batch'),
    verify: () => assert.fail('unexpected verification'),
  }
  await assert.rejects(saveFrameGroup({ ...options, requested: requested.slice(1) }), assert.AssertionError)
  await assert.rejects(saveFrameGroup({ ...options, requested: ['frame-101'], members: [{ kind: 'frame-101', name: 'frame-101.jpg' }] }), assert.AssertionError)
  assert.equal(received, 0)
  await assert.rejects(saveFrameGroup(options), /stale batch/)
  assert.equal(received, 1)
  assert.deepEqual(await readdir(output), [])
})
