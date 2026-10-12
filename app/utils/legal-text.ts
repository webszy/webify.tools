export type LegalSegment =
  | { type: 'text', text: string }
  | { type: 'internal', text: string, href: '/privacy' | '/terms' }
  | { type: 'external', text: string, href: string }

export type LegalBlock =
  | { type: 'p', text: string }
  | { type: 'list', items: string[] }

const internalHrefs = {
  privacy: '/privacy',
  terms: '/terms',
} as const

/** Turn blank-line paragraphs and "- " lines into blocks. Single newlines inside a paragraph become spaces. */
export function legalBlocks(body: string): LegalBlock[] {
  return body.split(/\n\n+/).map(part => part.trim()).filter(Boolean).map((block) => {
    const lines = block.split('\n').map(line => line.trim()).filter(Boolean)
    if (lines.length > 0 && lines.every(line => line.startsWith('- '))) {
      return { type: 'list', items: lines.map(line => line.slice(2).trim()) }
    }
    return { type: 'p', text: lines.join(' ') }
  })
}

function httpsUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return url.href
  }
  catch {
    return null
  }
}

/** Inline links are [label](privacy), [label](terms), or [label](https://...). Anything else stays text. */
export function parseLegalText(source: string): LegalSegment[] {
  const segments: LegalSegment[] = []
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  for (const match of source.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > last) segments.push({ type: 'text', text: source.slice(last, index) })
    const label = match[1] ?? ''
    const target = match[2] ?? ''
    if (target === 'privacy' || target === 'terms') {
      segments.push({ type: 'internal', text: label, href: internalHrefs[target] })
    }
    else {
      const href = httpsUrl(target)
      if (href) segments.push({ type: 'external', text: label, href })
      else segments.push({ type: 'text', text: match[0] ?? '' })
    }
    last = index + match[0].length
  }
  if (last < source.length) segments.push({ type: 'text', text: source.slice(last) })
  return segments.length > 0 ? segments : [{ type: 'text', text: source }]
}
