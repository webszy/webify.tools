import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { EngineCall } from '../video-mute/ffmpegClient'
import type { ManagedVirtualFile } from '../video-mute/names'
import { interpretProbe } from '../video-mute/probeVideo'
import { analyzeLoudness, measureAudio, parseLoudnessLog, readLoudnessProbe, validateSource } from './analysis'
import { directionIssue, normalizationArgs, normalizeLoudness, validateLoudnessOutput, validateTarget } from './normalization'
import { VideoLoudnessError, type LoudnessEngine, type LoudnessMeasurement } from './types'

const measured: LoudnessMeasurement = { inputI: -24, inputTP: -15, inputLRA: 2, inputThresh: -34, targetOffset: 0.1 }
const record = '{"input_i":"-24.0","input_tp":"-15.0","input_lra":"0.0","input_thresh":"-34.0","target_offset":"0.1"}'

test('loudnorm parser uses genuine JSON and accepts zero LRA', () => {
  assert.deepEqual(parseLoudnessLog(`unrelated log\n${record}\nAborted()`), { ...measured, inputLRA: 0 })
  assert.equal(parseLoudnessLog(`${record}\n${record.replace('-24.0', '-16.2')}`).inputI, -16.2)
  for (const log of ['', record.slice(0, -1), record.replace('"-24.0"', 'null'), record.replace('"-24.0"', '"NaN"')]) assert.throws(() => parseLoudnessLog(log), { code: 'analysis-failed' })
  assert.throws(() => parseLoudnessLog(record.replace('"-24.0"', '"-inf"')), { code: 'silent' })
})

test('negative LUFS direction, already-at-target and target boundaries', () => {
  assert.equal(directionIssue(-24, -16, 'increase'), undefined)
  assert.equal(directionIssue(-10, -16, 'decrease'), undefined)
  assert.equal(directionIssue(-10, -16, 'increase'), 'direction')
  assert.equal(directionIssue(-24, -16, 'decrease'), 'direction')
  assert.equal(directionIssue(-16.1, -16, 'increase'), 'at-target')
  assert.equal(directionIssue(-15.9, -16, 'decrease'), 'at-target')
  for (const target of [-36, -5, -16, -23, -14]) assert.equal(validateTarget(target), true)
  for (const target of [-36.1, -4.9, NaN, Infinity]) assert.equal(validateTarget(target), false)
})

function command(command: string, args: string[]) {
  const run = spawnSync(command, args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024 })
  assert.equal(run.status, 0, `${command} ${args.join(' ')}\n${run.stderr}`)
  return run
}

