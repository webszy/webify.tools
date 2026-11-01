import type { ProbeSummary } from '../video-mute/probeVideo'
import type { VideoEngine } from '../video-mute/ffmpegClient'
import type { TimeRange, TrimAction, TrimMode } from './range'

export type TrimErrorCode = 'cancelled' | 'empty' | 'too-large' | 'unsupported' | 'corrupt' | 'unplayable' | 'engine' | 'range' | 'empty-output' | 'encoder' | 'processing' | 'output' | 'fast-boundary'
export class VideoTrimError extends Error {
  constructor(readonly code: TrimErrorCode) { super(code); this.name = 'VideoTrimError' }
}
export type TrimEngine = VideoEngine
export interface TrimSource extends ProbeSummary {
  durationMs: number
  videoStart: number
  formatStart: number
  audioStreamIndex?: number
  frameRate: number
  rotation?: number
}
export interface TrimOptions { range: TimeRange, action: TrimAction, mode: TrimMode }
export interface TrimCapabilities { precise: boolean }
export interface TrimOutput {
  bytes: Uint8Array
  summary: TrimSource
  segments: TimeRange[]
  mode: TrimMode
}
export type TrimStage = 'loading' | 'reading' | 'exporting' | 'verifying'
export interface TrimContext { signal?: AbortSignal, onStage?: (stage: TrimStage) => void }
