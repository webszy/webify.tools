import type { ProbeSummary } from '../video-mute/probeVideo'
import type { VideoEngine } from '../video-mute/ffmpegClient'

export * from './constraints'
export type LoudnessPhase = 'loading' | 'analyzing' | 'normalizing' | 'verifying'
export type LoudnessErrorCode = 'cancelled' | 'unsupported' | 'empty' | 'too-large' | 'corrupt' | 'no-audio' | 'silent' | 'engine-failed' | 'analysis-failed' | 'process-failed' | 'output-invalid' | 'target-invalid' | 'direction' | 'too-long'
export interface LoudnessMeasurement {
  inputI: number
  inputTP: number
  inputLRA: number
  inputThresh: number
  targetOffset: number
}
export interface LoudnessAnalysis {
  source: ProbeSummary
  measurement: LoudnessMeasurement
  /** Absolute stream index: default audio disposition, or the first audio. */
  primaryAudioStreamIndex?: number
}
export interface LoudnessOutput {
  bytes: Uint8Array
  summary: ProbeSummary
  original: LoudnessMeasurement
  actual: LoudnessMeasurement
  target: number
  normalization: 'linear' | 'dynamic'
  limited: boolean
}
export interface LoudnessContext {
  signal?: AbortSignal
  onPhase?: (phase: LoudnessPhase) => void
}
export type LoudnessEngine = VideoEngine

export class VideoLoudnessError extends Error {
  constructor(public readonly code: LoudnessErrorCode, options?: ErrorOptions) {
    super(code, options)
    this.name = 'VideoLoudnessError'
  }
}
