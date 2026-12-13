import type { compressionMimeTypes } from './constraints'

export type ImageCompressionMimeType = typeof compressionMimeTypes[number]
export type LossyImageMimeType = Exclude<ImageCompressionMimeType, 'image/png'>

export interface ImageCompressionInput {
  file: File
  /** JPEG / WebP quality on the UI scale, 40–100. PNG ignores this setting. */
  quality?: number
}

export interface ImageCompressionResult {
  blob: Blob
  originalSize: number
  compressedSize: number
  width: number
  height: number
  mimeType: ImageCompressionMimeType
}

export interface CompressionImageMetadata {
  width: number
  height: number
  mimeType: ImageCompressionMimeType
}

/** Tool payloads travel over the existing shared Worker protocol. */
export type ImageCompressionWorkerPayload =
  | { kind: 'support', mimeType: LossyImageMimeType }
  | { kind: 'compress', file: File, mimeType: LossyImageMimeType, quality: number }
  | { kind: 'png', bytes: ArrayBuffer, originalSize: number }

export type ImageCompressionWorkerResult =
  | { kind: 'support', supported: boolean }
  | { kind: 'compressed', result: ImageCompressionResult }
