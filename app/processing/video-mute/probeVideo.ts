import { PROBE_INPUT_NAME, type ManagedVirtualFile } from './names'

export interface ProbeSummary {
  container: 'mp4' | 'webm'
  formatName: string
  duration: number | undefined
  videoStreamIndex: number
  videoCount: number
  codec: string
  width: number
  height: number
  audioCount: number
  audioCodecs: string[]
  subtitleCount: number
  dataCount: number
}

export type ProbeRejection = 'corrupt' | 'unreadable' | 'no-video' | 'unsupported-container'

export type ProbeParseResult =
  | { ok: true, summary: ProbeSummary }
  | { ok: false, code: ProbeRejection }

export function probeArgs(inputName: ManagedVirtualFile, outputName: ManagedVirtualFile = PROBE_INPUT_NAME): string[] {
  return [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,duration:stream_disposition=attached_pic:format=duration,format_name:format_tags=major_brand',
    '-of', 'json',
    inputName,
    '-o', outputName,
  ]
}

interface ProbeStream {
  codec_type?: unknown
  codec_name?: unknown
  width?: unknown
  height?: unknown
  duration?: unknown
  disposition?: { attached_pic?: unknown }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : undefined
}

function positive(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value && value !== 'N/A' ? Number(value) : Number.NaN
  return Number.isFinite(number) && number > 0 ? number : undefined
}

function attachedPicture(stream: ProbeStream): boolean {
  const flag = stream.disposition?.attached_pic
  return flag === 1 || flag === '1'
}

/**
 * QuickTime shares the ISO base-media format name with MP4. `major_brand`
 * is what separates them. WebM reports both matroska and webm; Matroska
 * without webm stays unsupported.
 */
export function classifyContainer(formatName: string, majorBrand?: string): 'mp4' | 'webm' | 'mov' | 'other' {
  const names = new Set(formatName.toLowerCase().split(',').map(part => part.trim()).filter(Boolean))
  const brand = (majorBrand ?? '').trim().toLowerCase()
  if (brand === 'qt' || brand === 'qt  ') return 'mov'
  if (names.has('webm')) return 'webm'
  if (names.has('matroska')) return 'other'
  if (names.has('mp4') || names.has('isom') || names.has('iso2') || names.has('mp42') || names.has('m4v')) return 'mp4'
  if (names.has('mov')) return 'mov'
  return 'other'
}

export function parseProbeDocument(value: unknown): ProbeParseResult {
  const document = record(value)
  const format = record(document?.format)
  if (!document || !Array.isArray(document.streams) || !format || typeof format.format_name !== 'string') {
    return { ok: false, code: 'unreadable' }
  }
  const streams = document.streams.map(record).filter((stream): stream is Record<string, unknown> => Boolean(stream))
  const videos = streams.flatMap((stream, index) => {
    const typed = stream as ProbeStream
    if (typed.codec_type !== 'video' || attachedPicture(typed)) return []
    const codec = typeof typed.codec_name === 'string' ? typed.codec_name.toLowerCase() : ''
    const width = positive(typed.width)
    const height = positive(typed.height)
    if (!codec || !width || !height) return []
    return [{ index, codec, width, height, duration: positive(typed.duration) }]
  })
  if (!videos.length) return { ok: false, code: 'no-video' }

  const tags = record(format.tags)
  const majorBrand = typeof tags?.major_brand === 'string' ? tags.major_brand : undefined
  const container = classifyContainer(format.format_name, majorBrand)
  if (container !== 'mp4' && container !== 'webm') return { ok: false, code: 'unsupported-container' }

  const chosen = videos[0]!
  const audio = streams.filter(stream => stream.codec_type === 'audio')
  return {
    ok: true,
    summary: {
      container,
      formatName: format.format_name,
      duration: chosen.duration ?? positive(format.duration),
      videoStreamIndex: chosen.index,
      videoCount: videos.length,
      codec: chosen.codec,
      width: chosen.width,
      height: chosen.height,
      audioCount: audio.length,
      audioCodecs: audio.map(stream => typeof stream.codec_name === 'string' ? stream.codec_name.toLowerCase() : ''),
      subtitleCount: streams.filter(stream => stream.codec_type === 'subtitle').length,
      dataCount: streams.filter(stream => stream.codec_type === 'data').length,
    },
  }
}

/** A non-zero FFprobe status is a bad file, never a silent "no audio" result. */
export function interpretProbe(exitCode: number, body: string): ProbeParseResult {
  if (exitCode !== 0) return { ok: false, code: 'corrupt' }
  try {
    return parseProbeDocument(JSON.parse(body))
  }
  catch {
    return { ok: false, code: 'unreadable' }
  }
}
