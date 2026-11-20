import { SvgOptimizeError, utf8Bytes } from '../svg/measure'
import { sanitizeSvgDocument, type SvgWindow } from '../svg/optimize'
import {
  fragmentId, presentationProperties, sanitizeInlineStyle, sanitizePresentation,
  sanitizeStylesheet, serializeDeclarations, type StaticDeclaration,
} from './styles'
import { artworkElements, matchingElements, SVG_ANIMATION_MAX_BYTES, SVG_ANIMATION_MAX_ELEMENTS, SVG_NS } from './svgElements'

const XML_NS = 'http://www.w3.org/XML/1998/namespace'
const XLINK_NS = 'http://www.w3.org/1999/xlink'
const MAX_CSS_CHARS = 64 * 1024
const MAX_TEXT_CHARS = 16 * 1024
const MAX_DEPTH = 40
const MAX_EXPANDED_COST = 24_000
const MAX_SELECTORS = 160
const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/gi

const gradients = ['linearGradient', 'radialGradient']
const allowedElements = new Set([
  ...artworkElements, ...gradients, 'defs', 'symbol', 'stop', 'clipPath', 'mask', 'tspan', 'textPath', 'title', 'desc', 'style',
])
const textElements = new Set(['text', 'tspan', 'textPath', 'title', 'desc', 'style'])
const structural = new Set([
  'id', 'class', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'x', 'y', 'dx', 'dy', 'rotate',
  'd', 'points', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2', 'pathLength',
  'fx', 'fy', 'fr', 'offset', 'gradientUnits', 'gradientTransform', 'spreadMethod',
  'clipPathUnits', 'maskUnits', 'maskContentUnits', 'textLength', 'lengthAdjust', 'startOffset', 'method', 'spacing',
  'role', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-hidden',
])
const numericAttributes = new Set([
  'width', 'height', 'viewBox', 'x', 'y', 'dx', 'dy', 'rotate', 'd', 'points', 'cx', 'cy', 'r', 'rx', 'ry',
  'x1', 'y1', 'x2', 'y2', 'pathLength', 'fx', 'fy', 'fr', 'offset', 'gradientTransform', 'textLength', 'startOffset',
])
const attributesWithHref = new Set(['use', ...gradients, 'textPath'])
const safeHrefTargets: Record<string, ReadonlySet<string>> = {
  use: new Set([...artworkElements, 'symbol']),
  linearGradient: new Set(gradients),
  radialGradient: new Set(gradients),
  textPath: new Set(['path']),
  fill: new Set(gradients),
  stroke: new Set(gradients),
  'clip-path': new Set(['clipPath']),
  mask: new Set(['mask']),
}

export type SourceErrorCode = 'tooLarge' | 'invalid' | 'unsupportedXml' | 'complex' | 'empty' | 'unreadable'

export class SvgAnimationSourceError extends Error {
  constructor(readonly code: SourceErrorCode) {
    super(code)
  }
}

export interface SvgAnimationSource {
  root: SVGSVGElement
  scope: string
  cleaned: boolean
  selectors: string[]
  importantDashSelectors: string[]
  width: number
  height: number
  dimensions: string
  viewBox: string
}

function assertComplexity(condition: boolean): asserts condition {
  if (!condition) throw new SvgAnimationSourceError('complex')
}

function finiteGeometry(value: string) {
  for (const match of value.matchAll(NUMBER)) {
    if (!Number.isFinite(Number(match[0])) || Math.abs(Number(match[0])) > 10_000_000) return false
  }
  return true
}

