import type { Candidate } from '../types'

export function passesLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false
  let sum = 0, double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i])
    if (double) { digit *= 2; if (digit > 9) digit -= 9 }
    sum += digit
    double = !double
  }
  return sum % 10 === 0
}

export function detectCards(text: string): Candidate[] {
  const results: Candidate[] = []
  const pattern = /\d(?:[ -]?\d){12,18}/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) {
    if (/\d/.test(text[match.index - 1] ?? '') || !/^[2-6]/.test(match[0])) continue
    let digits = '', length = 0
    for (let i = 0; i < match[0].length; i++) {
      if (/\d/.test(match[0][i]!)) digits += match[0][i]
      if (!/\d/.test(text[match.index + i + 1] ?? '') && passesLuhn(digits)) length = i + 1
    }
    if (!length) continue
    results.push({ type: 'card', start: match.index, end: match.index + length, confidence: 'high' })
    pattern.lastIndex = match.index + length
  }
  return results
}
