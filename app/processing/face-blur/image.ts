import {
  assertImageSize, BLACK_WHITE_MAX_BYTES, inspectBlackAndWhiteFile,
} from '../black-and-white/image'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { openCompressionImage } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import type { NormalizedRect } from '../screenshot-redactor/geometry'

export const FACE_BLUR_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
export const FACE_BLUR_MAX_BYTES = BLACK_WHITE_MAX_BYTES
export const MAX_AREAS = 64
export type BlurStyle = 'blur' | 'pixelate' | 'solid'
export type OutputFormat = ImageCompressionMimeType | 'original'
export interface FaceArea extends NormalizedRect {
  id: number
  kind: 'face' | 'manual'
  selected: boolean
}

export async function readFaceBlurImage(file: File, signal: AbortSignal) {
  // Reuse the bounded header/animation checks for single-frame JPEG, PNG and WebP.
  const header = await inspectBlackAndWhiteFile(file, signal)
  const source = await openCompressionImage(file, signal)
  try {
    throwIfProcessingAborted(signal)
    assertImageSize(source.width, source.height)
    const sameSize = source.width === header.width && source.height === header.height
    const rotatedSize = source.width === header.height && source.height === header.width
    if (!sameSize && !rotatedSize) throw new ProcessingError('invalid-input', 'invalid')
    return { ...source, file, mimeType: header.mimeType }
  }
  catch (error) {
    source.dispose()
    throw error
  }
}

export type FaceBlurImage = Awaited<ReturnType<typeof readFaceBlurImage>>

export function scaledSize(width: number, height: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}
