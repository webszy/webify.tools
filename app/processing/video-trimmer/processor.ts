import { openVideo, waitForVideo } from '../video-frames/open'
import { ProcessingError } from '../errors'
import { createVideoEngine, deleteManagedFiles } from '../video-mute/ffmpegClient'
import { isMuteCancellation, VideoMuteError } from '../video-mute/errors'
import { detectVideoContainer } from '../video-mute/inspect'
import { DESKTOP_VIDEO_BYTE_LIMIT } from '../video-mute/limits'
import { inputVirtualName, outputVirtualName, PROBE_INPUT_NAME, PROBE_OUTPUT_NAME } from '../video-mute/names'
import { interpretProbe } from '../video-mute/probeVideo'
import { assertSource, exportSegments, fastArgs, preciseArgs } from './commands'
import { preciseTrimOutput } from './constraints'
import { segmentsDuration } from './range'
import { VideoTrimError, type TrimCapabilities, type TrimContext, type TrimEngine, type TrimOptions, type TrimOutput, type TrimSource } from './types'

const DECODE_FAILURE = /Error while|Invalid data found|corrupt decoded frame|Packet corrupt|Error submitting|Unsupported codec|Decoder .* not found|Conversion failed|Error reinitializing|Error .*filter|Non-monotonous DTS/i
const MAX_PROBE_TEXT = 128 * 1024

function active(context: TrimContext) {
  if (context.signal?.aborted) throw new VideoTrimError('cancelled')
}

export function trimFailure(error: unknown, fallback: 'engine' | 'corrupt' | 'processing' | 'output'): VideoTrimError {
  if (error instanceof VideoTrimError) return error
  if (isMuteCancellation(error) || (error instanceof ProcessingError && error.code === 'cancelled')) return new VideoTrimError('cancelled')
  if (error instanceof VideoMuteError && error.code === 'engine-load-failed') return new VideoTrimError('engine')
  if (error instanceof ProcessingError) return new VideoTrimError('unplayable')
  return new VideoTrimError(fallback)
}

export function createTrimEngine(): TrimEngine {
  try { return createVideoEngine() }
  catch (error) { throw trimFailure(error, 'engine') }
}

export async function trimCapabilities(engine: TrimEngine, context: TrimContext): Promise<TrimCapabilities> {
  active(context)
  let video = false
  let audio = false
  await engine.exec(['-hide_banner', '-encoders'], {
    signal: context.signal,
    onLog(line) { video ||= /\blibx264\b/.test(line); audio ||= /\baac\b/.test(line) },
  })
  active(context)
  return { precise: video && audio }
}

function numeric(value: unknown, fallback = 0): number {
  const result = typeof value === 'string' && value.trim() || typeof value === 'number' ? Number(value) : Number.NaN
  return Number.isFinite(result) ? result : fallback
}

