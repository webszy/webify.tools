import type { Candidate } from '../types'

export function detectPhones(text: string): Candidate[] {
  const results: Candidate[] = []
  const pattern = /(?:(?:\+86|0086)[ -]?)?1[3-9]\d[ -]?\d{4}[ -]?\d{4}|(?:\+?1[ -]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[ -]?[2-9]\d{2}[ -]?\d{4}|(?:\+(?!1\b|86\b)|00(?!1\b|86\b))[1-9]\d{0,2}(?:[ ()-]{0,3}\d){6,12}/g
  for (const match of text.matchAll(pattern)) {
    const raw = match[0], digits = raw.replace(/\D/g, '')
    if (/\d/.test(text[match.index - 1] ?? '') || /\d/.test(text[match.index + raw.length] ?? '') || /^(\d)\1+$/.test(digits)) continue
    const mainland = /^(?:(?:00)?86)?1[3-9]\d{9}$/.test(digits)
    const northAmerican = /^(?:1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits) && !/^\+[^1]/.test(raw)
    const international = /^(?:\+|00)[1-9]/.test(raw) && digits.length >= 9 && digits.length <= (raw.startsWith('00') ? 17 : 15)
    if (!mainland && !northAmerican && !international) continue
    // Dotted numbers are IP/version candidates unless an explicit country code is present.
    if (raw.includes('.') && !raw.startsWith('+') && !raw.startsWith('00')) continue
    results.push({ type: 'phone', start: match.index, end: match.index + raw.length, confidence: mainland ? 'high' : 'medium' })
  }
  return results
}