/** Native FFmpeg supplies an independent integration check of the same commands. */
function harness(t: { after: (callback: () => void) => void }) {
  const directory = mkdtempSync(join(tmpdir(), 'loudness-engine-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const map = (args: readonly string[]) => args.map(arg => /^(input|output)\.(mp4|webm|bin)$|^probe-(input|output)\.json$/.test(arg) ? join(directory, arg) : arg)
  const run = (commandName: string, args: readonly string[], options?: EngineCall) => {
    const result = spawnSync(commandName, map(args), { encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024 })
    for (const message of result.stderr.split('\n')) options?.onLog?.(message)
    return result.status ?? 1
  }
  const engine: LoudnessEngine = {
    loaded: true,
    async load() {},
    async writeFile(name, bytes) { writeFileSync(join(directory, name), bytes) },
    async readFile(name) { return new Uint8Array(readFileSync(join(directory, name))) },
    async readText(name) { return readFileSync(join(directory, name), 'utf8') },
    async deleteFile(name) { unlinkSync(join(directory, name)) },
    async exec(args, options) { return run('ffmpeg', args, options) },
    async ffprobe(args, options) { return run('ffprobe', args, options) },
    async listDir() { return [] },
    terminate() {},
  }
  const fixture = (target: number, container: 'mp4' | 'webm' = 'mp4', audio = true, silent = false) => {
    const name = join(directory, `fixture-${target}-${audio}-${silent}.${container}`)
    command('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10:d=4',
      ...(audio ? ['-f', 'lavfi', '-i', silent ? 'anullsrc=r=48000:cl=mono:d=4' : 'sine=frequency=440:duration=4'] : []),
      '-c:v', container === 'mp4' ? 'libx264' : 'libvpx', ...(container === 'mp4' ? ['-pix_fmt', 'yuv420p'] : ['-b:v', '100k']),
      ...(audio ? ['-af', `loudnorm=I=${target}:TP=-2:LRA=11`, '-ar', '48000', '-c:a', container === 'mp4' ? 'aac' : 'libopus', '-b:a', '192k', '-shortest'] : ['-an']), name])
    return new Uint8Array(readFileSync(name))
  }
  return { directory, engine, fixture }
}

test('native commands raise −24 to −16 and lower −10 to −16, preserve video packets and sync', async (t) => {
  const { directory, engine, fixture } = harness(t)
  for (const [original, mode] of [[-24, 'increase'], [-10, 'decrease']] as const) {
    const bytes = fixture(original)
    const analysis = await analyzeLoudness(bytes, engine)
    assert.ok(Math.abs(analysis.measurement.inputI - original) < 0.5)
    const output = await normalizeLoudness(bytes, analysis, -16, mode, engine)
    assert.ok(Math.abs(output.actual.inputI + 16) < 0.5, JSON.stringify(output.actual))
    assert.ok(output.actual.inputTP <= -1.5)
    assert.equal(validateLoudnessOutput(analysis.source, output.summary), true)
    const sourcePath = join(directory, 'source.mp4')
    const outputPath = join(directory, 'result.mp4')
    writeFileSync(sourcePath, bytes)
    writeFileSync(outputPath, output.bytes)
    const hash = (path: string) => command('ffmpeg', ['-v', 'error', '-i', path, '-map', '0:v:0', '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-']).stdout.trim()
    assert.equal(hash(sourcePath), hash(outputPath), 'video packets must be identical')
    command('ffmpeg', ['-v', 'error', '-i', outputPath, '-f', 'null', '-'])
    const streams = JSON.parse(command('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', outputPath]).stdout).streams as { codec_type: string, start_time?: string, sample_rate?: string }[]
    assert.equal(streams.find(stream => stream.codec_type === 'audio')?.sample_rate, '48000')
    const starts = streams.map(stream => Number(stream.start_time ?? 0))
    assert.ok(Math.max(...starts) - Math.min(...starts) <= 0.05)
  }
})

test('custom targets are reanalyzed and WebM uses Opus with video stream copy', async (t) => {
  const { engine, fixture } = harness(t)
  const bytes = fixture(-26, 'webm')
  const analysis = await analyzeLoudness(bytes, engine)
  const output = await normalizeLoudness(bytes, analysis, -18.5, 'increase', engine)
  assert.ok(Math.abs(output.actual.inputI + 18.5) < 0.5)
  assert.equal(output.summary.codec, 'vp8')
  assert.deepEqual(output.summary.audioCodecs, ['opus'])
})

test('analysis and export select the default audio track even when it is second', async (t) => {
  const { directory, engine } = harness(t)
  const sourcePath = join(directory, 'second-default-audio.mp4')
  command('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10:d=4',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=4',
    '-map', '0:v:0', '-map', '1:a:0', '-map', '2:a:0', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-filter:a:0', 'loudnorm=I=-28:TP=-2:LRA=11', '-filter:a:1', 'loudnorm=I=-10:TP=-2:LRA=11',
    '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-disposition:a:0', '0', '-disposition:a:1', 'default', '-shortest', sourcePath])
  const bytes = new Uint8Array(readFileSync(sourcePath))
  const analysis = await analyzeLoudness(bytes, engine)
  assert.equal(analysis.source.audioCount, 2)
  assert.equal(analysis.primaryAudioStreamIndex, 2)
  assert.ok(Math.abs(analysis.measurement.inputI + 10) < 0.5, 'measurement must use the second, default audio track')
  const output = await normalizeLoudness(bytes, analysis, -16, 'decrease', engine)
  assert.equal(output.summary.audioCount, 1)
  assert.ok(Math.abs(output.original.inputI + 10) < 0.5)
  assert.ok(Math.abs(output.actual.inputI + 16) < 0.5)
  const outputPath = join(directory, 'selected-track.mp4')
  writeFileSync(outputPath, output.bytes)
  const decoded = spawnSync('ffmpeg', ['-v', 'error', '-i', outputPath, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 4 * 1024 * 1024 })
  assert.equal(decoded.status, 0, decoded.stderr.toString())
  // Count positive zero crossings in the middle two seconds. Loudness alone
  // cannot prove whether the 440 Hz or the default 880 Hz content was exported.
  let crossings = 0
  for (let sample = 24_001; sample < 120_000; sample++) {
    if (decoded.stdout.readFloatLE((sample - 1) * 4) <= 0 && decoded.stdout.readFloatLE(sample * 4) > 0) crossings++
  }
  assert.ok(Math.abs(crossings / 2 - 880) < 5, `wrong exported audio content: ${crossings / 2} Hz`)
})

