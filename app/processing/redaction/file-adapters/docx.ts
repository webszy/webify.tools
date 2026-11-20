import type { Element } from '@xmldom/xmldom'
import type { TextSegment } from '../types'
import { replacementFor } from '../replacement'
import { REDACTION_LIMITS, RedactionError } from '../validation'
import { readOfficeZip, writeOfficeZip } from './archive'
import { children, parseXml, W, xmlEscape } from './xml'
import type { FileDocument, SegmentUpdate } from './types'

interface Run { start: number, end: number, text: string, bold: boolean, italic: boolean, underline: boolean }
interface Paragraph { kind: 'paragraph', id: string, text: string, runs: Run[] }
interface Table { kind: 'table', rows: Array<Array<{ column: number, span: number, blocks: Block[] }>> }
type Block = Paragraph | Table
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function paragraph(element: Element, id: string): Paragraph {
  const runs: Run[] = []
  let text = ''
  function visit(node: Element, style = { bold: false, italic: false, underline: false }) {
    if (node.namespaceURI !== W || ['drawing', 'pict', 'object', 'del', 'moveFrom', 'instrText', 'txbxContent', 'altChunk'].includes(node.localName ?? '')) return
    if (node.localName === 'r') {
      const properties = children(node).find(child => child.localName === 'rPr')
      const enabled = (name: string) => properties && children(properties).some(child => child.localName === name && !['0', 'false', 'off', 'none'].includes(child.getAttributeNS(W, 'val') ?? ''))
      style = { bold: !!enabled('b'), italic: !!enabled('i'), underline: !!enabled('u') }
    }
    const value = node.localName === 't' ? node.textContent ?? '' : node.localName === 'tab' ? '\t' : ['br', 'cr'].includes(node.localName ?? '') ? '\n' : null
    if (value !== null) { runs.push({ ...style, text: value, start: text.length, end: text.length + value.length }); text += value }
    else for (const child of children(node)) visit(child, style)
  }
  visit(element)
  return { kind: 'paragraph', id, text, runs }
}

