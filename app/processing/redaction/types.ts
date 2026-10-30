export const detectionTypes = ['email', 'phone', 'ip', 'card', 'token'] as const
export type DetectionType = typeof detectionTypes[number]
export type MatchType = DetectionType | 'manual'
export type RedactionStyle = 'replace' | 'partial' | 'custom'
export type Confidence = 'high' | 'medium' | 'low'
export type Decision = 'redact' | 'keep'

export interface RedactionOptions {
  detectionTypes: DetectionType[]
  style: RedactionStyle
  replacement: string
}

export interface RedactionLocation {
  kind: 'text' | 'json' | 'csv' | 'word' | 'cell' | 'sheet'
  line?: number
  column?: number
  path?: string
  row?: number
  part?: string
  paragraph?: number
  sheet?: string
  sheetIndex?: number
  cell?: string
}

/** Offsets are UTF-16 code units, matching JS slice and textarea selections. */
export interface RedactionMatch {
  id: string
  type: MatchType
  start: number
  end: number
  maskedPreview: string
  confidence: Confidence
  decision: Decision
  sourceId: string
  location?: RedactionLocation
}

export interface TextSegment {
  id: string
  text: string
  location: RedactionLocation
  sensitiveField?: boolean
}

export interface Candidate { type: MatchType, start: number, end: number, confidence: Confidence }
export interface ManualRange { start: number, end: number }
export interface DetectContext {
  sourceId?: string
  location?: RedactionLocation
  sensitiveField?: boolean
  manualRanges?: readonly ManualRange[]
}

export function defaultRedactionOptions(): RedactionOptions {
  return { detectionTypes: [...detectionTypes], style: 'replace', replacement: '' }
}