test('primary audio falls back to first stream when no default is marked', async () => {
  const body = JSON.stringify({
    streams: [
      { index: 0, codec_type: 'video', codec_name: 'h264', width: 64, height: 64, duration: '4' },
      { index: 3, codec_type: 'audio', codec_name: 'aac', duration: '4', disposition: { default: 0 } },
      { index: 7, codec_type: 'audio', codec_name: 'aac', duration: '4', disposition: { default: 0 } },
    ],
    format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '4', tags: { major_brand: 'isom' } },
  })
  const engine = { async deleteFile() {}, async ffprobe() { return 0 }, async readText() { return body } } as unknown as LoudnessEngine
  assert.equal((await readLoudnessProbe(engine, 'input.mp4', false)).primaryAudioStreamIndex, 3)
})

test('high crest audio is dynamically normalized and the decoded export respects true peak', async (t) => {
  const { directory, engine } = harness(t)
  const path = join(directory, 'transients.mp4')
  command('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10:d=4', '-f', 'lavfi', '-i', 'aevalsrc=if(lt(mod(t\\,1)\\,0.004)\\,0.85\\,0.005*sin(2*PI*440*t)):s=48000:d=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', path])
  const bytes = new Uint8Array(readFileSync(path))
  const analysis = await analyzeLoudness(bytes, engine)
  assert.ok(analysis.measurement.inputTP + (-16 - analysis.measurement.inputI) > -1.5, 'plain gain would exceed the true-peak ceiling')
  const output = await normalizeLoudness(bytes, analysis, -16, 'increase', engine)
  assert.equal(output.normalization, 'dynamic')
  assert.ok(output.actual.inputTP <= -1.5, JSON.stringify(output.actual))
  assert.ok(output.actual.inputI > analysis.measurement.inputI)
  assert.equal(output.limited, Math.abs(output.actual.inputI + 16) > 0.5)
})

test('input duration and output stream integrity are bounded', () => {
  const source = { container: 'mp4', codec: 'h264', width: 64, height: 64, audioCount: 1, duration: 601 } as Parameters<typeof validateSource>[0]
  assert.throws(() => validateSource(source), { code: 'too-long' })
  source.duration = undefined
  assert.throws(() => validateSource(source), { code: 'analysis-failed' })
  source.duration = 4
  const output = { ...source, videoCount: 1, subtitleCount: 0, dataCount: 0, audioCodecs: ['aac'] }
  assert.equal(validateLoudnessOutput(source, output), true)
  assert.equal(validateLoudnessOutput(source, { ...output, duration: 2 }), false)
  assert.equal(validateLoudnessOutput(source, { ...output, width: 128 }), false)
  assert.equal(validateLoudnessOutput(source, { ...output, audioCount: 0 }), false)
})

