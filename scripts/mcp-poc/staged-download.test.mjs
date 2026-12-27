import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { saveCheckedFile, savePdfGroup, saveSpriteGroup } from './staged-download.mjs'

test('no unverified downloads survive timeout, failed decoding, stale binding or collision', async t => {
  const output = await mkdtemp(join(tmpdir(), 'webify-stage-'))
  t.after(() => rm(output, { recursive: true, force: true }))
  const temp = join(output, 'candidate')
  const name = 'final.png'
  const target = join(output, name)
  async function deliver({ timeout = 5000, pending = false, ...options }) {
    await writeFile(temp, 'synthetic', { flag: 'wx' })
    let cancelled = false
    const item = {
      failure: async () => pending ? new Promise(() => {}) : null,
      path: async () => temp,
      cancel: () => { cancelled = true },
      delete: () => {
        assert.equal(cancelled, pending)
        return unlink(temp)
      },
    }
    return saveCheckedFile({
      output, name, item, limit: 100, deadline: performance.now() + timeout,
      verify: bytes => assert.equal(bytes.toString(), 'synthetic'),
      check: () => assert.fail('unexpected delivery'), ...options,
    })
  }
  await assert.rejects(deliver({ timeout: 50, pending: true }), /timed out/)
  assert.deepEqual(await readdir(output), [])
  await assert.rejects(deliver({ timeout: 50, verify: () => new Promise(() => {}) }), /timed out/)
  assert.deepEqual(await readdir(output), [])
  await assert.rejects(deliver({ verify: () => assert.fail('invalid image') }), /invalid image/)
  assert.deepEqual(await readdir(output), [])
  let checked = 0
  await assert.rejects(deliver({ check: () => assert.equal(++checked, 1, 'changed during save') }), /changed during save/)
  assert.deepEqual(await readdir(output), [])
  await assert.rejects(deliver({ check: async () => {
    if (++checked === 4) {
      await unlink(target)
      await writeFile(target, 'existing', { flag: 'wx' })
    }
  } }), /Delivery target changed/)
  await assert.rejects(deliver({ check: () => assert.equal(checked, 4) }), { code: 'EEXIST' })
  assert.deepEqual(await readdir(output), [name])
  assert.equal(await readFile(target, 'utf8'), 'existing')
})

test('an authorized sprite group is verified together before any exclusive save', async t => {
  const output = await mkdtemp(join(tmpdir(), 'webify-sprite-'))
  t.after(() => rm(output, { recursive: true, force: true }))
  const members = [{ kind: 'normal', name: 'map.png' }, { kind: 'frames', name: 'map.json' }]
  const requested = ['normal', 'frames']
  const options = {
    members, requested, output, limit: 12, deadline: performance.now() + 10000,
    async receive({ kind }) {
      const file = join(output, 'isolated')
      await writeFile(file, kind, { flag: 'wx' })
      return { path: () => file, failure: () => null, delete: () => unlink(file), cancel: () => {} }
    },
    async verify(group) {
      assert.deepEqual(await readdir(output), [])
      assert.deepEqual([...group].map(([kind, data]) => [kind, data.toString()]), requested.map(k => [k, k]))
    },
    check() {},
  }
  for (const changes of [
    { requested: ['normal'] }, { requested: [] }, { members: [...members, members[0]], requested: [...requested, 'normal'] },
    { limit: 11 }, { verify: () => assert.fail('inconsistent frame index') },
    { check: count => assert.ok(count < 1, 'stale task') },
  ]) {
    await assert.rejects(saveSpriteGroup({ ...options, ...changes }), assert.AssertionError)
    assert.deepEqual(await readdir(output), [])
  }
  await assert.rejects(saveSpriteGroup({
    ...options, verify: async group => {
      await options.verify(group)
      await writeFile(join(output, 'map.json'), 'collision', { flag: 'wx' })
    },
  }), error => {
    assert.deepEqual(error.saved, ['normal'])
    assert.equal(error.cause.code, 'EEXIST')
    return true
  })
  assert.equal(await readFile(join(output, 'map.json'), 'utf8'), 'collision')
  assert.equal(await readFile(join(output, 'map.png'), 'utf8'), 'normal')
  await assert.rejects(saveSpriteGroup(options), /output_collision/)
})

test('split delivery rejects missing and reordered groups, records partial creates without overwriting', async t => {
  const output = await mkdtemp(join(tmpdir(), 'webify-split-'))
  t.after(() => rm(output, { recursive: true, force: true }))
  const requested = ['part-1', 'part-2']
  const members = requested.map(kind => ({ kind, name: kind + '.pdf' }))
  const options = {
    output, members, requested, limit: 12, deadline: performance.now() + 5000,
    async receive({ kind }) {
      const file = join(output, 'candidate')
      await writeFile(file, kind, { flag: 'wx' })
      return { path: () => file, failure: () => null, delete: () => unlink(file), cancel() {} }
    },
    check() {},
    async verify(group) {
      assert.deepEqual([...group.keys()], requested)
      assert.deepEqual(await readdir(output), [])
      await writeFile(join(output, 'part-2.pdf'), 'existing', { flag: 'wx' })
    },
  }
  for (const changes of [
    { members: members.slice(1) }, { requested: [...requested].reverse(), members: [...members].reverse() },
    { check: count => assert.ok(count < 1) }, { verify: () => assert.fail('wrong source page') },
  ]) {
    await assert.rejects(savePdfGroup({ ...options, ...changes }), assert.AssertionError)
    assert.deepEqual(await readdir(output), [])
  }
  await assert.rejects(savePdfGroup(options), error => {
    assert.deepEqual(error.saved, ['part-1'])
    assert.equal(error.cause.code, 'EEXIST')
    return true
  })
  assert.equal(await readFile(join(output, 'part-1.pdf'), 'utf8'), 'part-1')
  assert.equal(await readFile(join(output, 'part-2.pdf'), 'utf8'), 'existing')
})