export async function readTrimProbe(engine: TrimEngine, container: 'mp4' | 'webm', output: boolean, context: TrimContext): Promise<TrimSource> {
  active(context)
  const name = output ? outputVirtualName(container) : inputVirtualName(container)
  const report = output ? PROBE_OUTPUT_NAME : PROBE_INPUT_NAME
  try { await engine.deleteFile(report) }
  catch { /* Absent reports are already clean. */ }
  const code = await engine.ffprobe([
    '-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries',
    'stream=index,codec_type,codec_name,width,height,duration,start_time,avg_frame_rate,r_frame_rate:stream_side_data=rotation:stream_disposition=attached_pic,default:format=duration,start_time,format_name:format_tags=major_brand',
    '-of', 'json', name, '-o', report,
  ], { signal: context.signal })
  active(context)
  const body = await engine.readText(report)
  if (body.length > MAX_PROBE_TEXT) throw new VideoTrimError(output ? 'output' : 'corrupt')
  // This pinned core can report -1 after it has written a complete JSON report.
  const parsed = interpretProbe(code === -1 && body.trim().startsWith('{') ? 0 : code, body)
  if (!parsed.ok) throw new VideoTrimError(output ? 'output' : parsed.code === 'unsupported-container' ? 'unsupported' : 'corrupt')
  const document = JSON.parse(body) as {
    format?: { start_time?: unknown }
    streams: Array<{ index?: unknown, codec_type?: unknown, start_time?: unknown, avg_frame_rate?: unknown, r_frame_rate?: unknown, side_data_list?: Array<{ rotation?: unknown }>, disposition?: { attached_pic?: unknown, default?: unknown } }>
  }
  const video = document.streams.find(stream => stream?.codec_type === 'video' && numeric(stream.disposition?.attached_pic) !== 1)
  const audio = document.streams.filter(stream => stream?.codec_type === 'audio')
  const chosenAudio = audio.find(stream => numeric(stream.disposition?.default) === 1) ?? audio[0]
  const rate = String(video?.avg_frame_rate || video?.r_frame_rate || '').split('/')
  const frameRate = rate.length === 2 ? numeric(rate[0]) / numeric(rate[1]) : numeric(rate[0])
  const result: TrimSource = {
    ...parsed.summary,
    videoStreamIndex: numeric(video?.index, parsed.summary.videoStreamIndex),
    durationMs: Math.round((parsed.summary.duration ?? 0) * 1000),
    videoStart: numeric(video?.start_time), formatStart: numeric(document.format?.start_time),
    frameRate: Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30,
    rotation: ((numeric(video?.side_data_list?.find(item => item.rotation !== undefined)?.rotation) % 360) + 360) % 360,
    ...(chosenAudio ? { audioStreamIndex: numeric(chosenAudio.index, document.streams.indexOf(chosenAudio)) } : {}),
  }
  if (result.container !== container) throw new VideoTrimError(output ? 'output' : 'unsupported')
  return result
}

/** Browser decoding is checked as well as the container/codec declarations. */
export async function verifyBrowserVideo(file: File, context: TrimContext): Promise<void> {
  const source = await openVideo(file, context.signal)
  try {
    await waitForVideo(source.video, () => source.video.readyState >= 2, ['loadeddata', 'canplay'], context.signal, 'video-decode-failed')
    active(context)
  }
  finally { source.dispose() }
}

export async function inspectTrimSource(file: File, engine: TrimEngine, context: TrimContext): Promise<TrimSource> {
  try {
    active(context)
    if (!file.size) throw new VideoTrimError('empty')
    if (file.size > DESKTOP_VIDEO_BYTE_LIMIT) throw new VideoTrimError('too-large')
    const detected = await detectVideoContainer(file)
    active(context)
    if (detected !== 'MP4' && detected !== 'WebM') throw new VideoTrimError('unsupported')
    const container = detected === 'MP4' ? 'mp4' : 'webm'
    context.onStage?.('reading')
    const bytes = new Uint8Array(await file.arrayBuffer())
    active(context)
    await engine.writeFile(inputVirtualName(container), bytes)
    active(context)
    const source = await readTrimProbe(engine, container, false, context)
    assertSource(source)
    await verifyBrowserVideo(file, context)
    return source
  }
  catch (error) { throw trimFailure(error, 'corrupt') }
  finally { await deleteManagedFiles(engine) }
}
async function precedingKeyframe(engine: TrimEngine, source: TrimSource, options: TrimOptions, context: TrimContext): Promise<number> {
  if (options.range.start === 0) return 0
  // Decode one frame after an imprecise demuxer seek, preserving its source
  // timestamp. Avoid FFprobe's -show_packets: its flag leaks into later probe
  // calls in the pinned WASM core and can produce an unbounded packet report.
  const target = (Math.max(0, source.videoStart - source.formatStart) + options.range.start / 1000).toFixed(6)
  let timestamp: number | undefined
  const code = await engine.exec([
    '-hide_banner', '-v', 'info', '-nostats', '-copyts', '-protocol_whitelist', 'file,pipe',
    '-ss', target, '-noaccurate_seek', '-i', inputVirtualName(source.container),
    '-map', `0:${source.videoStreamIndex}`, '-an', '-vf', 'showinfo', '-frames:v', '1', '-f', 'null', '-',
  ], {
    signal: context.signal,
    onLog(line) {
      if (timestamp === undefined && /\bn:\s*0\b/.test(line) && /\biskey:\s*1\b/.test(line)) {
        const matched = /\bpts_time:\s*([-+\d.e]+)/.exec(line)
        if (matched) timestamp = numeric(matched[1], Number.NaN)
      }
    },
  })
  active(context)
  if ((code !== 0 && code !== -1) || timestamp === undefined) throw new VideoTrimError('fast-boundary')
  const start = Math.max(0, Math.floor((timestamp - source.videoStart) * 1000 + 0.0001))
  if (!Number.isSafeInteger(start) || start > options.range.start) throw new VideoTrimError('fast-boundary')
  return start
}