function extract(parts: Map<string, Uint8Array>, bodyOnly = false): { blocks: Block[], segments: TextSegment[] } {
  if (!parts.has('[Content_Types].xml') || !parts.has('word/document.xml')) throw new RedactionError('invalidFile')
  const contentTypes = parseXml(parts.get('[Content_Types].xml')!)
  if (!Array.from(contentTypes.getElementsByTagName('Override')).some(element => element.getAttribute('ContentType') === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml')) throw new RedactionError('invalidFile')
  const blocks: Block[] = [], segments: TextSegment[] = []
  const storyNames = bodyOnly ? ['word/document.xml'] : ['word/document.xml', ...[...parts.keys()].filter(name => /^word\/(?:header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(name)).sort()]
  function gridValue(parent: Element | undefined, name: string, fallback: number) {
    const value = parent && children(parent).find(child => child.namespaceURI === W && child.localName === name)?.getAttributeNS(W, 'val')
    return value && /^\d{1,4}$/.test(value) ? Number(value) : fallback
  }
  function tableChildren(parent: Element, name: string, depth: number): Element[] {
    if (depth > REDACTION_LIMITS.wordDepth) throw new RedactionError('tooLarge')
    return children(parent).flatMap((child) => {
      if (child.namespaceURI !== W) return []
      if (child.localName === name) return [child]
      return ['sdt', 'sdtContent', 'ins', 'moveTo', 'customXml'].includes(child.localName ?? '') ? tableChildren(child, name, depth + 1) : []
    })
  }
  for (const name of storyNames) {
    const doc = parseXml(parts.get(name)!)
    const root = doc.documentElement
    if (!root || root.namespaceURI !== W) throw new RedactionError('invalidFile')
    let count = 0
    function collect(parent: Element, depth = 0): Block[] {
      if (depth > REDACTION_LIMITS.wordDepth) throw new RedactionError('tooLarge')
      const result: Block[] = []
      for (const node of children(parent)) {
        if (node.namespaceURI !== W) continue
        if (node.localName === 'p') {
          const p = paragraph(node, `word:${name}:${++count}`)
          segments.push({ id: p.id, text: p.text, location: { kind: 'word', part: name, paragraph: count } })
          result.push(p)
        }
        else if (node.localName === 'tbl') {
          const rows = tableChildren(node, 'tr', depth).map((row) => {
            let column = 1 + gridValue(children(row).find(child => child.localName === 'trPr'), 'gridBefore', 0)
            return tableChildren(row, 'tc', depth).map((cell) => {
              const span = Math.max(1, gridValue(children(cell).find(child => child.localName === 'tcPr'), 'gridSpan', 1))
              const result = { column, span, blocks: collect(cell, depth + 1) }
              column += span
              return result
            })
          })
          result.push({ kind: 'table', rows })
        }
        else if (['body', 'sdt', 'sdtContent', 'ins', 'moveTo', 'customXml', 'footnote', 'endnote'].includes(node.localName ?? '')) {
          if (['footnote', 'endnote'].includes(node.localName ?? '') && Number(node.getAttributeNS(W, 'id')) <= 0) continue
          result.push(...collect(node, depth + 1))
        }
        if (segments.length > REDACTION_LIMITS.segments) throw new RedactionError('tooLarge')
      }
      return result
    }
    blocks.push(...collect(root))
  }
  if (!bodyOnly && !segments.some(segment => segment.text.trim())) throw new RedactionError('unsupportedOffice')
  return { blocks, segments }
}

function runXml(text: string, style: Pick<Run, 'bold' | 'italic' | 'underline'>): string {
  if (!text) return ''
  const properties = `${style.bold ? '<w:b/>' : ''}${style.italic ? '<w:i/>' : ''}${style.underline ? '<w:u w:val="single"/>' : ''}`
  const value = text.split(/(\t|\r\n|\r|\n)/).map(piece => piece === '\t' ? '<w:tab/>' : /^(?:\r\n|\r|\n)$/.test(piece) ? '<w:br/>' : piece ? `<w:t xml:space="preserve">${xmlEscape(piece)}</w:t>` : '').join('')
  return `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ''}${value}</w:r>`
}

function writeParagraph(p: Paragraph, update: SegmentUpdate): string {
  const selected = update.matches.filter(match => match.decision === 'redact').sort((a, b) => a.start - b.start)
  const pieces: string[] = []
  function original(start: number, end: number) {
    for (const run of p.runs) if (run.end > start && run.start < end) pieces.push(runXml(p.text.slice(Math.max(start, run.start), Math.min(end, run.end)), run))
  }
  let cursor = 0
  for (const match of selected) {
    original(cursor, match.start)
    const style = p.runs.find(run => run.end > match.start) ?? { bold: false, italic: false, underline: false }
    pieces.push(runXml(replacementFor(p.text.slice(match.start, match.end), match.type, update.options), style))
    cursor = match.end
  }
  original(cursor, p.text.length)
  return `<w:p>${pieces.join('')}</w:p>`
}

export function buildTextDocx(paragraphs: string[]): Uint8Array {
  const blocks = paragraphs.map(text => `<w:p>${runXml(text, { bold: false, italic: false, underline: false })}</w:p>`).join('')
  return packageDocx(blocks)
}

function packageDocx(body: string): Uint8Array {
  return writeOfficeZip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}"><w:body>${body}<w:sectPr/></w:body></w:document>`,
  })
}

export function parseDocx(bytes: Uint8Array): FileDocument {
  const parts = readOfficeZip(bytes), parsed = extract(parts)
  function blocksXml(blocks: Block[], updates: ReadonlyMap<string, SegmentUpdate>): string {
    return blocks.map(block => block.kind === 'paragraph' ? writeParagraph(block, updates.get(block.id)!)
      : `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>${block.rows.map(row => `<w:tr>${row.map(cell => `<w:tc>${blocksXml(cell.blocks, updates) || '<w:p/>'}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`).join('')
  }
  return {
    format: 'docx', outputFormat: 'docx', mime, segments: parsed.segments,
    warnings: ['officeRebuild', 'officeStories', 'metadataRemoved'], confirmation: 'rebuild',
    async write(updates) { return packageDocx(blocksXml(parsed.blocks, updates)) },
    async verify(output, updates) {
      const freshParts = readOfficeZip(output)
      if (freshParts.size !== 3 || [...freshParts.keys()].some(name => !['[Content_Types].xml', '_rels/.rels', 'word/document.xml'].includes(name))) throw new RedactionError('validationFailed')
      const actual = extract(freshParts).segments.map(segment => segment.text).filter(Boolean)
      const expected = parsed.segments.map(segment => updates.get(segment.id)!.text).filter(Boolean)
      if (actual.length !== expected.length || actual.some((text, index) => text !== expected[index])) throw new RedactionError('validationFailed')
    },
  }
}

export function docxTextSegments(bytes: Uint8Array): string[] { return extract(readOfficeZip(bytes)).segments.map(segment => segment.text) }

export function readDocxBody(bytes: Uint8Array): Block[] { return extract(readOfficeZip(bytes), true).blocks }
