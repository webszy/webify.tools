import type { MatchType, RedactionOptions } from './types'

export function replacementFor(value: string, type: MatchType, options: RedactionOptions): string {
  if (options.style === 'custom') return options.replacement
  if (options.style !== 'partial') return '[REDACTED]'
  if (type === 'card') return `•••• •••• •••• ${value.replace(/\D/g, '').slice(-4)}`
  if (type === 'phone') return `••••••${value.replace(/\D/g, '').slice(-2)}`
  if (type === 'email') return '••••@••••'
  if (type === 'ip') return `${value.split('.').slice(0, 2).join('.')}.xxx.xxx`
  return '[REDACTED]'
}

export function maskedPreview(value: string, type: MatchType): string {
  // Credentials and manual selections never expose prefixes or suffixes in review.
  return type === 'card' ? `•••• ${value.replace(/\D/g, '').slice(-4)}` : '••••••••'
}
