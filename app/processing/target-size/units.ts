import { ProcessingError } from '../errors'
import { MAX_TARGET_BYTES, MIN_TARGET_BYTES, TARGET_KILOBYTE, TARGET_MEGABYTE, type TargetUnit } from './constants'

export type TargetSizeError = 'invalid' | 'too-small' | 'too-large'
export const TARGET_FRACTION_DIGITS = 3
const targetPattern = new RegExp(`^\\d+(\\.\\d{1,${TARGET_FRACTION_DIGITS}})?$`)

export interface ParsedTargetSize {
  bytes: number
  amount: number
  unit: TargetUnit
  token: string
}

/** Accept a plain positive decimal with at most three fractional digits. */
export function parseTargetSize(raw: string, unit: TargetUnit): ParsedTargetSize | TargetSizeError {
  const text = raw.trim()
  if (!targetPattern.test(text)) return 'invalid'
  const amount = Number(text)
  if (amount <= 0) return 'invalid'
  const bytes = Math.round(amount * (unit === 'mb' ? TARGET_MEGABYTE : TARGET_KILOBYTE))
  if (bytes > MAX_TARGET_BYTES) return 'too-large'
  if (bytes < MIN_TARGET_BYTES) return 'too-small'
  return { bytes, amount, unit, token: targetSizeToken(amount, unit) }
}

export function targetSizeToken(amount: number, unit: TargetUnit): string {
  const text = new Intl.NumberFormat('en', { maximumFractionDigits: TARGET_FRACTION_DIGITS, useGrouping: false }).format(amount)
  return `${text}${unit}`
}

export function decimalSizeParts(bytes: number, locale: string) {
  const safe = Number.isFinite(bytes) ? Math.max(0, Math.round(bytes)) : 0
  const bytesLabel = new Intl.NumberFormat(locale).format(safe)
  if (safe < TARGET_KILOBYTE) return { amount: bytesLabel, unit: 'B' as const, bytes: bytesLabel }
  const mega = safe >= TARGET_MEGABYTE
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(safe / (mega ? TARGET_MEGABYTE : TARGET_KILOBYTE))
  return { amount, unit: mega ? 'MB' as const : 'KB' as const, bytes: bytesLabel }
}

export function normalizeBackground(value: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : '#ffffff'
}

export function assertTargetBytes(bytes: number): void {
  if (!Number.isSafeInteger(bytes) || bytes < MIN_TARGET_BYTES) {
    throw new ProcessingError('invalid-input', 'Enter a target size of at least 1 KB.')
  }
  if (bytes > MAX_TARGET_BYTES) throw new ProcessingError('invalid-input', 'Enter a target size of 20 MB or less.')
}

export function targetSettingsKey(settings: {
  targetBytes: number
  outputFormat: string
  allowResize: boolean
  background: string
}): string {
  return `${settings.targetBytes}|${settings.outputFormat}|${settings.allowResize ? 1 : 0}|${normalizeBackground(settings.background)}`
}
