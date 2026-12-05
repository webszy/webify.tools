import type { ImageCompressionMimeType } from '../image-compression/types'
import type { TargetSizeOutput } from './compress'

export interface TargetSizeInput {
  file: File
  targetBytes: number
  outputFormat: 'keep' | ImageCompressionMimeType
  allowResize: boolean
  background: string
}

export interface TargetSizeResult extends TargetSizeOutput {
  processingTimeMs: number
}

/** Plain data for the Worker. The Worker rebuilds the byte target and decodes once. */
export interface TargetSizeWorkerPayload {
  file: File
  mimeType: ImageCompressionMimeType
  targetBytes: number
  outputFormat: TargetSizeInput['outputFormat']
  allowResize: boolean
  background: string
}
