import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const budgetBytes = 2 * 1024 * 1024
const durationMs = 4000
const toleranceMs = 100
const start = 1000
const end = 3000
const decodeOptions = { timeout: 15000, maxBuffer: 256 * 1024 }

// A monotonic luminance marker identifies the source time of every frame.
// Native FFmpeg only generates the fixture and decodes files for independent checks.
export function makeVideo(input, audit = false) {
  const path = join(input, audit ? 'MCP_SYNTH_video.mp4' : 'video.mp4')
  execFileSync('ffmpeg', [
    '-nostdin', '-n', '-v', 'error', '-f', 'lavfi', '-i', "nullsrc=s=320x180:r=30:d=4,geq=lum='24+1.6*N':cb='128':cr='128'",
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=4',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', '10', '-c:a', 'aac', '-movflags', '+faststart', path,
  ], decodeOptions)
  return path
}

export function verifyTrimmed(path, startMs, endMs) {
  const file = lstatSync(path)
  assert.ok(file.isFile() && file.size > 0 && file.size <= budgetBytes)
  assert.match(readFileSync(path).toString('ascii', 4, 12), /^ftyp(?:isom|iso2|mp4[12])$/)
  const { format, streams } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries', 'stream=codec_name,duration,width,height,start_time:format=format_name,duration', '-of', 'json', path,
  ], decodeOptions))
  assert.ok(format.format_name.split(',').includes('mp4'))
  assert.deepEqual(streams.map(stream => stream.codec_name), ['h264', 'aac'])
  assert.deepEqual([streams[0].width, streams[0].height], [320, 180])
  for (const track of [format, ...streams]) assert.ok(Math.abs(Number(track.duration) * 1000 - (endMs - startMs)) <= toleranceMs)
  for (const track of streams) assert.ok(Math.abs(Number(track.start_time) * 1000) <= toleranceMs)
  const luma = execFileSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-xerror', '-protocol_whitelist', 'file,pipe', '-i', path,
    '-map', '0:v:0', '-vf', 'crop=2:2:0:0,extractplanes=y', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1',
    '-map', '0:a:0', '-f', 'null', '-',
  ], decodeOptions)
  const frames = luma.length / 4
  assert.ok(Number.isInteger(frames) && frames > 0)
  const timestamp = frame => Math.round((luma[frame * 4] - 24) / 1.6 * 1000 / 30)
  for (let i = 0; i < frames; i++) assert.ok(Math.abs(timestamp(i) - (startMs + i * 1000 / 30)) <= toleranceMs)
  const measuredStartMs = timestamp(0)
  const measuredEndMs = Math.round(timestamp(frames - 1) + 1000 / 30)
  assert.ok(Math.abs(measuredEndMs - endMs) <= toleranceMs)
  return { bytes: file.size, durationMs: Math.round(Number(format.duration) * 1000), tracks: ['h264', 'aac'], frames, measuredStartMs, measuredEndMs, toleranceMs }
}

function timecode(ms) {
  assert.ok(Number.isSafeInteger(ms) && ms >= 0 && ms <= durationMs)
  return new Date(ms).toISOString().slice(11, 23)
}

async function expectAttributes(locator, values) {
  const observed = await locator.evaluate((element, names) => names.map(name => element.getAttribute('data-agent-' + name)), Object.keys(values))
  assert.deepEqual(observed, Object.values(values).map(value => value === null ? null : String(value)), 'Expected ' + JSON.stringify(values))
}

async function waitState({ root, page, control, check }, step, remainingMs = step.timeoutMs) {
  const handle = await root.elementHandle()
  const allowed = step.state === 'ready' ? 'reading' : step.whileState
  try {
    const timeout = Math.min(step.timeoutMs, remainingMs)
    assert.ok(timeout > 0, 'A zero Playwright timeout would disable the deadline')
    await page.waitForFunction(({ element, allowed }) => !element.isConnected || element.dataset.agentState !== allowed, { element: handle, allowed }, { timeout })
    check()
    await expectAttributes(root, { state: step.state, error: null })
  }
  catch (cause) {
    check()
    if (await root.getAttribute('data-agent-state') === allowed) await control(step.cancelTarget).click({ timeout: 2000 })
    throw cause
  }
  finally { await handle.dispose() }
}

async function assertAbsent({ root, control }) {
  await expectAttributes(root, { outcome: null })
  for (const id of ['result', 'download']) assert.equal(await control(id).count(), 0)
}

async function confirmRange({ control, root }) {
  await expectAttributes(root, {
    'effective-start-ms': start, 'effective-end-ms': end, 'effective-selection': 'free',
    'effective-mode': 'precise', 'effective-action': 'keep', 'duration-ms': durationMs,
  })
  assert.equal(await control('start').inputValue(), timecode(start))
  assert.equal(await control('end').inputValue(), timecode(end))
  for (const id of ['selection-free', 'action-keep', 'mode-precise']) assert.ok(await control(id).isChecked())
}

