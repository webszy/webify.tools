export interface MergePdfInput {
  files: readonly File[]
}

export interface MergePdfResult {
  bytes: Uint8Array
  pageCount: number
}

export interface MergeWorkerPayload {
  sources: ArrayBuffer[]
}

export type MergeWorkerResult = MergePdfResult
