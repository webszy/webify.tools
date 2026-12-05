import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'
import type { ProcessingProgress } from '../types'
import { MAX_QUALITY_PROBES } from './constants'
import { assertEncodableDimensions, resizeCandidates } from './dimensions'
import type { EncodeRequest } from './paint'
import { nextQualityProbe, type SizeCandidate } from './search'
import { normalizeBackground, type ParsedTargetSize } from './units'

export type TargetSizeFailureReason = 'png-lossless' | 'quality-floor'

export interface TargetSizeSource {
  blob: Blob
  mimeType: ImageCompressionMimeType
  width: number
  height: number
}

export interface TargetSizeRequest {
  target: ParsedTargetSize
  outputFormat: 'keep' | ImageCompressionMimeType
  allowResize: boolean
  background: string
}

export interface TargetSizeDependencies {
  signal?: AbortSignal
  onProgress?: (progress: ProcessingProgress) => void
  encode: (request: EncodeRequest) => Promise<Blob>
  /** Return owned PNG bytes. The caller uses the byte length as the file size. */
  optimizePng: (bytes: Uint8Array, width: number, height: number) => Promise<Uint8Array>
}

export interface TargetSizeOutput {
  blob: Blob
  originalSize: number
  outputSize: number
  originalWidth: number
  originalHeight: number
  outputWidth: number
  outputHeight: number
  outputFormat: ImageCompressionMimeType
  compressionRatio: number
  quality: number | null
  targetAchieved: boolean
  resized: boolean
  preservedOriginalBytes: boolean
  failureReason?: TargetSizeFailureReason
}

interface Attempt extends SizeCandidate {
  blob: Blob
  preservedOriginalBytes: boolean
}

export function resolveOutputMime(source: ImageCompressionMimeType, format: TargetSizeRequest['outputFormat']): ImageCompressionMimeType {
  return format === 'keep' ? source : format
}

function finish(source: TargetSizeSource, outputFormat: ImageCompressionMimeType, targetBytes: number, attempt: Attempt, failureReason?: TargetSizeFailureReason): TargetSizeOutput {
  const targetAchieved = attempt.bytes <= targetBytes
  return {
    blob: attempt.blob,
    originalSize: source.blob.size,
    outputSize: attempt.bytes,
    originalWidth: source.width,
    originalHeight: source.height,
    outputWidth: attempt.width,
    outputHeight: attempt.height,
    outputFormat,
    compressionRatio: source.blob.size > 0 ? attempt.bytes / source.blob.size : 1,
    quality: attempt.quality,
    targetAchieved,
    resized: attempt.width !== source.width || attempt.height !== source.height,
    preservedOriginalBytes: attempt.preservedOriginalBytes,
    failureReason: targetAchieved ? undefined : failureReason,
  }
}

/**
 * Search for a file at or below the target.
 * Every encode is requested from the original image at one size. Results above the target stay unsuccessful.
 */
export async function compressToTarget(source: TargetSizeSource, request: TargetSizeRequest, deps: TargetSizeDependencies): Promise<TargetSizeOutput> {
  const { signal } = deps
  throwIfProcessingAborted(signal)
  if (!source.blob.size) throw new ProcessingError('invalid-input', 'This image is empty. Choose another image.')
  assertEncodableDimensions(source.width, source.height)
  const outputFormat = resolveOutputMime(source.mimeType, request.outputFormat)
  const background = normalizeBackground(request.background)
  const targetBytes = request.target.bytes
  if (source.blob.size <= targetBytes && outputFormat === source.mimeType) {
    return finish(source, outputFormat, targetBytes, {
      blob: source.blob,
      bytes: source.blob.size,
      width: source.width,
      height: source.height,
      quality: null,
      preservedOriginalBytes: true,
    })
  }

  const sizes = request.allowResize ? resizeCandidates(source.width, source.height) : []
  const probesPerSize = outputFormat === 'image/png' ? 1 : MAX_QUALITY_PROBES
  const budget = Math.max(1, probesPerSize + sizes.length * probesPerSize)
  let completed = 0
  const report = (stage: string) => {
    completed += 1
    deps.onProgress?.({ value: Math.min(0.95, completed / budget), stage })
  }

  let smallest: Attempt | null = null
  const note = (attempt: Attempt | null) => {
    if (!attempt || attempt.bytes <= 0) return
    if (!smallest || attempt.bytes < smallest.bytes || (attempt.bytes === smallest.bytes && attempt.width * attempt.height > smallest.width * smallest.height)) {
      smallest = attempt
    }
  }

  if (outputFormat === 'image/png') {
    const original = await optimizedPng(source, source.width, source.height, deps, report)
    if (original.bytes <= targetBytes) return finish(source, outputFormat, targetBytes, original)
    note(original)
    for (const size of sizes) {
      throwIfProcessingAborted(signal)
      const resized = await optimizedPng(source, size.width, size.height, deps, report, true)
      if (resized.bytes <= targetBytes) return finish(source, outputFormat, targetBytes, resized)
      note(resized)
    }
    return miss(source, outputFormat, targetBytes, smallest, 'png-lossless')
  }

  const full = await searchLossy(source, outputFormat, source.width, source.height, targetBytes, background, deps, report)
  if (full.meeting) return finish(source, outputFormat, targetBytes, full.meeting)
  note(full.smallest)
  for (const size of sizes) {
    throwIfProcessingAborted(signal)
    const resized = await searchLossy(source, outputFormat, size.width, size.height, targetBytes, background, deps, report)
    if (resized.meeting) return finish(source, outputFormat, targetBytes, resized.meeting)
    note(resized.smallest)
  }
  return miss(source, outputFormat, targetBytes, smallest, 'quality-floor')
}

