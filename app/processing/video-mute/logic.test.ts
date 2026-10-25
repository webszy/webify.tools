import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { FFMPEG_CORE_BASE, FFMPEG_CORE_VERSION, FFMPEG_FFMPEG_VERSION, FFMPEG_UTIL_VERSION, ffmpegCoreUrls } from './assets'
import { isSupportedVideoSelection } from './accept'
import { VideoMuteError, isMuteCancellation, muteFailureCode } from './errors'
import { createVideoEngine, deleteManagedFiles, type VideoEngine } from './ffmpegClient'
import { DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT, videoByteLimit } from './limits'
import { MANAGED_VIRTUAL_FILES, mutedDownloadName, outputVirtualName } from './names'
import { classifyContainer, interpretProbe, parseProbeDocument, probeArgs } from './probeVideo'
import { inspectVideo, removeVideoAudio } from './processor'
import { displayPercent } from './progress'
import { removeAudioArgs } from './removeAudio'
import { createMuteTasks } from './task'
import { durationsMatch, validateMutedOutput } from './validateVideoOutput'
import { wasmBytesFromHostedPayload } from './wasmPayload'
import type { ProbeSummary } from './probeVideo'
import { gzipSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function summary(overrides: Partial<ProbeSummary> = {}): ProbeSummary {
  return {
    container: 'mp4',
    formatName: 'mov,mp4,m4a,3gp,3g2,mj2',
    duration: 1,
    videoStreamIndex: 0,
    videoCount: 1,
    codec: 'h264',
    width: 160,
    height: 120,
    audioCount: 1,
    audioCodecs: ['aac'],
    subtitleCount: 0,
    dataCount: 0,
    ...overrides,
  }
}

function probeBody(options: {
  formatName?: string
  brand?: string
  duration?: string
  streams: Array<Record<string, unknown>>
}) {
  return JSON.stringify({
    format: {
      format_name: options.formatName ?? 'mov,mp4,m4a,3gp,3g2,mj2',
      duration: options.duration ?? '1.000',
      tags: options.brand ? { major_brand: options.brand } : {},
    },
    streams: options.streams,
  })
}

function fakeEngine(probeBodyText: string, execCode = 0, probeCode = 0) {
  const files = new Map<string, Uint8Array>()
  const calls: string[][] = []
  let writes = 0
  const engine: VideoEngine = {
    loaded: true,
    async load() {},
    async writeFile(path, data) {
      writes += 1
      files.set(path, new Uint8Array(data))
    },
    async readFile(path) {
      const data = files.get(path)
      if (!data) throw new Error(`missing ${path}`)
      return new Uint8Array(data)
    },
    async readText(path) {
      const data = files.get(path)
      if (!data) throw new Error(`missing ${path}`)
      return new TextDecoder().decode(data)
    },
    async deleteFile(path) {
      if (!files.delete(path)) throw new Error(`missing ${path}`)
    },
    async exec(args) {
      calls.push([...args])
      if (execCode === 0 || execCode === -1) files.set(String(args.at(-1)), new Uint8Array([1, 2, 3, 4]))
      return execCode
    },
    async ffprobe(args) {
      calls.push([...args])
      files.set(String(args.at(-1)), new TextEncoder().encode(probeBodyText))
      return probeCode
    },
    async listDir() {
      return [...files.keys()]
    },
    terminate() {},
  }
  return { engine, files, calls, get writes() { return writes } }
}

test('pinned FFmpeg packages match the installed builds', () => {
  for (const [name, version] of [
    ['@ffmpeg/ffmpeg', FFMPEG_FFMPEG_VERSION],
    ['@ffmpeg/util', FFMPEG_UTIL_VERSION],
    ['@ffmpeg/core', FFMPEG_CORE_VERSION],
  ] as const) {
    const installed = JSON.parse(readFileSync(join(root, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'))
    assert.equal(installed.version, version, name)
  }
  assert.equal(FFMPEG_CORE_BASE, '/ffmpeg/0.12.10')
  assert.deepEqual(ffmpegCoreUrls('https://webify.tools'), {
    coreURL: 'https://webify.tools/ffmpeg/0.12.10/ffmpeg-core.js',
    wasmURL: 'https://webify.tools/ffmpeg/0.12.10/ffmpeg-core.wasm.gz',
  })
})

test('size limit stays conservative unless the browser reports a capable desktop', () => {
  assert.equal(videoByteLimit({}), MOBILE_VIDEO_BYTE_LIMIT)
  assert.equal(videoByteLimit({ mobile: true, deviceMemory: 8 }), MOBILE_VIDEO_BYTE_LIMIT)
  assert.equal(videoByteLimit({ coarseSmallScreen: true, mobile: false }), MOBILE_VIDEO_BYTE_LIMIT)
  assert.equal(videoByteLimit({ deviceMemory: 4 }), MOBILE_VIDEO_BYTE_LIMIT)
  assert.equal(videoByteLimit({ deviceMemory: 8 }), DESKTOP_VIDEO_BYTE_LIMIT)
  assert.equal(videoByteLimit({ mobile: false }), DESKTOP_VIDEO_BYTE_LIMIT)
  assert.equal(DESKTOP_VIDEO_BYTE_LIMIT, 100 * 1024 * 1024)
  assert.equal(MOBILE_VIDEO_BYTE_LIMIT, 50 * 1024 * 1024)
})

test('selection checks mime before extension and does not admit other containers', () => {
  assert.equal(isSupportedVideoSelection({ name: 'clip.mp4', type: 'video/mp4' }), true)
  assert.equal(isSupportedVideoSelection({ name: 'clip.webm', type: '' }), true)
  assert.equal(isSupportedVideoSelection({ name: 'clip', type: 'video/webm' }), true)
  assert.equal(isSupportedVideoSelection({ name: 'clip.mp4', type: 'application/octet-stream' }), true)
  assert.equal(isSupportedVideoSelection({ name: 'clip.mov', type: 'video/quicktime' }), false)
  assert.equal(isSupportedVideoSelection({ name: 'clip.mp4', type: 'video/quicktime' }), false)
  assert.equal(isSupportedVideoSelection({ name: 'clip.avi', type: '' }), false)
  assert.equal(isSupportedVideoSelection({ name: 'notes.txt', type: '' }), false)
})

test('download names are sanitized and never use virtual filenames', () => {
  assert.equal(mutedDownloadName('holiday.mp4', 'mp4'), 'holiday-muted.mp4')
  assert.equal(mutedDownloadName('folder/my clip.webm', 'webm'), 'my clip-muted.webm')
  assert.equal(mutedDownloadName('../probe-output.json', 'mp4'), 'probe-output-muted.mp4')
  assert.equal(mutedDownloadName('..', 'mp4'), 'video-muted.mp4')
  assert.equal(mutedDownloadName('a<b>:c.mp4', 'mp4'), 'a b c-muted.mp4')
  assert.equal(outputVirtualName('webm'), 'output.webm')
  assert.ok(!mutedDownloadName('input.mp4', 'mp4').startsWith('output.'))
})

test('probe classification uses container metadata instead of a file name', () => {
  assert.equal(classifyContainer('mov,mp4,m4a,3gp,3g2,mj2', 'isom'), 'mp4')
  assert.equal(classifyContainer('mov,mp4,m4a,3gp,3g2,mj2', 'qt  '), 'mov')
  assert.equal(classifyContainer('matroska,webm'), 'webm')
  assert.equal(classifyContainer('matroska'), 'other')
  assert.equal(classifyContainer('avi'), 'other')
  const parsed = parseProbeDocument(JSON.parse(probeBody({
    brand: 'mp42',
    streams: [
      { codec_type: 'video', codec_name: 'mjpeg', width: 32, height: 32, disposition: { attached_pic: 1 } },
      { codec_type: 'video', codec_name: 'h264', width: 320, height: 180, duration: '2.0' },
      { codec_type: 'audio', codec_name: 'aac' },
      { codec_type: 'audio', codec_name: 'aac' },
      { codec_type: 'subtitle', codec_name: 'mov_text' },
    ],
  })))
  assert.equal(parsed.ok, true)
  if (!parsed.ok) return
  assert.equal(parsed.summary.videoStreamIndex, 1)
  assert.equal(parsed.summary.videoCount, 1)
  assert.equal(parsed.summary.width, 320)
  assert.equal(parsed.summary.audioCount, 2)
  assert.equal(parsed.summary.subtitleCount, 1)
  assert.equal(parseProbeDocument(JSON.parse(probeBody({ streams: [{ codec_type: 'audio', codec_name: 'aac' }] }))).ok, false)
  const rejected = interpretProbe(1, '')
  assert.equal(rejected.ok, false)
  if (rejected.ok) return
  assert.equal(rejected.code, 'corrupt')
  assert.deepEqual(probeArgs('input.mp4'), [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,duration:stream_disposition=attached_pic:format=duration,format_name:format_tags=major_brand',
    '-of', 'json',
    'input.mp4',
    '-o', 'probe-input.json',
  ])
})

test('stream copy keeps one video stream and does not re-encode', () => {
  const args = removeAudioArgs('input.webm', 'output.webm', 2)
  assert.deepEqual(args, ['-i', 'input.webm', '-map', '0:2', '-c:v', 'copy', '-an', '-sn', '-dn', 'output.webm'])
  assert.equal(args.join(' ').includes('libx264'), false)
  assert.equal(args.join(' ').includes('anullsrc'), false)
  assert.throws(() => removeAudioArgs('input.mp4', 'output.mp4', -1), VideoMuteError)
})

test('output validation requires the same picture and zero audio', () => {
  const source = summary({ subtitleCount: 1, audioCount: 2 })
  assert.equal(validateMutedOutput(source, summary({ audioCount: 0, audioCodecs: [], subtitleCount: 0 })).ok, true)
  assert.equal(validateMutedOutput(source, summary()).code, 'output-has-audio')
  assert.equal(validateMutedOutput(source, summary({ audioCount: 0, audioCodecs: [], codec: 'vp9' })).code, 'output-invalid')
  assert.equal(validateMutedOutput(source, summary({ audioCount: 0, audioCodecs: [], width: 80 })).code, 'output-invalid')
  assert.equal(validateMutedOutput(source, summary({ audioCount: 0, audioCodecs: [], duration: 4 })).code, 'output-invalid')
  assert.equal(validateMutedOutput(source, summary({ audioCount: 0, audioCodecs: [], subtitleCount: 1 })).code, 'output-invalid')
  assert.equal(durationsMatch(10, 10.2), true)
  assert.equal(durationsMatch(10, undefined), false)
  assert.equal(displayPercent(undefined), undefined)
  assert.equal(displayPercent(0), undefined)
  assert.equal(displayPercent(1), undefined)
  assert.equal(displayPercent(0.995), 99)
  assert.equal(displayPercent(0.42), 42)
})

test('one task can run, and cancellation invalidates the old generation', () => {
  const tasks = createMuteTasks()
  const first = tasks.start()
  assert.ok(first)
  assert.equal(tasks.start(), undefined)
  assert.equal(tasks.running, true)
  tasks.cancel()
  assert.equal(tasks.isCurrent(first.id), false)
  assert.equal(tasks.running, false)
  const second = tasks.start()
  assert.ok(second)
  assert.notEqual(second.id, first.id)
  tasks.finish(first.id)
  assert.equal(tasks.running, true)
  tasks.finish(second.id)
  assert.equal(tasks.running, false)
  assert.equal(isMuteCancellation(new VideoMuteError('cancelled')), true)
  assert.equal(muteFailureCode(new Error('called FFmpeg.terminate()')), 'cancelled')
  assert.equal(muteFailureCode(new VideoMuteError('output-has-audio')), 'output-has-audio')
  assert.equal(muteFailureCode(new Error('out of memory')), 'out-of-memory')
})

test('inspect and removal clean the virtual files and reject a bad output', async () => {
  const silent = probeBody({ streams: [{ codec_type: 'video', codec_name: 'h264', width: 16, height: 16, duration: '1' }] })
  const silentEngine = fakeEngine(silent)
  const inspected = await inspectVideo(new Uint8Array([9, 9]), 'MP4', silentEngine.engine)
  assert.equal(inspected.audioCount, 0)
  assert.equal(silentEngine.files.size, 0)
  assert.equal(silentEngine.calls[0]?.at(-1), 'probe-input.json')
  assert.equal(silentEngine.calls[0]?.includes('-show_entries'), true)

  const mov = fakeEngine(silent)
  await assert.rejects(inspectVideo(new Uint8Array([1]), 'MOV', mov.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'unsupported')
  assert.equal(mov.writes, 0)

  const damaged = fakeEngine('not json', 0, 1)
  await assert.rejects(inspectVideo(new Uint8Array([1, 2]), 'MP4', damaged.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'corrupt')
  assert.equal(damaged.files.size, 0)

  const emptyObject = fakeEngine('{\n\n}\n', 0, -1)
  await assert.rejects(inspectVideo(new Uint8Array([1, 2]), 'MP4', emptyObject.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'corrupt')
  assert.equal(emptyObject.files.size, 0)

  const source = summary()
  const good = fakeEngine(probeBody({
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 160, height: 120, duration: '1.0' }],
  }))
  const removed = await removeVideoAudio(new Uint8Array([4, 5, 6]), source, good.engine)
  assert.equal(removed.summary.audioCount, 0)
  assert.deepEqual(removed.bytes, new Uint8Array([1, 2, 3, 4]))
  assert.deepEqual(good.calls[0], removeAudioArgs('input.mp4', 'output.mp4', 0))
  assert.equal(good.files.size, 0)

  const dirty = fakeEngine(probeBody({
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 160, height: 120, duration: '1.0' },
      { codec_type: 'audio', codec_name: 'aac' },
    ],
  }))
  await assert.rejects(removeVideoAudio(new Uint8Array([1]), source, dirty.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'output-has-audio')
  assert.equal(dirty.files.size, 0)

  const failed = fakeEngine(probeBody({ streams: [] }), 1)
  await assert.rejects(removeVideoAudio(new Uint8Array([1]), source, failed.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'copy-failed')
  assert.equal(failed.files.size, 0)

  const partial = fakeEngine(silent, 1)
  const exec = partial.engine.exec
  partial.engine.exec = async (args, options) => {
    await exec(args, options)
    partial.files.set('output.mp4', new Uint8Array([1, 2, 3]))
    return 1
  }
  await assert.rejects(removeVideoAudio(new Uint8Array([1]), source, partial.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'copy-failed')
  assert.equal(partial.files.size, 0)

  const probeFailure = fakeEngine(silent, 0, 1)
  await assert.rejects(inspectVideo(new Uint8Array([1]), 'MP4', probeFailure.engine), (error: unknown) => error instanceof VideoMuteError && error.code === 'corrupt')
  assert.equal(probeFailure.files.size, 0)

  const quirk = fakeEngine(probeBody({
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 160, height: 120, duration: '1.0' }],
  }), -1, -1)
  const quirked = await removeVideoAudio(new Uint8Array([1, 2]), source, quirk.engine)
  assert.equal(quirked.summary.audioCount, 0)
  assert.equal(quirk.files.size, 0)

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(removeVideoAudio(new Uint8Array([1]), source, good.engine, controller.signal), (error: unknown) => error instanceof VideoMuteError && error.code === 'cancelled')
  await deleteManagedFiles(good.engine)
  for (const name of MANAGED_VIRTUAL_FILES) assert.equal(good.files.has(name), false)
})

test('the hosted core is a gzip of the wasm and a raw wasm body still loads', async () => {
  const wasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0])
  assert.deepEqual(await wasmBytesFromHostedPayload(gzipSync(wasm)), wasm)
  assert.deepEqual(await wasmBytesFromHostedPayload(wasm), wasm)
  await assert.rejects(() => wasmBytesFromHostedPayload(new Uint8Array([1, 2, 3, 4])))
})

test('the video engine is not constructed during server rendering', () => {
  assert.throws(() => createVideoEngine(), (error: unknown) => error instanceof VideoMuteError && error.code === 'engine-load-failed')
})
