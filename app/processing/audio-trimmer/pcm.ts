import type { Settings, Source } from './audio'
import { retainedSegments } from '../video-trimmer/range'

// Only the canonical 44-byte PCM header is safe to reuse verbatim. Leave extended
// headers, metadata, ancillary chunks and conversions to the normal encoder.
export async function plainPcm(file: Blob, source: Source) {
  if (source.format !== 'wav' || file.size <= 44) return false
  const header = new DataView(await file.slice(0, 44).arrayBuffer())
  const stride = source.channels * 2
  return header.getUint32(0) === 0x52494646 && header.getUint32(4, true) === file.size - 8
    && header.getUint32(8) === 0x57415645 && header.getUint32(12) === 0x666d7420
    && header.getUint32(16, true) === 16 && header.getUint16(20, true) === 1
    && header.getUint16(22, true) === source.channels && header.getUint32(24, true) === source.rate
    && header.getUint32(28, true) === source.rate * stride && header.getUint16(32, true) === stride
    && header.getUint16(34, true) === 16 && header.getUint32(36) === 0x64617461
    && header.getUint32(40, true) === file.size - 44 && (file.size - 44) % stride === 0
    && Math.round((file.size - 44) * 1000 / (source.rate * stride)) === source.duration
}

export function copyPcm(source: Source, settings: Settings) {
  return source.plainPcm && settings.format === 'wav' && settings.gain === 100 && !settings.fadeIn && !settings.fadeOut
}

export async function slicePcm(file: Blob, source: Source, settings: Settings) {
  if (!copyPcm(source, settings) || !await plainPcm(file, source)) throw Error('input')
  const offset = (ms: number) => ms === source.duration ? file.size : 44 + Math.round(ms * source.rate / 1000) * source.channels * 2
  const slices = retainedSegments(settings.range, source.duration, settings.action).map(part => file.slice(offset(part.start), offset(part.end)))
  const size = slices.reduce((n, part) => n + part.size, 0)
  if (!size || size > file.size - 44) throw Error('range')
  const header = new DataView(await file.slice(0, 44).arrayBuffer())
  header.setUint32(4, size + 36, true)
  header.setUint32(40, size, true)
  return {
    output: new Blob([header, ...slices], { type: 'audio/wav' }),
    duration: Math.round(size * 1000 / (source.rate * source.channels * 2)),
  }
}
