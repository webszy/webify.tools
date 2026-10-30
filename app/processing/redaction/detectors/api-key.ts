import type { Candidate } from '../types'
import { REDACTION_LIMITS, RedactionError } from '../validation'

export function detectTokens(text: string): Candidate[] {
  const results: Candidate[] = []
  const add = (start: number, value: string) => {
    if (value.length > REDACTION_LIMITS.tokenCharacters) throw new RedactionError('tooLarge')
    if (value.trim() === '[REDACTED]') return
    if (value.trim()) results.push({ type: 'token', start, end: start + value.length, confidence: 'high' })
  }
  for (const match of text.matchAll(/\bAuthorization[ \t]*:[ \t]*([^\r\n]+)/gi)) add(match.index + match[0].length - match[1]!.length, match[1]!)
  for (const match of text.matchAll(/\b(?:Bearer|Basic|Token)[ \t]+([A-Za-z0-9._~+/-]{8,}={0,2})/gi)) add(match.index + match[0].length - match[1]!.length, match[1]!)
  // Consume each JWT-like token once, then validate its segments. Repeated eyJ
  // prefixes without dots must not restart an unbounded search at every prefix.
  for (const match of text.matchAll(/\beyJ[A-Za-z0-9_.-]*/g)) {
    const value = match[0].replace(/\.+$/, '')
    if (/^eyJ[A-Za-z0-9_-]{2,}\.[A-Za-z0-9_-]{2,}\.[A-Za-z0-9_-]{2,}$/.test(value)) add(match.index, value)
  }
  // Read a complete explicitly prefixed credential, then enforce the shared size
  // limit. Regex length caps and a final word boundary can silently leave a suffix.
  for (const match of text.matchAll(/\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{16,}|(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16,}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{12,})/g)) add(match.index, match[0])
  const fields = /\b(?:api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|auth(?:orization)?|token|password|passwd|secret|client[-_ ]?secret|private[-_ ]?key)["']?[ \t]*[:=][ \t]*/gi
  for (const match of text.matchAll(fields)) {
    let start = match.index + match[0].length
    if (text.startsWith('[REDACTED]', start) && (!text[start + 10] || /[\s,;}\]]/.test(text[start + 10]!))) continue
    const quote = text[start] === '"' || text[start] === "'" ? text[start++] : ''
    let end = start
    let escaped = false
    while (end < text.length) {
      const char = text[end]!
      if (quote) {
        if (!escaped && char === quote) break
        if (char === '\r' || char === '\n') break
        if (!escaped && char === '\\') escaped = true
        else escaped = false
      }
      else if (/[\s,;}\]]/.test(char)) break
      if (end - start > REDACTION_LIMITS.tokenCharacters) throw new RedactionError('tooLarge')
      end++
    }
    add(start, text.slice(start, end))
  }
  return results
}
