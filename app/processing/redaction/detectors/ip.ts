import type { Candidate } from '../types'

export function detectIPv4(text: string): Candidate[] {
  const results: Candidate[] = []
  for (const match of text.matchAll(/\d{1,3}(?:\.\d{1,3}){3}/g)) {
    const start = match.index, end = start + match[0].length
    if (/\d/.test(text[start - 1] ?? '') || text[start - 1] === '.' && /\d/.test(text[start - 2] ?? '')
      || /\d/.test(text[end] ?? '') || text[end] === '.' && /\d/.test(text[end + 1] ?? '')) continue
    if (!match[0].split('.').every(octet => Number(octet) <= 255 && (octet === '0' || !octet.startsWith('0')))) continue
    results.push({ type: 'ip', start: match.index, end: match.index + match[0].length, confidence: 'high' })
  }
  return results
}