test('short video cannot hide an over-limit audio/container duration from loudnorm', async (t) => {
  const { directory, engine } = harness(t)
  const path = join(directory, 'long-audio.mp4')
  command('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10:d=1', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono:d=601', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '32k', path])
  const body = command('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path]).stdout
  const sharedSummary = interpretProbe(0, body)
  assert.equal(sharedSummary.ok, true)
  if (!sharedSummary.ok) assert.fail('unreachable')
  assert.equal(sharedSummary.summary.duration, 1, 'existing mute parser still exposes the short video length')
  engine.exec = async () => assert.fail('over-limit audio must be rejected before loudnorm decodes it')
  await assert.rejects(analyzeLoudness(new Uint8Array(readFileSync(path)), engine), { code: 'too-long' })
})

test('each raw audio/video stream duration is capped even if format duration is short', async () => {
  for (const type of ['audio', 'video'] as const) {
    const body = JSON.stringify({
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 64, height: 64, duration: '1' },
        { codec_type: 'audio', codec_name: 'aac', duration: type === 'audio' ? '601' : '1' },
        ...(type === 'video' ? [{ codec_type: 'video', codec_name: 'h264', width: 64, height: 64, duration: '601' }] : []),
      ],
      format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '1', tags: { major_brand: 'isom' } },
    })
    const engine = { async deleteFile() {}, async ffprobe() { return 0 }, async readText() { return body } } as unknown as LoudnessEngine
    await assert.rejects(readLoudnessProbe(engine, 'input.mp4', false), { code: 'too-long' })
  }
})

test('no audio, silence, corrupt payload and unsupported codec fail with recoverable codes', async (t) => {
  const { directory, engine, fixture } = harness(t)
  await assert.rejects(analyzeLoudness(fixture(-24, 'mp4', false), engine), { code: 'no-audio' })
  await assert.rejects(analyzeLoudness(fixture(-24, 'mp4', true, true), engine), { code: 'silent' })
  const good = fixture(-24)
  await assert.rejects(analyzeLoudness(good.subarray(0, 80), engine), { code: 'corrupt' })
  await assert.rejects(analyzeLoudness(new Uint8Array(80), engine), { code: 'unsupported' })
  const unsupported = join(directory, 'mpeg4.mp4')
  writeFileSync(join(directory, 'source.mp4'), good)
  command('ffmpeg', ['-y', '-v', 'error', '-i', join(directory, 'source.mp4'), '-c:v', 'mpeg4', '-c:a', 'copy', unsupported])
  await assert.rejects(analyzeLoudness(new Uint8Array(readFileSync(unsupported)), engine), { code: 'unsupported' })
  assert.ok((await analyzeLoudness(good, engine)).measurement.inputI < -23, 'engine remains reusable after failures')
})

test('direction rejection never executes a normalization command; cancellation cleans all temporary files', async () => {
  const controller = new AbortController()
  const deleted: ManagedVirtualFile[] = []
  const engine = {
    async deleteFile(name: ManagedVirtualFile) { deleted.push(name) },
    async exec() { assert.fail('direction or cancelled task must never run') },
  } as unknown as LoudnessEngine
  const analysis = { measurement: measured, source: { container: 'mp4' } } as Parameters<typeof normalizeLoudness>[1]
  await assert.rejects(normalizeLoudness(new Uint8Array(), analysis, -26, 'increase', engine), { code: 'direction' })
  controller.abort()
  await assert.rejects(analyzeLoudness(new Uint8Array(), engine, { signal: controller.signal }), { code: 'cancelled' })
  assert.ok(deleted.includes('input.mp4') && deleted.includes('output.webm') && deleted.includes('probe-output.json'))
})

test('measurement rejects partial decode even if FFmpeg emits a finite JSON result', async () => {
  const engine = {
    async exec(_args: string[], options: EngineCall) {
      options.onLog?.('Error while decoding stream #0:1: Invalid data found when processing input')
      options.onLog?.(record)
      return -1
    },
  } as unknown as LoudnessEngine
  await assert.rejects(measureAudio(engine, 'input.mp4'), { code: 'analysis-failed' })
})

test('normalization filter includes measured pass values and never re-encodes video', () => {
  const source = { container: 'mp4', videoStreamIndex: 0 } as Parameters<typeof normalizationArgs>[2]
  const args = normalizationArgs('input.mp4', 'output.mp4', source, measured, -16, -2)
  assert.equal(args[args.indexOf('-c:v') + 1], 'copy')
  assert.match(args[args.indexOf('-af') + 1]!, /measured_I=-24:measured_TP=-15:measured_LRA=2:measured_thresh=-34:offset=0.1:linear=true/)
  assert.throws(() => normalizationArgs('input.mp4', 'output.mp4', source, measured, NaN, -2), VideoLoudnessError)
})
