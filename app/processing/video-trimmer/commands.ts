import { inputVirtualName, outputVirtualName } from '../video-mute/names'
import { preciseTrimOutput, trimSourceLimits } from './constraints'
import { seconds, retainedSegments, validRange, type TimeRange } from './range'
import { VideoTrimError, type TrimOptions, type TrimSource } from './types'

function streamIndex(index: number): number {
  if (!Number.isSafeInteger(index) || index < 0 || index > 1024) throw new VideoTrimError('unsupported')
  return index
}

export function assertSource(source: TrimSource) {
  const { minFps, maxFps, maxPixels, videoCodecs } = trimSourceLimits
  const audioCodecs: readonly string[] = trimSourceLimits.audioCodecs
  if (!validRange({ start: 0, end: source.durationMs }, source.durationMs)
    || !Number.isFinite(source.videoStart) || Math.abs(source.videoStart) > 360000
    || !Number.isFinite(source.formatStart) || Math.abs(source.formatStart) > 360000
    || !Number.isFinite(source.frameRate) || source.frameRate < minFps || source.frameRate > maxFps
    || (source.rotation !== undefined && ![0, 90, 180, 270].includes(source.rotation))
    || !Number.isSafeInteger(source.width) || !Number.isSafeInteger(source.height)
    || source.width < 1 || source.height < 1 || source.width * source.height > maxPixels
    || (source.container !== 'mp4' && source.container !== 'webm')
    || !videoCodecs[source.container].some(codec => codec === source.codec)
    || (source.audioCount > 0 && (source.audioStreamIndex === undefined || !source.audioCodecs.every(codec => audioCodecs.includes(codec))))) {
    throw new VideoTrimError('unsupported')
  }
  streamIndex(source.videoStreamIndex)
  if (source.audioStreamIndex !== undefined) streamIndex(source.audioStreamIndex)
}

export function exportSegments(source: TrimSource, options: TrimOptions): TimeRange[] {
  assertSource(source)
  if (!validRange(options.range, source.durationMs) || !['keep', 'remove'].includes(options.action) || !['fast', 'precise'].includes(options.mode)) throw new VideoTrimError('range')
  const segments = retainedSegments(options.range, source.durationMs, options.action)
  if (!segments.length) throw new VideoTrimError('empty-output')
  if (options.action === 'remove' && options.mode !== 'precise') throw new VideoTrimError('range')
  return segments
}

export function preciseArgs(source: TrimSource, options: TrimOptions): string[] {
  const segments = exportSegments(source, options)
  const audio = source.audioStreamIndex !== undefined
  // -copyts preserves one shared clock. Subtract the video epoch from BOTH
  // streams; resetting each stream independently would lose an audio offset.
  const epoch = source.videoStart.toFixed(6)
  // Repeat frames below 30 fps so even a short selection has a picture and a
  // low-frame-rate clip cannot delay a join by an entire source frame.
  const cadence = Math.max(30, source.frameRate).toFixed(6)
  const filters = [`[0:${streamIndex(source.videoStreamIndex)}]setpts=PTS-(${epoch})/TB,fps=fps=${cadence}:start_time=0${segments.length > 1 ? ',split=2[vs0][vs1]' : '[vs0]'}`]
  if (audio) filters.push(`[0:${streamIndex(source.audioStreamIndex!)}]asetpts=PTS-(${epoch})/TB,aresample=48000:async=1:first_pts=0,apad=whole_dur=${seconds(source.durationMs)}${segments.length > 1 ? ',asplit=2[as0][as1]' : '[as0]'}`)
  segments.forEach((segment, index) => {
    filters.push(`[vs${index}]trim=start=${seconds(segment.start)}:end=${seconds(segment.end)},setpts=PTS-STARTPTS,pad=ceil(iw/2)*2:ceil(ih/2)*2[v${index}]`)
    if (audio) filters.push(`[as${index}]atrim=start=${seconds(segment.start)}:end=${seconds(segment.end)},asetpts=PTS-${seconds(segment.start)}/TB[a${index}]`)
  })
  if (segments.length > 1) {
    filters.push('[v0][v1]concat=n=2:v=1:a=0[vout]')
    // Concatenating audio independently prevents the A/V concat filter from
    // padding an audio segment with silence to match a rounded video frame.
    if (audio) filters.push('[a0][a1]concat=n=2:v=0:a=1[aout]')
  }
  return [
    '-y', '-hide_banner', '-v', 'error', '-xerror', '-copyts', '-protocol_whitelist', 'file,pipe', '-i', inputVirtualName(source.container),
    '-filter_complex', filters.join(';'), '-map', segments.length > 1 ? '[vout]' : '[v0]',
    ...(audio ? ['-map', segments.length > 1 ? '[aout]' : '[a0]'] : ['-an']),
    '-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p',
    ...(audio ? ['-c:a', preciseTrimOutput.audioCodec, '-b:a', '192k', '-ar', '48000'] : []),
    '-movflags', '+faststart', outputVirtualName(preciseTrimOutput.container),
  ]
}

/** Copy only from a verified preceding keyframe, so the output can decode. */
export function fastArgs(source: TrimSource, options: TrimOptions, keyframeMs: number): string[] {
  exportSegments(source, options)
  if (options.mode !== 'fast' || !Number.isSafeInteger(keyframeMs) || keyframeMs < 0 || keyframeMs > options.range.start) throw new VideoTrimError('fast-boundary')
  const absoluteEnd = source.videoStart + options.range.end / 1000
  if (absoluteEnd <= 0) throw new VideoTrimError('fast-boundary')
  return [
    '-y', '-hide_banner', '-v', 'error', '-xerror', '-copyts', '-protocol_whitelist', 'file,pipe',
    '-ss', seconds(keyframeMs + Math.max(0, Math.round((source.videoStart - source.formatStart) * 1000))), '-i', inputVirtualName(source.container),
    '-to', absoluteEnd.toFixed(6), '-map', `0:${streamIndex(source.videoStreamIndex)}`,
    ...(source.audioStreamIndex === undefined ? ['-an'] : ['-map', `0:${streamIndex(source.audioStreamIndex)}`]),
    '-c', 'copy', '-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn',
    '-output_ts_offset', (-(source.videoStart + keyframeMs / 1000)).toFixed(6),
    ...(source.container === 'mp4' ? ['-movflags', '+faststart'] : []), outputVirtualName(source.container),
  ]
}

export function trimmedFilename(name: string, container: 'mp4' | 'webm'): string {
  const stem = (name.split(/[/\\]/).pop() ?? '').replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[. ]+|[. ]+$/g, '').slice(0, 80)
  return `${stem || 'video'}-trimmed.${container}`
}