async function confirmResult(session, targets) {
  const { root, control, check } = session
  check()
  await confirmRange(session)
  const binding = { 'input-revision': 1, 'execution-id': 1, 'applied-start-ms': start, 'applied-end-ms': end, 'applied-action': 'keep', 'applied-mode': 'precise', outcome: 'trimmed' }
  await expectAttributes(root, { ...binding, state: 'completed', error: null, 'execution-revision': 1 })
  for (const target of targets) {
    const item = control(target)
    await expectAttributes(item, binding)
    assert.ok(Math.abs(Number(await item.getAttribute('data-agent-output-duration-ms')) - (end - start)) <= toleranceMs)
  }
  assert.ok(await control('download').isEnabled())
}

// Keep the real encode and cancel control. For the deadline case only, withhold
// the matching reply so the host must stop a job that is still processing.
async function cancelAfterDispatch(session, step, wait, reason) {
  const { page, control, root } = session
  const button = control(wait.cancelTarget)
  const [worker] = page.workers()
  assert.equal(page.workers().length, 1)
  const gate = await root.evaluateHandle((element, { cancel, reason }) => {
    const state = { held: false }
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, ...args) {
      const result = post.call(this, message, ...args)
      if (message.type === 'EXEC' && message.data.args.includes('-filter_complex')) {
        Worker.prototype.postMessage = post
        if (reason === 'timeout') {
          // Intercept the registered FFmpeg handler itself. An additional
          // listener can run after the promise has already been resolved.
          const receive = this.onmessage
          this.onmessage = (event) => {
            if (event.data.type !== 'EXEC' || event.data.id !== message.id) return receive.call(this, event)
            this.onmessage = receive
            state.held = true
          }
          return result
        }
        queueMicrotask(() => {
          if (element.dataset.agentState === 'processing' && element.dataset.agentExecutionId === '1') {
            element.querySelector('[data-agent-id="' + cancel + '"]').click()
          }
        })
      }
      return result
    }
    return state
  }, { cancel: wait.cancelTarget, reason })
  const remainingMs = 100
  async function submitOnce() {
    await control(step.target).click()
    if (reason !== 'timeout') return
    await page.waitForFunction(state => state.held, gate, { timeout: 10000 })
    await expectAttributes(root, { state: 'processing', 'execution-id': 1, 'execution-revision': 1, stage: 'exporting' })
    await assertAbsent(session)
    await assert.rejects(waitState(session, wait, remainingMs), { name: 'TimeoutError' })
  }
  try { await Promise.all([worker.waitForEvent('close', { timeout: 15000 }), submitOnce()]) }
  finally { await gate.dispose() }
  assert.equal(await button.count(), 0)
  await expectAttributes(root, { state: 'cancelled', 'input-revision': 1, 'execution-id': 1, 'execution-revision': 1 })
  return reason === 'timeout' ? { timedOut: true, remainingMs } : { cancelled: true }
}

