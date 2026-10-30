export { detectionTypes, defaultRedactionOptions } from '~/processing/redaction/types'
export type { DetectionType, RedactionStyle, RedactionOptions, RedactionMatch } from '~/processing/redaction/types'

export const redactionExtensions = ['txt', 'md', 'log', 'json', 'csv', 'doc', 'docx', 'xls', 'xlsx'] as const
export const redactionAccept = redactionExtensions.map(extension => `.${extension}`).join(',')
export const redactionFormats = redactionExtensions.map(extension => `.${extension}`).join(' · ')

export type RedactionReviewState = 'empty' | 'selected' | 'scanning' | 'review' | 'completed' | 'error'
