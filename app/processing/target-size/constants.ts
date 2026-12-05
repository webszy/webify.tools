import type { ImageCompressionMimeType } from '../image-compression/types'

/** Decimal units for this tool. 1 KB is 1,000 bytes and 1 MB is 1,000,000 bytes. */
export const TARGET_KILOBYTE = 1_000
export const TARGET_MEGABYTE = 1_000_000

export const MIN_TARGET_BYTES = TARGET_KILOBYTE
export const MAX_TARGET_BYTES = 20 * TARGET_MEGABYTE

/** Same quality window as Compress Image. The search never goes below this floor. */
export const MIN_QUALITY = 40
export const MAX_QUALITY = 100
export const MAX_QUALITY_PROBES = 8

export const MIN_EDGE = 64
export const MAX_DIMENSION = 32_767
export const MAX_PIXELS = 64 * 1024 * 1024

/** Largest first. A step below the minimum edge is skipped. */
export const RESIZE_SCALES = [0.85, 0.7, 0.55, 0.4, 0.25] as const

export const TARGET_PRESETS = [
  { id: '20kb', amount: 20, unit: 'kb' },
  { id: '50kb', amount: 50, unit: 'kb' },
  { id: '100kb', amount: 100, unit: 'kb' },
  { id: '200kb', amount: 200, unit: 'kb' },
  { id: '500kb', amount: 500, unit: 'kb' },
  { id: '1mb', amount: 1, unit: 'mb' },
] as const

export type TargetUnit = 'kb' | 'mb'
export type TargetOutputFormat = 'keep' | ImageCompressionMimeType

export const DEFAULT_TARGET_AMOUNT = '100'
export const DEFAULT_TARGET_UNIT: TargetUnit = 'kb'
export const DEFAULT_BACKGROUND = '#ffffff'
