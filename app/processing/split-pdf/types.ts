export interface SplitPdfInput {
  file: File
  pageCount: number
  groups: readonly (readonly number[])[]
}

export interface SplitPdfFile {
  name: string
  pageLabel: string
  pageCount: number
  bytes: Uint8Array
}

export interface SplitPdfResult {
  files: SplitPdfFile[]
}

export interface SplitWorkerPayload {
  bytes: ArrayBuffer
  groups: number[][]
}

export interface SplitWorkerPart {
  pages: number[]
  bytes: Uint8Array
}
