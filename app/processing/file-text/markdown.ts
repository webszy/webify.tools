/**
 * Markdown → plain text for word counting.
 *
 * This is deliberately *not* a Markdown renderer. It strips the syntax that
 * should not be counted as prose (heading marks, list bullets, emphasis,
 * link targets, fences, table pipes, HTML) and keeps the readable text, so
 * `analyzeText()` sees roughly what a reader would read.
 *
 * Statistics are never computed here: the caller passes the result straight to
 * the shared `analyzeText()` engine.
 */

/** Code spans are parked here so emphasis rules cannot rewrite their contents. */
const CODE_PLACEHOLDER = '\u0001\u0001'
/** Backslash escapes are parked here for the same reason. */
const ESCAPE_PLACEHOLDER = '\u0002\u0002'
/** Fenced code lines are parked here so no inline rule touches them. */
const FENCE_PLACEHOLDER = '\u0003\u0003'

/** Any ASCII punctuation may be backslash-escaped, per CommonMark. */
const BACKSLASH_ESCAPE = /\\([!-/:-@[-`{-~])/g

const FENCE = /^ {0,3}(`{3,}|~{3,})/
const ATX_HEADING = /^ {0,3}#{1,6}(?:\s+(.*?))?\s*#*\s*$/
const SETEXT_UNDERLINE = /^ {0,3}(?:=+|-+)\s*$/
const THEMATIC_BREAK = /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:\s*\S/
const BLOCKQUOTE = /^ {0,3}> ?/
const LIST_MARKER = /^(\s*)(?:[-*+]|\d{1,9}[.)])(\s+)/
const TASK_MARKER = /^\[[ xX]\]\s+/
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/
const INDENTED_CODE = /^(?: {4}|\t)/

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', hellip: '…',
  mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
}

/**
 * Only a row that starts or ends with an unescaped pipe is table syntax.
 * Without this, `a \| b` would lose its escaped pipe to the cell splitter.
 */
function isTableRow(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|') || trimmed.startsWith('\\|')) return false
  return trimmed.startsWith('|') || /(^|[^\\])\|\s*$/.test(trimmed)
}

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (match, decimal: string, hex: string, named: string) => {
    if (decimal || hex) {
      const point = decimal ? Number(decimal) : Number.parseInt(hex, 16)
      return Number.isInteger(point) && point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : '\uFFFD'
    }
    return ENTITIES[named.toLowerCase()] ?? match
  })
}

/** Emphasis markers only bind at word boundaries, so `snake_case` survives. */
function stripInline(text: string): string {
  const codeSpans: string[] = []
  const escaped: string[] = []
  let working = text.replace(/(`+)([\s\S]*?)\1/g, (_match, _ticks: string, code: string) => {
    codeSpans.push(code.trim())
    return `${CODE_PLACEHOLDER}${codeSpans.length - 1}${CODE_PLACEHOLDER}`
  })

  // Backslash escapes win over emphasis, so `\*literal\*` must not become bold.
  // The escaped character is parked until every emphasis rule has run.
  working = working.replace(BACKSLASH_ESCAPE, (_match, character: string) => {
    escaped.push(character)
    return `${ESCAPE_PLACEHOLDER}${escaped.length - 1}${ESCAPE_PLACEHOLDER}`
  })

  working = working
    // Images and links keep their label, not their target.
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    // Autolinks and raw e-mail links.
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, '$1')
    .replace(/<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>/g, '$1')
    // Real HTML tags only, so `a < b` is left alone.
    .replace(/<\/?[a-z][^>]*>/gi, '')
    // Strong, then emphasis, then strikethrough.
    .replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
    .replace(/\*(?=\S)([^*]*?\S)\*/g, '$1')
    .replace(/(^|[\s([{«"'“])_(?=\S)([\s\S]*?\S)_(?=[\s)\]}>»"'”.,!?;:]|$)/g, '$1$2')

  return decodeEntities(working)
    .replace(
      new RegExp(`${CODE_PLACEHOLDER}(\\d+)${CODE_PLACEHOLDER}`, 'g'),
      (_match, index: string) => codeSpans[Number(index)] ?? '',
    )
    .replace(
      new RegExp(`${ESCAPE_PLACEHOLDER}(\\d+)${ESCAPE_PLACEHOLDER}`, 'g'),
      (_match, index: string) => escaped[Number(index)] ?? '',
    )
}

function collectLines(markdown: string, preserve: boolean) {
  const source = markdown.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, comment => preserve ? comment.replace(/[^\n]/g, '') : '')
  const lines = source.split('\n')
  const output: string[] = []
  const fenced: string[] = []
  let fence: string | null = null

  for (const line of lines) {
    const fenceMatch = FENCE.exec(line)
    if (fence) {
      // Inside a fence the content is literal text: only the closing marker is
      // dropped. It is parked so no inline rule rewrites it.
      if (fenceMatch && fenceMatch[1]![0] === fence[0] && fenceMatch[1]!.length >= fence.length) {
        fence = null
        if (preserve) output.push('')
        continue
      }
      fenced.push(line.replace(/[ \t]+$/, ''))
      output.push(`${FENCE_PLACEHOLDER}${fenced.length - 1}${FENCE_PLACEHOLDER}`)
      continue
    }
    if (fenceMatch) {
      fence = fenceMatch[1]!
      if (preserve) output.push('')
      continue
    }

    const previous = output.length ? output[output.length - 1]! : ''
    if (REFERENCE_DEFINITION.test(line) || (SETEXT_UNDERLINE.test(line) && previous.trim()) || THEMATIC_BREAK.test(line)) {
      if (preserve) output.push('')
      continue
    }

    let text = line
    while (BLOCKQUOTE.test(text)) text = text.replace(BLOCKQUOTE, '')
    text = text.replace(LIST_MARKER, '$1').replace(TASK_MARKER, '')
    // The heading marks themselves are syntax, not prose: `# Title` → `Title`.
    text = text.replace(ATX_HEADING, '$1')
    if (INDENTED_CODE.test(text)) text = text.replace(INDENTED_CODE, '')
    if (TABLE_DELIMITER.test(text)) {
      if (preserve) output.push('')
      continue
    }
    if (isTableRow(text)) text = text.replace(/^\s*\|/, '').replace(/\|\s*$/, '').replace(/\s*\|\s*/g, ' ').trim()

    output.push(text)
  }

  return { output: output.map(line => line.replace(/[ \t]+$/, '')), fenced }
}

function unparkFences(text: string, fenced: string[]): string {
  return text.replace(new RegExp(`${FENCE_PLACEHOLDER}(\\d+)${FENCE_PLACEHOLDER}`, 'g'), (_match, index: string) => fenced[Number(index)] ?? '')
}

export function markdownToSourceLines(markdown: string): string[] {
  const { output, fenced } = collectLines(markdown, true)
  return output.map(line => unparkFences(stripInline(line), fenced))
}

/** Convert Markdown source into the plain text a reader would see. */
export function markdownToPlainText(markdown: string): string {
  const { output, fenced } = collectLines(markdown, false)
  return unparkFences(stripInline(output.join('\n')), fenced)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