function inertTree(document: Document, removed: () => void) {
  let count = 0
  let textLength = 0
  let cssLength = 0
  const elements: SVGElement[] = []

  function copy(element: Element, depth: number): SVGElement | undefined {
    assertComplexity(++count <= SVG_ANIMATION_MAX_ELEMENTS && depth <= MAX_DEPTH)
    const tag = element.localName
    if (element.namespaceURI !== SVG_NS || !allowedElements.has(tag)) {
      removed()
      return undefined
    }
    const next = document.createElementNS(SVG_NS, tag)
    elements.push(next)
    for (const attribute of element.attributes) {
      const name = attribute.localName
      const value = attribute.value
      if (attribute.namespaceURI === 'http://www.w3.org/2000/xmlns/') continue
      if (attribute.namespaceURI === XML_NS && ['lang', 'space'].includes(name)) {
        next.setAttributeNS(XML_NS, `xml:${name}`, value)
      }
      else if (!attribute.namespaceURI && (structural.has(name) || presentationProperties.has(name) || name === 'style')) {
        assertComplexity(value.length <= MAX_CSS_CHARS && (!numericAttributes.has(name) || finiteGeometry(value)))
        if (name === 'style' || presentationProperties.has(name)) {
          cssLength += value.length
          assertComplexity(cssLength <= MAX_CSS_CHARS)
        }
        next.setAttribute(name, value)
      }
      else if (attributesWithHref.has(tag) && name === 'href' && (!attribute.namespaceURI || attribute.namespaceURI === XLINK_NS)) {
        if (!attribute.namespaceURI || !element.hasAttribute('href')) next.setAttribute('href', value)
      }
      else removed()
    }

    for (const child of element.childNodes) {
      if (child.nodeType === 1 && !['style', 'title', 'desc'].includes(tag)) {
        const retained = copy(child as Element, depth + 1)
        if (retained) next.appendChild(retained)
      }
      else if (child.nodeType === 3 || child.nodeType === 4) {
        const text = child.nodeValue ?? ''
        if (!textElements.has(tag)) continue
        if (tag === 'style') cssLength += text.length
        else textLength += text.length
        assertComplexity(cssLength <= MAX_CSS_CHARS && textLength <= MAX_TEXT_CHARS)
        next.appendChild(document.createTextNode(text))
      }
      else if (child.nodeType !== 8) removed()
    }
    return next
  }

  const root = copy(document.documentElement, 1)! as SVGSVGElement
  for (const node of [...document.childNodes]) {
    if (node.nodeType === 7) {
      document.removeChild(node)
      removed()
    }
  }
  document.replaceChild(root, document.documentElement)
  return { root, elements }
}

function verifyReferenceBudget(root: Element, edges: Map<Element, Set<Element>>) {
  const active = new Set<Element>()
  const cost = new Map<Element, number>()
  function visit(element: Element, depth: number): number {
    assertComplexity(depth <= MAX_DEPTH * 2 && !active.has(element))
    const cached = cost.get(element)
    if (cached !== undefined) return cached
    active.add(element)
    let total = 1 + Math.ceil(((element.getAttribute('d')?.length ?? 0) + (element.getAttribute('points')?.length ?? 0)) / 16)
    for (const child of element.children) total += visit(child, depth + 1)
    for (const target of edges.get(element) ?? []) total += visit(target, depth + 1)
    assertComplexity(total <= MAX_EXPANDED_COST)
    active.delete(element)
    cost.set(element, total)
    return total
  }
  visit(root, 1)
}

