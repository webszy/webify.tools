export type FrameSelection =
  | { mode: 'interval', intervalSeconds: number }
  | { mode: 'count', frameCount: number }

export type VideoFrameExtractorInput = FrameSelection & { file: File }

export interface VideoMetadata {
  duration: number
  videoWidth: number
  videoHeight: number
}

export interface ExtractedVideoFrame {
  index: number
  timestamp: number
  blob: Blob
  width: number
  height: number
}

export interface VideoFrameExtractorResult extends VideoMetadata {
  frames: ExtractedVideoFrame[]
}

// Tool-specific payloads inside the shared WorkerRequest / WorkerResponse envelope.
export type FrameWorkerPayload =
  | { kind: 'support' }
  | { kind: 'encode', bitmap: ImageBitmap, index: number, timestamp: number }

export type FrameWorkerResult =
  | { kind: 'support', supported: boolean }
  | { kind: 'frame', frame: ExtractedVideoFrame }
