import { applyRedactions, detectSensitiveData, validateRedactedText } from './engine'
import type { ManualRange, RedactionMatch, RedactionOptions } from './types'
import type { FileExportResult, FileScanResult } from './file-adapters/types'

export interface TextRedactionTask {
  kind: 'text'
  text: string
  options: RedactionOptions
  manualRanges?: ManualRange[]
  decisions?: Record<string, 'keep' | 'redact'>
}
export interface TextRedactionResult { kind: 'text', matches: RedactionMatch[], output: string }
export type RedactionTask = TextRedactionTask
  | { kind: 'file-scan', file: File, options: RedactionOptions }
  | { kind: 'file-export', decisions: Record<string, 'keep' | 'redact'>, options: RedactionOptions, confirmed: boolean }
  | { kind: 'warm', files: boolean }
export type RedactionResult = TextRedactionResult | FileScanResult | FileExportResult | { kind: 'warm', resources: string[] }

export function processTextTask(task: TextRedactionTask): TextRedactionResult {
  const matches = detectSensitiveData(task.text, task.options, { manualRanges: task.manualRanges })
    .map(match => ({ ...match, decision: task.decisions?.[match.id] ?? match.decision }))
  const output = applyRedactions(task.text, matches, task.options)
  validateRedactedText(task.text, output, matches, task.options)
  return { kind: 'text', matches, output }
}

