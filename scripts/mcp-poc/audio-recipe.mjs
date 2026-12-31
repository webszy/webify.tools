import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expectAttributes, expectNoResult, submitAndCancel, waitForState } from './recipe-dom.mjs'

const opts = { timeout: 10000, maxBuffer: 1024 * 1024 }
export function checkAudioHost() {
  execFileSync('ffmpeg', ['-version'], opts)
  execFileSync('ffprobe', ['-version'], opts)
}

// Each second has its own frequency. Compare all retained samples, including the join.
function fixture(input) {
  const path = join(input, 'MCP_SYNTH_audio.wav')
  const pcm = Buffer.alloc(4 * 48000 * 2)
  for (let i = 0; i < 4 * 48000; i++) {
    const frequency = 300 + Math.floor(i / 48000) * 120
    pcm.writeInt16LE(Math.round(10000 * Math.sin(2 * Math.PI * frequency * i / 48000)), i * 2)
  }
  execFileSync('ffmpeg', ['-v', 'error', '-n', '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', 'pipe:0', path], { ...opts, input: pcm })
  return { path, pcm, original: readFileSync(path) }
}

async function exercise(session, action, cancel = false) {
  const { recipe, root, control, input, deliver, identity } = session
  const { path, pcm, original } = fixture(input)
  const file = recipe.inputs.file
  const cap = Number(await root.getAttribute('data-agent-byte-limit'))
  assert.ok([file.maxBytes, file.conservativeMaxBytes].includes(cap))
  assert.ok(original.length <= Math.min(cap, opts.maxBuffer) && original.length >= file.minBytes)
  assert.ok(file.mimeTypes.includes('audio/wav') && recipe.parameters.action.options.includes(action))
  const expected = action === 'keep' ? pcm.subarray(96000, 288000) : Buffer.concat([pcm.subarray(0, 96000), pcm.subarray(288000)])
  assert.ok(expected.length + 78 < cap)
  const ready = recipe.steps.find(s => s.state === 'ready')
  const done = recipe.steps.find(s => s.state === 'completed')
  const submit = recipe.steps.find(s => s.action === 'click')
  const time = { start: '00:00:01.000', end: '00:00:03.000' }
  await control(recipe.steps[3].target).setInputFiles(path)
  await waitForState(session, ready)
  await expectAttributes(root, { 'input-revision': 1, 'execution-id': 0, 'duration-ms': 4000, 'input-type': 'audio/wav' })
  await expectNoResult(session)
  for (const step of recipe.steps.filter(s => s.action === 'set_parameter')) {
    if (step.commit === 'fill') await control(step.target).fill(time[step.target])
    else if (step.commit === 'check') await control(recipe.parameters.action.targets[recipe.parameters.action.options.indexOf(action)]).check()
    else {
      assert.equal(step.commit, 'select')
      await control(step.target).selectOption(recipe.parameters.format.fixed)
    }
  }
  await identity()
  for (const [id, value] of Object.entries(time)) assert.equal(await control(id).inputValue(), value)
  assert.ok(await control('action-' + action).isChecked())
  assert.equal(await control('format').inputValue(), 'wav')
  const effective = {
    'effective-start-ms': 1000, 'effective-end-ms': 3000, 'effective-action': action,
    'effective-format': 'wav', 'effective-gain': 100, 'effective-fade-in': false, 'effective-fade-out': false,
  }
  await expectAttributes(root, { ...effective, 'effective-bitrate': null, 'input-revision': 1, 'execution-id': 0, state: 'ready' })
  if (cancel) {
    await submitAndCancel(session, submit, done)
    await expectNoResult(session, { state: 'cancelled' })
    assert.deepEqual(readFileSync(path), original)
    return { cancelled: true, workerClosed: true }
  }
  await control(submit.target).click()
  await waitForState(session, done)
  const applied = Object.fromEntries(Object.entries(effective).map(([key, value]) => [key.replace('effective-', 'applied-'), value]))
  const confirmed = { ...applied, 'execution-id': 1, 'input-revision': 1, 'execution-revision': 1, outcome: 'trimmed', 'output-duration-ms': 2000 }
  await expectAttributes(root, confirmed)
  const size = Number(await root.getAttribute('data-agent-output-bytes'))
  assert.ok(size > 0 && size < opts.maxBuffer)
  const bytes = await deliver(control('download'), 'clip.wav', recipe.steps.at(-2), bytes => {
    assert.equal(bytes.length, size)
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE')
    const media = { ...opts, input: bytes }
    const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'json', 'pipe:0'], media))
    assert.deepEqual(streams, [{ codec_name: 'pcm_s16le', sample_rate: '48000', channels: 1 }])
    const decoded = execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', 'pipe:0', '-f', 's16le', 'pipe:1'], media)
    assert.ok(decoded.equals(expected), 'PCM must match the retained source samples')
    assert.deepEqual(readFileSync(path), original)
  })
  assert.equal(bytes.length, size)
  await expectAttributes(root, confirmed)
  await control('start').fill('00:00:02.000')
  await control('start').fill(time.start)
  await expectNoResult(session, { state: 'ready' })
  await control('replace-input').setInputFiles({ name: 'bad.wav', mimeType: 'audio/wav', buffer: Buffer.from('bad') })
  await waitForState(session, ready, { error: 'input_read_failed' })
  await expectNoResult(session, { 'input-revision': 2 })
  await control('reset').click()
  await expectAttributes(root, { state: 'idle' })
  return { action, duration: 2000, samplesVerified: expected.length / 2, staleRejected: true, invalidReplacement: true }
}

export async function runAudio(trial) {
  await trial('audio-trimmer', session => exercise(session, 'keep'))
  await trial('audio-trimmer', session => exercise(session, 'remove'))
  await trial('audio-trimmer', session => exercise(session, 'keep', true))
  await trial('audio-trimmer', session => exercise(session, 'remove'), { normal: true })
}
