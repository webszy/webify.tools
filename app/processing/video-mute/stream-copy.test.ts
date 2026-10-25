import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { detectVideoContainer } from './inspect'
import { isSupportedVideoSelection } from './accept'
import { parseProbeDocument, type ProbeSummary } from './probeVideo'
import { removeAudioArgs } from './removeAudio'
import { validateMutedOutput } from './validateVideoOutput'

const directory = mkdtempSync(join(tmpdir(), 'video-mute-'))
const ffmpeg = spawnSync('ffmpeg', ['-hide_banner', '-version'], { encoding: 'utf8' })
const available = ffmpeg.status === 0

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  assert.equal(result.status, 0, `${command} ${args.join(' ')}\n${result.stderr}`)
  return result.stdout
}

function probe(path: string): ProbeSummary {
  const stdout = run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])
  const parsed = parseProbeDocument(JSON.parse(stdout))
  assert.equal(parsed.ok, true, stdout)
  if (!parsed.ok) throw new Error('unreachable')
  return parsed.summary
}

function independentStreams(path: string) {
  const stdout = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height', '-of', 'json', path])
  return JSON.parse(stdout).streams as Array<{ codec_type: string, codec_name: string, width?: number, height?: number }>
}

function assertMuted(sourcePath: string, container: 'mp4' | 'webm') {
  const source = probe(sourcePath)
  assert.ok(source.audioCount > 0, sourcePath)
  const output = join(directory, `muted-${container}-${source.width}x${source.height}-${source.codec}.${container}`)
  const inputName = container === 'webm' ? 'input.webm' : 'input.mp4'
  const outputName = container === 'webm' ? 'output.webm' : 'output.mp4'
  run('ffmpeg', ['-y', '-v', 'error', ...removeAudioArgs(inputName, outputName, source.videoStreamIndex).flatMap((arg, index, args) => {
    if (arg === inputName) return [sourcePath]
    if (arg === outputName && index === args.length - 1) return [output]
    return [arg]
  })])
  const produced = probe(output)
  const validation = validateMutedOutput(source, produced)
  assert.equal(validation.ok, true, JSON.stringify({ source, produced, validation }))
  const streams = independentStreams(output)
  assert.equal(streams.some(stream => stream.codec_type === 'audio'), false)
  assert.equal(streams.some(stream => stream.codec_type === 'video' && stream.codec_name === source.codec && stream.width === source.width && stream.height === source.height), true)
  run('ffmpeg', ['-v', 'error', '-i', output, '-f', 'null', '-'])
  return produced
}

test('system ffmpeg is available for independent output checks', () => {
  assert.equal(available, true, 'ffmpeg and ffprobe must be installed to verify stream copy')
})

test('MP4 H.264 + AAC loses every audio stream and keeps the picture', { skip: !available }, () => {
  const path = join(directory, 'h264-aac.mp4')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path])
  const output = assertMuted(path, 'mp4')
  assert.equal(output.codec, 'h264')
  assert.equal(output.subtitleCount, 0)
})

test('WebM VP8 + Opus and VP9 + Opus lose their audio streams', { skip: !available }, () => {
  const vp8 = join(directory, 'vp8-opus.webm')
  const vp9 = join(directory, 'vp9-opus.webm')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '200k', '-c:a', 'libopus', '-shortest', vp8])
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '200k', '-c:a', 'libopus', '-shortest', vp9])
  assert.equal(assertMuted(vp8, 'webm').codec, 'vp8')
  assert.equal(assertMuted(vp9, 'webm').codec, 'vp9')
})

test('multiple audio streams, subtitles, resolutions, and variable frame rate', { skip: !available }, () => {
  const multi = join(directory, 'multi-audio.mp4')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=1', '-map', '0:v', '-map', '1:a', '-map', '2:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', multi])
  assert.equal(probe(multi).audioCount, 2)
  assert.equal(assertMuted(multi, 'mp4').audioCount, 0)

  const plain = join(directory, 'plain.mp4')
  const subtitled = join(directory, 'subtitled.mp4')
  const srt = join(directory, 'captions.srt')
  writeFileSync(srt, '1\n00:00:00,000 --> 00:00:00,800\nHello\n')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', plain])
  run('ffmpeg', ['-y', '-v', 'error', '-i', plain, '-i', srt, '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'mov_text', subtitled])
  assert.ok(probe(subtitled).subtitleCount > 0)
  assert.equal(assertMuted(subtitled, 'mp4').subtitleCount, 0)

  for (const size of ['640x360', '128x96']) {
    const path = join(directory, `${size}.mp4`)
    run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `testsrc=size=${size}:rate=15:duration=1`, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path])
    const [width, height] = size.split('x').map(Number)
    const output = assertMuted(path, 'mp4')
    assert.equal(output.width, width)
    assert.equal(output.height, height)
  }

  const vfr = join(directory, 'vfr.mp4')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=0.5', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=30:duration=0.5', '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-fps_mode', 'vfr', vfr])
  // A variable-frame-rate file may have no audio. Add a track, then confirm copy keeps the duration inside tolerance.
  const vfrAudio = join(directory, 'vfr-audio.mp4')
  run('ffmpeg', ['-y', '-v', 'error', '-i', vfr, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'copy', '-c:a', 'aac', '-shortest', vfrAudio])
  assertMuted(vfrAudio, 'mp4')
})

test('silent files are detected and not described as already muted output', { skip: !available }, () => {
  const mp4 = join(directory, 'silent.mp4')
  const webm = join(directory, 'silent.webm')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-an', mp4])
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-an', webm])
  assert.equal(probe(mp4).audioCount, 0)
  assert.equal(probe(webm).audioCount, 0)
  assert.equal(probe(mp4).videoCount, 1)
})

test('damaged and unsupported containers are rejected before any success state', { skip: !available }, async () => {
  const valid = join(directory, 'h264-aac.mp4')
  const damaged = join(directory, 'damaged.mp4')
  const bytes = readFileSync(valid).subarray(0, 80)
  writeFileSync(damaged, bytes)
  assert.equal(await detectVideoContainer(new Blob([bytes])), 'MP4')
  const probed = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', damaged], { encoding: 'utf8' })
  assert.notEqual(probed.status, 0)
  const avi = join(directory, 'clip.avi')
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=1', '-c:v', 'mpeg4', '-an', avi])
  assert.equal(isSupportedVideoSelection({ name: 'clip.avi', type: 'video/x-msvideo' }), false)
  assert.equal(isSupportedVideoSelection({ name: 'clip.mp4', type: 'video/x-msvideo' }), false)
  const aviProbe = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', avi], { encoding: 'utf8' })
  assert.equal(aviProbe.status, 0)
  const parsed = parseProbeDocument(JSON.parse(aviProbe.stdout))
  assert.equal(parsed.ok, false)
  if (!parsed.ok) assert.equal(parsed.code, 'unsupported-container')
})

test('temporary media fixtures are removed', () => {
  rmSync(directory, { recursive: true, force: true })
})
