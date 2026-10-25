import type { ContactSheetLayout } from './layout'

export type ContactSheetBackground = 'black' | 'white'
export type ContactSheetFormat = 'png' | 'jpg'

/** Layout settings the user can change; changing any of them invalidates a sheet. */
export interface ContactSheetSettings {
  frames: number
  columns: number
  /** Gap between frames and the outer margin, in output pixels. */
  spacing: number
  showTimestamps: boolean
  showNumbers: boolean
  background: ContactSheetBackground
}

export interface VideoContactSheetInput {
  file: File
  settings: ContactSheetSettings
  format: ContactSheetFormat
  quality: number
}

export interface ContactSheetFrame {
  index: number
  /** Sampled time in seconds. */
  time: number
  /** `HH:MM:SS`, drawn under the frame when timestamps are on. */
  label: string
}

export interface VideoContactSheetResult {
  blob: Blob
  mimeType: 'image/png' | 'image/jpeg'
  width: number
  height: number
  frameWidth: number
  frameHeight: number
  frames: ContactSheetFrame[]
  /** Identifies the layout that produced this image, for staleness checks. */
  layoutKey: string
}

export type { ContactSheetLayout }
