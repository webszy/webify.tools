import { parseTree, type Node, type ParseError } from 'jsonc-parser'
import { isSensitiveField, REDACTION_LIMITS, RedactionError } from '../validation'
import type { TextSegment } from '../types'
import { decodeText, encodeText } from './encoding'
import type { FileDocument } from './types'

interface JsonScalar { node: Node, segment: TextSegment }
function strings(text: string): JsonScalar[] {
  // Bound nesting before the recursive third-party parser is called.
  let depth = 0, quoted = false, escape = false
  for (const char of text) {
    if (quoted) { if (escape) escape = false; else if (char === '\\') escape = true; else if (char === '"') quoted = false }
    else if (char === '"') quoted = true
    else if (char === '{' || char === '[') { if (++depth > REDACTION_LIMITS.xmlDepth) throw new RedactionError('tooLarge') }
    else if (char === '}' || char === ']') depth--
  }
  const errors: ParseError[] = []
  let root: Node | undefined
  try { root = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false }) }
  catch { throw new RedactionError('invalidJson') }
  if (!root || errors.length) throw new RedactionError('invalidJson')
  const result: JsonScalar[] = [], stack: Array<{ node: Node, path: string, field: string }> = []
  let locationWork = 0
  function enqueue(node: Node, path: string, field: string) {
    if (path.length > REDACTION_LIMITS.locationCharacters || (locationWork += path.length) > REDACTION_LIMITS.metadataCharacters) throw new RedactionError('tooLarge')
    stack.push({ node, path, field })
  }
  enqueue(root, '$', '')
  while (stack.length) {
    const { node, path, field } = stack.pop()!
    if (['string', 'number', 'boolean', 'null'].includes(node.type)) result.push({ node, segment: { id: `json:${result.length}`, text: node.type === 'string' ? String(node.value) : text.slice(node.offset, node.offset + node.length), sensitiveField: isSensitiveField(field), location: { kind: 'json', path } } })
    else if (node.type === 'object') {
      for (const child of [...(node.children ?? [])].reverse()) {
        const key = String(child.children?.[0]?.value ?? '')
        const value = child.children?.[1]
        if (value) enqueue(value, `${path}[${JSON.stringify(key)}]`, isSensitiveField(field) ? field : key)
      }
    }
    else if (node.type === 'array') for (let i = (node.children?.length ?? 0) - 1; i >= 0; i--) enqueue(node.children![i]!, `${path}[${i}]`, field)
    if (result.length + stack.length > REDACTION_LIMITS.segments) throw new RedactionError('tooLarge')
  }
  return result
}

export function parseJson(bytes: Uint8Array): FileDocument {
  const source = decodeText(bytes), original = strings(source.text)
  return {
    format: 'json', outputFormat: 'json', mime: 'application/json', warnings: original.some(item => item.node.type !== 'string') ? ['jsonKeys', 'nonString'] : ['jsonKeys'], confirmation: original.some(item => item.node.type !== 'string') ? 'json' : null,
    segments: original.map(item => item.segment),
    async write(updates) {
      let output = source.text
      for (const item of [...original].sort((a, b) => b.node.offset - a.node.offset)) {
        const updated = updates.get(item.segment.id)!.text
        if (updated !== item.segment.text) output = output.slice(0, item.node.offset) + JSON.stringify(updated) + output.slice(item.node.offset + item.node.length)
      }
      return encodeText(output, source)
    },
    async verify(output, updates) {
      const actual = strings(decodeText(output).text)
      if (actual.length !== original.length || actual.some((item, index) => {
        const previous = original[index]!, expected = updates.get(previous.segment.id)!.text
        const expectedType = expected === previous.segment.text ? previous.node.type : 'string'
        return item.segment.text !== expected || item.segment.location.path !== previous.segment.location.path || item.node.type !== expectedType
      })) throw new RedactionError('validationFailed')
      // Parsing without rewriting keeps duplicate properties and raw numeric precision.
    },
  }
}