function miss(source: TargetSizeSource, outputFormat: ImageCompressionMimeType, targetBytes: number, smallest: Attempt | null, reason: TargetSizeFailureReason): TargetSizeOutput {
  const originalIsSmaller = outputFormat === source.mimeType && source.blob.size > 0 && (!smallest || source.blob.size <= smallest.bytes)
  const chosen: Attempt | null = originalIsSmaller
    ? { blob: source.blob, bytes: source.blob.size, width: source.width, height: source.height, quality: null, preservedOriginalBytes: true }
    : smallest
  if (!chosen) throw new ProcessingError('processing-failed', 'Unable to compress this image.')
  return finish(source, outputFormat, targetBytes, chosen, reason)
}

async function searchLossy(
  source: TargetSizeSource,
  mimeType: ImageCompressionMimeType,
  width: number,
  height: number,
  targetBytes: number,
  background: string,
  deps: TargetSizeDependencies,
  report: (stage: string) => void,
) {
  const samples: { quality: number, bytes: number }[] = []
  let meeting: Attempt | null = null
  let smallest: Attempt | null = null
  while (samples.length < MAX_QUALITY_PROBES) {
    const quality = nextQualityProbe(samples, targetBytes)
    if (quality == null || samples.some(sample => sample.quality === quality)) break
    throwIfProcessingAborted(deps.signal)
    const blob = await deps.encode({ mimeType, quality, width, height, background })
    throwIfProcessingAborted(deps.signal)
    report(width === source.width && height === source.height ? 'searching' : 'resizing')
    const attempt = rememberLossy(blob, width, height, quality)
    samples.push({ quality, bytes: attempt.bytes })
    if (!smallest || attempt.bytes < smallest.bytes) smallest = attempt
    if (attempt.bytes <= targetBytes && (!meeting || quality > (meeting.quality ?? 0))) meeting = attempt
  }
  return { smallest, meeting }
}

function rememberLossy(blob: Blob, width: number, height: number, quality: number): Attempt {
  return { blob, bytes: blob.size, width, height, quality, preservedOriginalBytes: false }
}

async function optimizedPng(
  source: TargetSizeSource,
  width: number,
  height: number,
  deps: TargetSizeDependencies,
  report: (stage: string) => void,
  resized = false,
): Promise<Attempt> {
  throwIfProcessingAborted(deps.signal)
  const encoded = resized
    ? await deps.encode({ mimeType: 'image/png', quality: null, width, height, background: '#ffffff' })
    : source.mimeType === 'image/png'
      ? source.blob
      : await deps.encode({ mimeType: 'image/png', quality: null, width, height, background: '#ffffff' })
  throwIfProcessingAborted(deps.signal)
  const optimized = await deps.optimizePng(new Uint8Array(await encoded.arrayBuffer()), width, height)
  throwIfProcessingAborted(deps.signal)
  report(resized ? 'resizing' : 'optimizing')
  const owned = new Uint8Array(optimized)
  const bytes = owned.byteLength
  const smaller = bytes > 0 && bytes < encoded.size
  return {
    blob: smaller ? new Blob([owned], { type: 'image/png' }) : encoded,
    bytes: smaller ? bytes : encoded.size,
    width,
    height,
    quality: null,
    preservedOriginalBytes: !resized && encoded === source.blob && !smaller,
  }
}
