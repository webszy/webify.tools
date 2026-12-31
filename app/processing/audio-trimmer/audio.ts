import { copyPcm } from './pcm'
import { retainedSegments, seconds, segmentsDuration, validTime, type TimeRange, type TrimAction } from '../video-trimmer/range'

export const desktopLimit = 200 * 1024 ** 2
export const mobileLimit = 100 * 1024 ** 2
export const audioFormats = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' } as const
export type Format = keyof typeof audioFormats
export const bitrates = [128, 192, 256, 320] as const
export const toleranceMs = 100
export const audioLimits = { maxChannels: 2, minSampleRate: 8000, maxSampleRate: 96000 } as const
export const inputPath = '/media/input'
export const outputPath = 'clip'
export const inputArgs = ['-protocol_whitelist', 'file', '-format_whitelist', 'mp3,wav,mov', '-max_alloc', '33554432']
export interface Source { duration: number, rate: number, channels: number, format: Format, plainPcm?: boolean }
export interface Settings {
  range: TimeRange
  action: TrimAction
  format: Format
  bitrate: number
  gain: number
  fadeIn: boolean
  fadeOut: boolean
}
export type Request = { file: File, limit: number } & (
  { job: 'inspect' }
  | { job: 'wave', source: Source }
  | { job: 'export', source: Source, settings: Settings }
)
export type Reply = { source: Source } | { peaks: number[] } | { output: Blob, duration: number }

export function audioLimit(mobile: boolean | undefined, touch: boolean) {
  return mobile || touch ? mobileLimit : desktopLimit
}

interface Probe {
  format: { format_name: string, duration: string }
  streams: { codec_type: string, codec_name: string, channels: number, sample_rate: string, disposition?: { attached_pic?: number } }[]
}

export function parseSource({ format, streams }: Probe): Source {
  const tracks = streams.filter(stream => !(stream.codec_type === 'video' && stream.disposition?.attached_pic === 1))
  const track = tracks[0]
  const duration = Math.round(Number(format.duration) * 1000)
  const rate = Number(track?.sample_rate)
  if (tracks.length !== 1 || !track || track.codec_type !== 'audio' || !duration || !validTime(duration)
    || !Number.isInteger(rate) || rate < audioLimits.minSampleRate || rate > audioLimits.maxSampleRate
    || !Number.isInteger(track.channels) || track.channels < 1 || track.channels > audioLimits.maxChannels) throw Error('input')
  const kind = format.format_name.split(',')[0]
  const type = kind === 'mp3' && track.codec_name === 'mp3' ? 'mp3'
    : kind === 'wav' && /^pcm_(?:u8|s(?:16|24|32)le|f32le)$/.test(track.codec_name) ? 'wav'
      : kind === 'mov' && track.codec_name === 'aac' ? 'm4a' : undefined
  if (!type) throw Error('input')
  return { duration, rate, channels: track.channels, format: type }
}

export function exportPlan(source: Source, settings: Settings, limit: number) {
  const { range, action, format, bitrate, gain, fadeIn, fadeOut } = settings
  const parts = retainedSegments(range, source.duration, action)
  const duration = segmentsDuration(parts)
  if (!duration || !Object.hasOwn(audioFormats, format) || !bitrates.some(b => b === bitrate)
    || !Number.isInteger(gain) || gain < 0 || gain > 200) throw Error('range')
  const rate = format === 'wav' ? source.rate : 48000
  const bytes = copyPcm(source, settings) ? Math.min(limit, Math.round(duration * rate / 1000) * source.channels * 2 + 44)
    : format === 'wav' ? Math.round(duration * rate / 1000) * source.channels * 2 + 78 : Math.ceil(duration * bitrate / 8)
  const args = ['-v', 'error', '-xerror']
  // Seek independent inputs so removing a long middle cannot queue its decoded samples.
  for (const part of parts) args.push(...inputArgs, '-ss', seconds(part.start), '-t', seconds(part.end - part.start), '-i', inputPath)
  const filters = parts.map((part, index) => `[${index}:a:0]atrim=duration=${seconds(part.end - part.start)},asetpts=PTS-STARTPTS[s${index}]`)
  const chain = [parts.length === 2 ? '[s0][s1]concat=n=2:v=0:a=1' : '[s0]anull', `volume=${gain / 100}`]
  const fade = Math.min(1000, Math.ceil(duration / 2))
  if (fadeIn) chain.push(`afade=t=in:d=${seconds(fade)}`)
  if (fadeOut) chain.push(`afade=t=out:st=${seconds(duration - fade)}:d=${seconds(fade)}`)
  filters.push(chain.join(',') + '[out]')
  args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-map_metadata', '-1', '-map_chapters', '-1', '-ar', String(rate))
  if (format === 'wav') args.push('-c:a', 'pcm_s16le')
  else args.push('-c:a', format === 'mp3' ? 'libmp3lame' : 'aac', '-b:a', bitrate + 'k')
  args.push('-fs', String(limit + 1), '-f', format === 'm4a' ? 'ipod' : format, outputPath)
  return { duration, bytes, args }
}
