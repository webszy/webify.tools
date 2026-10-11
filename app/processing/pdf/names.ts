/** Leaf name safe for a downloaded PDF, without the .pdf extension. */
export function pdfBaseName(filename: string): string {
  const leaf = filename.split(/[/\\]/).pop() ?? ''
  const safe = [...leaf].map((character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 ? '_' : character
  }).join('')
  const base = safe.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '')
  return base || 'document'
}

export function splitPdfFilename(filename: string, pages: readonly number[]): string {
  const base = pdfBaseName(filename)
  const first = pages[0]
  const last = pages[pages.length - 1]
  if (pages.length <= 1) return `${base}-page-${first}.pdf`
  return `${base}-pages-${first}-${last}.pdf`
}

export function splitPageLabel(pages: readonly number[]): string {
  if (pages.length <= 1) return `Page ${pages[0]}`
  return `Pages ${pages[0]}–${pages[pages.length - 1]}`
}
