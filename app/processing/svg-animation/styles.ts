import { generate, ident, parse, walk, type CssNode, type Declaration, type Selector } from 'css-tree'

export const presentationProperties = new Set([
  'alignment-baseline', 'baseline-shift', 'clip-path', 'clip-rule', 'color', 'color-interpolation',
  'direction', 'display', 'dominant-baseline', 'fill', 'fill-opacity', 'fill-rule', 'font-family',
  'font-size', 'font-stretch', 'font-style', 'font-variant', 'font-weight', 'letter-spacing',
  'mask', 'mask-type', 'opacity', 'overflow', 'paint-order', 'shape-rendering', 'stop-color',
  'stop-opacity', 'stroke', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-opacity', 'stroke-width', 'text-anchor', 'text-decoration', 'text-rendering',
  'transform', 'transform-box', 'transform-origin', 'unicode-bidi', 'vector-effect', 'visibility',
  'white-space', 'word-spacing', 'writing-mode',
])

export const fragmentId = /^[A-Za-z0-9_.-]+$/
const referenceProperties = new Set(['fill', 'stroke', 'clip-path', 'mask'])
const functions = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix',
  'matrix', 'translate', 'translatex', 'translatey', 'scale', 'scalex', 'scaley', 'rotate',
  'skew', 'skewx', 'skewy', 'calc', 'min', 'max', 'clamp',
])

type ReferenceCheck = (property: string, id: string) => boolean

function parseStatic(input: string, context: 'stylesheet' | 'declarationList' | 'value') {
  try {
    return parse(input, {
      context,
      onParseError(error) { throw error },
    })
  }
  catch {
    return undefined
  }
}

function safeValue(node: CssNode, property: string, checkReference: ReferenceCheck) {
  if (node.type !== 'Value') return undefined
  const refs: string[] = []
  let safe = true
  walk(node, (token) => {
    if (token.type === 'Url') {
      const id = token.value.slice(1)
      if (!referenceProperties.has(property) || !token.value.startsWith('#') || !fragmentId.test(id)) safe = false
      else refs.push(id)
    }
    if (token.type === 'Raw' || (token.type === 'Function' && !functions.has(ident.decode(token.name).toLowerCase()))) safe = false
    if (token.type === 'Number' || token.type === 'Dimension' || token.type === 'Percentage') {
      if (!Number.isFinite(Number(token.value)) || Math.abs(Number(token.value)) > 10_000_000) safe = false
    }
  })
  const value = generate(node)
  if (!safe || /[<>]/.test(value) || refs.length > 1 || refs.some(id => !checkReference(property, id))) return undefined
  return value
}

export function sanitizePresentation(value: string, property: string, checkReference: ReferenceCheck) {
  const node = parseStatic(value, 'value')
  return node && safeValue(node, property, checkReference)
}

export interface StaticDeclaration {
  property: string
  value: string
  important: boolean
}

function declaration(node: Declaration, checkReference: ReferenceCheck): StaticDeclaration | undefined {
  const property = ident.decode(node.property).toLowerCase()
  if (!presentationProperties.has(property)) return undefined
  const value = safeValue(node.value, property, checkReference)
  if (value) return { property, value, important: Boolean(node.important) }
}

function declarations(nodes: Iterable<CssNode>, checkReference: ReferenceCheck, removed: () => void) {
  const result: StaticDeclaration[] = []
  for (const node of nodes) {
    const clean = node.type === 'Declaration' && declaration(node, checkReference)
    if (clean) result.push(clean)
    else removed()
  }
  return result
}

export function serializeDeclarations(items: StaticDeclaration[]) {
  return items.map(({ property, value, important }) => `${property}:${value}${important ? '!important' : ''}`).join(';')
}

export function sanitizeInlineStyle(input: string, checkReference: ReferenceCheck, removed: () => void) {
  const parsed = parseStatic(input, 'declarationList')
  if (parsed?.type === 'DeclarationList') return declarations(parsed.children, checkReference, removed)
  removed()
  return []
}

function scopedSelector(selector: Selector, scope: string) {
  const parts = selector.children.toArray()
  if (!parts.length || parts.length > 18) return undefined
  const rendered = []
  let firstCombinator = -1
  for (const part of parts) {
    if (part.type === 'Combinator' && [' ', '>'].includes(part.name)) {
      if (firstCombinator === -1) firstCombinator = rendered.length
      rendered.push(part.name)
    }
    else if (part.type === 'PseudoClassSelector' && part.name === 'root' && part.children === null) {
      rendered.push(`.${scope}-root`)
    }
    else if (['ClassSelector', 'IdSelector', 'TypeSelector'].includes(part.type)) {
      const value = generate(part)
      if (/[<>|]/.test(value)) return undefined
      rendered.push(value)
    }
    else return undefined
  }
  const bound = `:where(.${scope})`
  if (firstCombinator >= 0) rendered.splice(firstCombinator, 0, bound)
  return rendered.join('') + bound
}

export function sanitizeStylesheet(
  input: string,
  scope: string,
  removed: () => void,
  rule: (selectors: string[], read: (checkReference: ReferenceCheck) => StaticDeclaration[]) => string,
) {
  const parsed = parseStatic(input, 'stylesheet')
  if (parsed?.type !== 'StyleSheet') {
    removed()
    return ''
  }
  const rules: string[] = []
  for (const node of parsed.children) {
    if (node.type !== 'Rule' || node.prelude.type !== 'SelectorList') {
      removed()
      continue
    }
    const selectors = node.prelude.children.toArray().map(selector => selector.type === 'Selector' ? scopedSelector(selector, scope) : undefined)
    if (selectors.some(selector => !selector)) {
      removed()
      continue
    }
    rules.push(rule(selectors as string[], checkReference => declarations(node.block.children, checkReference, removed)))
  }
  return rules.join('\n')
}
