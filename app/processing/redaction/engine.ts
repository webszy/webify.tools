import { detectEmails } from './detectors/email'
import { detectPhones } from './detectors/phone'
import { detectIPv4 } from './detectors/ip'
import { detectCards } from './detectors/credit-card'
import { detectTokens } from './detectors/api-key'
import { maskedPreview, replacementFor } from './replacement'
import type { Candidate, DetectContext, RedactionMatch, RedactionOptions } from './types'
import { defaultRedactionOptions } from './types'
import { assertRange, assertTextLimit, REDACTION_LIMITS, RedactionError, validateOptions } from './validation'

const rank = { manual: 6, token: 5, email: 4, card: 3, phone: 2, ip: 1 }

/** Merge overlapping ranges (not adjacent ranges), taking the most specific type. */
export function resolveConflicts(candidates: readonly Candidate[]): Candidate[] {
  const sorted = [...candidates].sort((a, b) => a.start - b.start || b.end - a.end || rank[b.type] - rank[a.type])
  const result: Candidate[] = []
  for (const candidate of sorted) {
    const previous = result.at(-1)
    if (previous && candidate.start < previous.end) {
      previous.end = Math.max(previous.end, candidate.end)
      if (rank[candidate.type] > rank[previous.type]) { previous.type = candidate.type; previous.confidence = candidate.confidence }
    }
    else result.push({ ...candidate })
  }
  return result
}

export function detectSensitiveData(text: string, options: RedactionOptions, context: DetectContext = {}): RedactionMatch[] {
  assertTextLimit(text)
  validateOptions(options)
  const candidates: Candidate[] = []
  const detectors = { email: detectEmails, phone: detectPhones, ip: detectIPv4, card: detectCards, token: detectTokens }
  for (const type of new Set(options.detectionTypes)) {
    const detected = detectors[type](text)
    if (detected.length > REDACTION_LIMITS.matches) throw new RedactionError('tooManyMatches')
    candidates.push(...detected)
  }
  if (context.sensitiveField && text.trim() && text.trim() !== '[REDACTED]' && options.detectionTypes.includes('token')) candidates.push({ type: 'token', start: 0, end: text.length, confidence: 'high' })
  for (const range of context.manualRanges ?? []) {
    assertRange(text, range.start, range.end)
    candidates.push({ ...range, type: 'manual', confidence: 'high' })
  }
  const merged = resolveConflicts(candidates)
  if (merged.length > REDACTION_LIMITS.matches) throw new RedactionError('tooManyMatches')
  const sourceId = context.sourceId ?? 'text'
  // Paths and sheet names are untrusted display metadata too. Keep structural
  // locations useful without exposing a credential in a JSON key or sheet name.
  let displayLocation = context.location
  if (merged.length && displayLocation && displayLocation.kind !== 'text') {
    displayLocation = { ...displayLocation }
    for (const field of ['path', 'sheet', 'part'] as const) {
      const value = displayLocation[field]
      if (value) {
        const previewOptions = defaultRedactionOptions()
        displayLocation[field] = applyRedactions(value, detectSensitiveData(value, previewOptions), previewOptions)
      }
    }
  }
  let cursor = 0, line = 1, column = 1
  return merged.map(match => {
    if (!context.location || context.location.kind === 'text') {
      while (cursor < match.start) {
        const char = text[cursor]!
        if (char === '\r') { line++; column = 1 }
        else if (char === '\n') { if (text[cursor - 1] !== '\r') line++; column = 1 }
        else column++
        cursor += (text.codePointAt(cursor) ?? 0) > 0xffff ? 2 : 1
      }
    }
    return {
      ...match, id: `${sourceId}:${match.start}:${match.end}:${match.type}`, sourceId,
      maskedPreview: maskedPreview(text.slice(match.start, match.end), match.type), decision: 'redact',
      location: !context.location || context.location.kind === 'text'
        ? { kind: 'text', line, column }
        : displayLocation,
    }
  })
}

/** Decisions refer exclusively to the original text. No offset shifts or $ substitutions. */
export function applyRedactions(text: string, matches: readonly RedactionMatch[], options: RedactionOptions): string {
  assertTextLimit(text)
  validateOptions(options)
  const selected = matches.filter(match => match.decision === 'redact').sort((a, b) => a.start - b.start)
  let end = 0
  for (const match of selected) {
    assertRange(text, match.start, match.end)
    if (match.start < end) throw new RedactionError('invalidRange')
    end = match.end
  }
  const parts: string[] = []
  let cursor = 0
  for (const match of selected) {
    parts.push(text.slice(cursor, match.start), replacementFor(text.slice(match.start, match.end), match.type, options))
    cursor = match.end
  }
  parts.push(text.slice(cursor))
  return parts.join('')
}

/** Verify edited spans by position, so an intentionally kept duplicate is allowed. */
export function validateRedactedText(input: string, output: string, matches: readonly RedactionMatch[], options: RedactionOptions): void {
  if (output !== applyRedactions(input, matches, options)) throw new RedactionError('validationFailed')
  for (const match of matches.filter(match => match.decision === 'redact')) {
    const original = input.slice(match.start, match.end)
    const replacement = replacementFor(original, match.type, options)
    if (replacement === original || (original.length >= 8 && replacement.includes(original)) || detectSensitiveData(replacement, { ...options, style: 'replace' }).length) throw new RedactionError('validationFailed')
  }
  const allowed: Array<{ start: number, end: number }> = []
  let delta = 0
  for (const match of [...matches].sort((a, b) => a.start - b.start)) {
    const length = match.decision === 'redact' ? replacementFor(input.slice(match.start, match.end), match.type, options).length : match.end - match.start
    allowed.push({ start: match.start + delta, end: match.start + delta + length })
    delta += length - (match.end - match.start)
  }
  // Rescan output: only explicit Keep spans or generated replacement labels may match.
  // This also rejects a custom replacement creating a new match across its boundary.
  let index = 0
  for (const remaining of detectSensitiveData(output, { ...options, style: 'replace' })) {
    while (index < allowed.length && allowed[index]!.end <= remaining.start) index++
    const interval = allowed[index]
    if (!interval || remaining.start < interval.start || remaining.end > interval.end) throw new RedactionError('validationFailed')
  }
}
