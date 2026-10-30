import type { Candidate } from '../types'

export function detectEmails(text: string): Candidate[] {
  const results: Candidate[] = []
  // Consume the whole domain before validating it. A capped label repetition can
  // redact a valid prefix while leaving the remaining domain in the output.
  const pattern = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Z0-9.-]+/gi
  for (const match of text.matchAll(pattern)) {
    const value = match[0].replace(/\.+$/, ''), local = value.slice(0, value.indexOf('@')), domain = value.slice(value.indexOf('@') + 1)
    if (value.length > 254 || domain.length > 253 || !domain.split('.').every(label => /^[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?$/i.test(label))) continue
    if (local.startsWith('.') || local.endsWith('.') || local.includes('..') || !/\.(?:[A-Z]{2,63}|xn--[A-Z0-9-]{2,59})$/i.test(domain)) continue
    if (/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]/i.test(text[match.index - 1] ?? '') || /[A-Z0-9_-]/i.test(text[match.index + value.length] ?? '')) continue
    results.push({ type: 'email', start: match.index, end: match.index + value.length, confidence: 'high' })
  }
  return results
}
