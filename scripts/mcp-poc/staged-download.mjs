import assert from 'node:assert/strict'
import { lstat, open, readFile, unlink } from 'node:fs/promises'
import { basename, join } from 'node:path'

// Playwright owns the temporary file in the isolated browser context.
// Only validated bytes may cross into the authorized output directory.
async function readCandidate({ item, name, limit, deadline, verify }) {
  let bytes, timer
  try {
    assert.equal(basename(name), name)
    assert.match(name, /^[\w-]+\.[a-z0-9]+$/i)
    const remaining = deadline - performance.now()
    assert.ok(remaining > 0, 'Download timed out')
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Download verification timed out')), remaining)
    })
    assert.equal(await Promise.race([item.failure(), expired]), null)
    const file = await item.path()
    const info = await lstat(file)
    assert.ok(info.isFile() && info.size > 0 && info.size <= limit)
    bytes = await readFile(file)
    assert.equal(bytes.length, info.size)
    if (verify) await Promise.race([verify(bytes), expired])
  }
  finally {
    clearTimeout(timer)
    if (!bytes) await item.cancel()
    await item.delete()
  }

  return bytes
}

export async function saveCheckedFile(options) {
  const { check, deadline, name, output } = options
  assert.equal(typeof options.verify, 'function')
  const bytes = await readCandidate(options)
  await check()
  assert.ok(performance.now() < deadline, 'Download timed out')
  return writeChecked(join(output, name), bytes, async () => {
    await check()
    assert.ok(performance.now() < deadline, 'Delivery timed out')
  })
}

async function writeChecked(target, bytes, afterReadBack) {
  const handle = await open(target, 'wx+', 0o600)
  // Keep the created inode open throughout verification. A replaced path
  // must never be read as a delivery or removed during failure cleanup.
  async function sameFile() {
    const created = await handle.stat({ bigint: true })
    const current = await lstat(target, { bigint: true }).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    return current?.dev === created.dev && current.ino === created.ino
  }
  try {
    await handle.writeFile(bytes)
    const copy = Buffer.alloc(bytes.length)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(copy, offset, bytes.length - offset, offset)
      assert.ok(bytesRead > 0, 'Truncated delivery')
      offset += bytesRead
    }
    assert.ok(bytes.equals(copy) && (await handle.stat()).size === bytes.length, 'Disk readback mismatch')
    if (afterReadBack) await afterReadBack()
    assert.ok(await sameFile(), 'Delivery target changed')
    return bytes
  }
  catch (error) {
    if (await sameFile()) await unlink(target)
    throw error
  }
  finally { await handle.close() }
}

// Keep each supported manifest closed. All tools stage and check the entire
// authorized group before the first exclusive create.
export function saveSpriteGroup(options) {
  return saveGroup(options, 3, ({ kind, name }) => {
    assert.ok(['normal', 'color', 'frames'].includes(kind))
    assert.match(name, kind === 'frames' ? /^[\w-]+\.json$/ : /^[\w-]+\.png$/)
  })
}

export function savePdfGroup(options) {
  return saveGroup(options, 100, ({ kind, name }, index) => {
    assert.equal(kind, 'part-' + (index + 1))
    assert.equal(name, kind + '.pdf')
  })
}

export function saveFrameGroup(options) {
  return saveGroup(options, 100, ({ kind, name }) => {
    assert.match(kind, /^frame-(?:[1-9]\d?|100)$/)
    assert.equal(name, kind + '.jpg')
  })
}

async function saveGroup({ output, members, requested, limit, deadline, receive, verify, check }, maxCount, authorize) {
  assert.ok(Array.isArray(requested) && requested.length > 0 && requested.length <= maxCount)
  assert.equal(new Set(requested).size, requested.length)
  assert.deepEqual(members.map(member => member.kind), requested)
  assert.ok(Number.isSafeInteger(limit) && limit > 0)
  const names = new Set()
  for (const [index, member] of members.entries()) {
    authorize(member, index)
    const { name } = member
    assert.ok(!names.has(name.toLowerCase()))
    names.add(name.toLowerCase())
    // Catch known conflicts before any clicks. wx still guards against races.
    const existing = await lstat(join(output, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    assert.ok(!existing, 'output_collision')
  }
  const candidates = new Map()
  const saved = []
  async function current() {
    await check(candidates.size)
    assert.ok(performance.now() < deadline, 'Delivery timed out')
  }
  for (const member of members) {
    await current()
    assert.ok(limit > 0, 'resource_limit')
    const timeout = Math.ceil(deadline - performance.now())
    assert.ok(timeout > 0, 'Download timed out')
    const item = await receive(member, timeout)
    const bytes = await readCandidate({ item, name: member.name, limit, deadline })
    limit -= bytes.length
    candidates.set(member.kind, bytes)
  }
  await current()
  let timer
  try {
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Group verification timed out')), deadline - performance.now())
    })
    await Promise.race([verify(new Map(candidates)), expired])
  }
  finally { clearTimeout(timer) }
  await current()
  // There is no filesystem transaction. Report exactly which verified files
  // crossed the boundary if a later create or post-save check fails.
  try {
    for (const { kind, name } of members) {
      await writeChecked(join(output, name), candidates.get(kind))
      saved.push(kind)
      await current()
    }
  }
  catch (cause) {
    throw Object.assign(new Error('Group delivery stopped', { cause }), { saved })
  }
  return candidates
}