export function validTrimOutput(source: TrimSource, output: TrimSource, options: TrimOptions, expectedMs: number): boolean {
  const precise = options.mode === 'precise'
  const tolerance = precise ? preciseTrimOutput.durationToleranceMs : 1000
  const rotated = precise && (source.rotation === 90 || source.rotation === 270)
  const width = rotated ? source.height : source.width
  const height = rotated ? source.width : source.height
  return output.container === (precise ? preciseTrimOutput.container : source.container)
    && output.codec === (precise ? preciseTrimOutput.videoCodec : source.codec)
    && output.width === (precise ? Math.ceil(width / 2) * 2 : width)
    && output.height === (precise ? Math.ceil(height / 2) * 2 : height)
    && (output.rotation ?? 0) === (precise ? 0 : source.rotation ?? 0)
    && output.videoCount === 1 && output.audioCount === (source.audioStreamIndex === undefined ? 0 : 1)
    && output.subtitleCount === 0 && output.dataCount === 0
    && (!precise || !output.audioCount || output.audioCodecs[0] === preciseTrimOutput.audioCodec)
    && Math.abs(output.videoStart) <= Math.max(0.1, 3 / source.frameRate)
    && output.durationMs > 0 && Math.abs(output.durationMs - expectedMs) <= tolerance
}

export async function trimVideo(file: File, source: TrimSource, options: TrimOptions, engine: TrimEngine, context: TrimContext): Promise<TrimOutput> {
  try {
    active(context)
    const segments = exportSegments(source, options)
    const bytes = new Uint8Array(await file.arrayBuffer())
    active(context)
    await engine.writeFile(inputVirtualName(source.container), bytes)
    active(context)
    const keyframe = options.mode === 'fast' ? await precedingKeyframe(engine, source, options, context) : undefined
    const actualSegments = keyframe === undefined ? segments : [{ start: keyframe, end: options.range.end }]
    context.onStage?.('exporting')
    let failed = false
    const code = await engine.exec(keyframe === undefined ? preciseArgs(source, options) : fastArgs(source, options, keyframe), {
      signal: context.signal,
      onLog(line) { failed ||= DECODE_FAILURE.test(line) },
    })
    active(context)
    if ((code !== 0 && code !== -1) || failed) throw new VideoTrimError('processing')
    context.onStage?.('verifying')
    const container = options.mode === 'precise' ? preciseTrimOutput.container : source.container
    const output = outputVirtualName(container)
    const summary = await readTrimProbe(engine, container, true, context)
    if (!validTrimOutput(source, summary, options, segmentsDuration(actualSegments))) throw new VideoTrimError('output')
    // Stream-copy can preserve broken packets. Decode the real output before
    // publishing it; the check also catches corrupt data late in the input.
    failed = false
    const decoded = await engine.exec([
      '-hide_banner', '-v', 'error', '-xerror', '-protocol_whitelist', 'file,pipe', '-i', output,
      '-map', '0:v:0', '-map', '0:a:0?', '-f', 'null', '-',
    ], { signal: context.signal, onLog(line) { failed ||= DECODE_FAILURE.test(line) } })
    active(context)
    if ((decoded !== 0 && decoded !== -1) || failed) throw new VideoTrimError('output')
    const produced = await engine.readFile(output)
    active(context)
    if (!produced.byteLength) throw new VideoTrimError('output')
    await verifyBrowserVideo(new File([produced as Uint8Array<ArrayBuffer>], `result.${container}`, { type: container === 'mp4' ? 'video/mp4' : 'video/webm' }), context)
    const measuredSegments = keyframe === undefined ? actualSegments : [{ start: keyframe, end: Math.min(source.durationMs, keyframe + summary.durationMs) }]
    return { bytes: produced, summary, segments: measuredSegments, mode: options.mode }
  }
  catch (error) { throw trimFailure(error, 'processing') }
  finally { await deleteManagedFiles(engine) }
}