function protectStyles(tree: ReturnType<typeof inertTree>, scope: string, removed: () => void) {
  const { root, elements } = tree
  const byId = new Map<string, Element | null>()
  const edges = new Map<Element, Set<Element>>()
  const selectors: string[] = []
  const importantDashSelectors: string[] = []
  const styles = elements.filter(element => element.localName === 'style')
  for (const element of elements) {
    const id = element.getAttribute('id')
    if (id && fragmentId.test(id)) byId.set(id, byId.has(id) ? null : element)
    if (styles.length) element.classList.add(scope)
  }
  if (styles.length) root.classList.add(`${scope}-root`)

  function reference(owners: Iterable<Element>, property: string, id: string) {
    const target = byId.get(id)
    if (!target || !safeHrefTargets[property]?.has(target.localName)) return false
    for (const owner of owners) {
      let targets = edges.get(owner)
      if (!targets) edges.set(owner, targets = new Set())
      targets.add(target)
    }
    return true
  }

  for (const element of elements) {
    const check = (property: string, id: string) => reference([element], property, id)
    for (const attribute of [...element.attributes]) {
      const { name, value } = attribute
      let clean: string | undefined
      if (name === 'href') {
        const href = value.trim()
        if (href.startsWith('#') && fragmentId.test(href.slice(1)) && check(element.localName, href.slice(1))) clean = href
      }
      else if (name === 'style') clean = serializeDeclarations(sanitizeInlineStyle(value, check, removed))
      else if (presentationProperties.has(name)) clean = sanitizePresentation(value, name, check)
      else continue
      if (!clean) {
        element.removeAttribute(name)
        if (value.trim()) removed()
      }
      else element.setAttribute(name, clean)
    }
  }

  let selectorCount = 0
  for (const style of styles) {
    style.textContent = sanitizeStylesheet(style.textContent ?? '', scope, removed, (parts, read) => {
      selectorCount += parts.length
      assertComplexity(selectorCount <= MAX_SELECTORS)
      let matches: Set<Element>
      try {
        matches = new Set(parts.flatMap(selector => matchingElements(root, selector)))
      }
      catch {
        removed()
        return ''
      }
      const declarations = read((property, id) => reference(matches, property, id))
      if (!declarations.length) return ''
      selectors.push(...parts)
      if (declarations.some(hasImportantDash)) importantDashSelectors.push(...parts)
      return `${parts.join(',')}{${serializeDeclarations(declarations)}}`
    })
  }

  for (const element of elements) {
    if (element.localName === 'use' && !element.hasAttribute('href')) {
      element.remove()
      removed()
    }
  }
  verifyReferenceBudget(root, edges)
  return { selectors, importantDashSelectors }
}

function hasImportantDash(declaration: StaticDeclaration) {
  return declaration.important && ['stroke-dasharray', 'stroke-dashoffset'].includes(declaration.property)
}

const absoluteUnits: Record<string, number> = { px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, pt: 4 / 3, pc: 16 }

function absoluteLength(value: string | null) {
  const match = value?.trim().match(/^(\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|in|cm|mm|q|pt|pc)?$/i)
  if (!match) return 0
  return Number(match[1]) * absoluteUnits[match[2]?.toLowerCase() ?? 'px']!
}

function svgDimensions(root: SVGSVGElement) {
  const viewBox = root.getAttribute('viewBox') ?? ''
  const values = viewBox.trim().split(/[\s,]+/).map(Number)
  const ratio = values.length === 4 && values[2]! > 0 && values[3]! > 0 ? values[2]! / values[3]! : 0
  const widthText = root.getAttribute('width')
  const heightText = root.getAttribute('height')
  const width = absoluteLength(widthText)
  const height = absoluteLength(heightText)
  const previewWidth = width || (height && ratio ? height * ratio : 300)
  const previewHeight = height || (ratio ? previewWidth / ratio : 150)
  assertComplexity(previewWidth >= 0.0001 && previewHeight >= 0.0001 && previewWidth <= 8192 && previewHeight <= 8192)
  return {
    width: previewWidth,
    height: previewHeight,
    dimensions: widthText && heightText ? `${widthText} × ${heightText}` : '',
    viewBox,
  }
}

export function prepareSvgAnimationSource(input: string, window: SvgWindow): SvgAnimationSource {
  if (input.length > SVG_ANIMATION_MAX_BYTES || utf8Bytes(input) > SVG_ANIMATION_MAX_BYTES) throw new SvgAnimationSourceError('tooLarge')
  const random = globalThis.crypto.getRandomValues(new Uint32Array(3))
  const scope = `svgmotion-${[...random].map(value => value.toString(16).padStart(8, '0')).join('')}`
  let cleaned = false
  let policies: ReturnType<typeof protectStyles> = { selectors: [], importantDashSelectors: [] }
  try {
    const document = sanitizeSvgDocument(input, window, (parsed) => {
      const removed = () => { cleaned = true }
      policies = protectStyles(inertTree(parsed, removed), scope, removed)
    })
    const root = document.documentElement as unknown as SVGSVGElement
    if (![...root.children].some(element => artworkElements.has(element.localName))) throw new SvgAnimationSourceError('empty')
    return { root, scope, cleaned, ...policies, ...svgDimensions(root) }
  }
  catch (cause) {
    if (cause instanceof SvgOptimizeError) {
      throw new SvgAnimationSourceError(cause.code === 'unsupported-xml' ? 'unsupportedXml' : 'invalid')
    }
    throw cause
  }
}
