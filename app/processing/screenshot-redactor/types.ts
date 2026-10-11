import type { ImageCompressionMimeType } from '../image-compression/types'

export type RedactionMode = 'solid' | 'blur' | 'pixelate'

/** Normalized to the oriented source image. Each value is in 0..1. */
export interface RedactionRegion {
  id: string
  type: RedactionMode
  x: number
  y: number
  width: number
  height: number
}

export interface ScreenshotRedactionInput {
  file: File
  regions: RedactionRegion[]
}

export interface ScreenshotRedactionResult {
  blob: Blob
  width: number
  height: number
  mimeType: ImageCompressionMimeType
}

/** Business payload over the existing Worker protocol. */
export interface ScreenshotRedactionWorkerPayload {
  kind: 'redact'
  file: File
  regions: RedactionRegion[]
  mimeType: ImageCompressionMimeType
}

export interface ScreenshotRedactionWorkerResult {
  kind: 'redacted'
  result: ScreenshotRedactionResult
}

export const SOLID_COLOR = '#111318'
export const SOLID_RGBA = [0x11, 0x13, 0x18, 0xff] as const
/** High-quality re-encode, matching the image transform tools. */
export const OUTPUT_QUALITY = 0.92
export const MIN_DRAG_CSS_PX = 8
export const MAX_PREVIEW_DPR = 2
export const MAX_CANVAS_DIMENSION = 32767
export const MAX_CANVAS_PIXELS = 64 * 1024 * 1024
