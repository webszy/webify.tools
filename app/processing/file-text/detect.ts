import { FILE_TEXT_FORMATS, type FileTextFormat } from './types'

/**
 * The extension is authoritative. Browsers report inconsistent or empty MIME
 * types for `.md`, `.doc` and `.docx`, and a `.docx` must never be routed to
 * the legacy `.doc` parser, so the file name decides.
 */
const EXTENSION_FORMATS: Record<string, FileTextFormat> = {
  pdf: 'pdf',
  doc: 'doc',
  docx: 'docx',
  txt: 'txt',
  md: 'md',
}

/** MIME types used only when the file name has no recognizable extension. */
const MIME_FORMATS: Record<string, FileTextFormat> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
}

/** Lower-case extension without the dot, or `''` when there is none. */
export function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  if (dot <= 0 || dot === base.length - 1) return ''
  return base.slice(dot + 1).toLowerCase()
}

/** Detect the parser to use, or `null` for an unsupported file. */
export function detectFileFormat(name: string, mimeType = ''): FileTextFormat | null {
  const byExtension = EXTENSION_FORMATS[fileExtension(name)]
  if (byExtension) return byExtension
  return MIME_FORMATS[mimeType.trim().toLowerCase()] ?? null
}

/** `accept` attribute value for the FilePicker, derived from the format list. */
export const FILE_TEXT_ACCEPT = FILE_TEXT_FORMATS.map(format => `.${format}`).join(',')