async function exercise(session, cancel) {
  const { root, control, recipe, input, output, download, check } = session
  const path = makeVideo(input, true)
  const original = readFileSync(path)
  const file = recipe.inputs.file
  const limit = Number(await root.getAttribute('data-agent-byte-limit'))
  assert.ok(limit <= file.maxBytes && original.length >= file.minBytes && original.length <= Math.min(limit, budgetBytes))
  assert.ok(file.mimeTypes.includes('video/mp4') && 320 * 180 <= file.maxPixels && durationMs <= 5000)
  assert.notEqual(input, output)
  await expectAttributes(root, { 'input-revision': 0, 'execution-id': 0 })
  const completed = recipe.steps.find(step => step.state === 'completed')
  let saved, targets, verification
  const actions = []
  for (const step of recipe.steps.slice(3)) {
    check()
    actions.push(step.action)
    switch (step.action) {
      case 'select_files':
        await control(step.target).setInputFiles(path)
        break
      case 'wait_for':
        await waitState(session, step)
        if (step.state === 'ready') {
          await expectAttributes(root, { 'input-revision': 1, 'execution-id': 0, 'duration-ms': durationMs, 'input-type': 'video/mp4' })
          await assertAbsent(session)
        }
        else await expectAttributes(root, { 'input-revision': 1, 'execution-id': 1, 'execution-revision': 1 })
        break
      case 'set_parameter': {
        const target = control(step.target)
        if (step.commit === 'check') {
          assert.equal(await target.inputValue(), recipe.parameters[step.parameter].fixed)
          await target.check()
        }
        else {
          assert.equal(step.commit, 'fill')
          await target.fill(timecode({ 'range.start': start, 'range.end': end }[step.parameter]))
        }
        break
      }
      case 'verify':
        if (step.targets) {
          targets = step.targets
          await confirmResult(session, targets)
        }
        else if (step.readBack) await confirmRange(session)
        else {
          const rule = recipe.parameters.range
          assert.equal(rule.unit, 'milliseconds')
          assert.ok(start >= rule.min && start < end && end <= Math.min(rule.max, Number(await root.getAttribute('data-agent-duration-ms'))))
          assert.ok(await control('mode-precise').isEnabled())
        }
        break
      case 'click':
        await confirmRange(session)
        await expectAttributes(root, { state: 'ready', 'input-revision': 1, 'execution-id': 0 })
        if (cancel) {
          const stopped = await cancelAfterDispatch(session, step, completed, cancel)
          await assertAbsent(session)
          await control('replace-input').setInputFiles(path)
          await waitState(session, recipe.steps.find(item => item.state === 'ready'))
          await expectAttributes(root, { 'input-revision': 2, 'execution-id': 1, 'execution-revision': 1, 'applied-mode': null })
          await assertAbsent(session)
          assert.ok(readFileSync(path).equals(original))
          return { actions, ...stopped, workerClosed: true, reselected: true }
        }
        await control(step.target).click()
        break
      case 'download':
        await confirmResult(session, targets)
        saved = await download(control(step.target), 'trim.mp4', step.timeoutMs)
        break
      case 'verify_file': {
        await confirmResult(session, targets)
        assert.equal(recipe.output.durationToleranceMs, toleranceMs)
        const result = join(output, 'trim.mp4')
        assert.ok(readFileSync(result).equals(saved))
        assert.ok(readFileSync(path).equals(original))
        verification = verifyTrimmed(result, start, end)
        break
      }
      default: assert.fail('Unexpected video step')
    }
  }
  assert.ok(verification)
  for (const ms of [2000, start]) {
    await control('start').fill(timecode(ms))
    await expectAttributes(root, { state: 'stale', 'input-revision': 1, 'execution-id': 1 })
    await assertAbsent(session)
  }
  return { actions, ...verification, startMs: start, endMs: end, staleAfterRestore: true, sourceIntact: true }
}

export async function runVideo(trial) {
  await trial('video-trimmer', session => exercise(session, false), { normal: false })
  await trial('video-trimmer', session => exercise(session, 'cancel'), { normal: false })
  await trial('video-trimmer', session => exercise(session, 'timeout'), { normal: false })
  await trial('video-trimmer', async (session) => {
    const { control, root, recipe, input, page } = session
    await control('source-file').setInputFiles(makeVideo(input, true))
    await waitState(session, recipe.steps.find(step => step.state === 'ready'))
    await control('end').fill(timecode(0))
    assert.ok(await control('submit').isDisabled())
    await expectAttributes(root, { state: 'error', error: 'invalid_input' })
    await control('end').fill(timecode(end))
    assert.ok(await control('submit').isEnabled())
    const player = await root.locator('video').elementHandle()
    // The FFmpeg probe and the visible native player finish loading independently.
    await page.bringToFront()
    await page.waitForFunction(video => document.visibilityState === 'visible'
      && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.seeking, player, { timeout: 5000 })
    // Subscribe before the click. A short preview may finish before an after-click poll sees playback.
    let pausedAtMs
    const playback = await player.evaluateHandle((video) => {
      const state = { playing: false, advanced: false, pausedAt: null, error: null }
      video.addEventListener('playing', () => { state.playing = true })
      video.addEventListener('timeupdate', () => {
        if (!video.paused && video.currentTime > 0) state.advanced = true
      })
      video.addEventListener('pause', () => { state.pausedAt = video.currentTime })
      video.addEventListener('error', () => { state.error = video.error?.code })
      return state
    })
    await control('preview').click()
    try {
      await page.waitForFunction(state => state.error || state.pausedAt !== null, playback, { timeout: 5000 })
      const observed = await playback.jsonValue()
      assert.ok(observed.playing && observed.advanced && !observed.error)
      pausedAtMs = Math.round(observed.pausedAt * 1000)
      assert.ok(Math.abs(pausedAtMs - end) < 150)
    }
    catch (error) {
      console.error('Video playback', await playback.jsonValue(), await player.evaluate(v => ({
        paused: v.paused, time: v.currentTime, state: v.readyState, error: v.error?.code,
      })))
      throw error
    }
    finally {
      await playback.dispose()
      await player.dispose()
    }
    await control('reset').click()
    await expectAttributes(root, { state: 'idle' })
    return { invalidRangeRejected: true, recovered: true, previewControl: true, reset: true, pausedAtMs }
  }, { normal: true })
}
