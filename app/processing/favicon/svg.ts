import { generate, parse, walk, type CssNode } from 'css-tree'
import { hasPotentialCssReference } from '../svg/css'
import { assertSupportedXml } from '../svg/measure'
import { sanitizeSvg } from '../svg/optimize'
import { assertFaviconDimensions, FAVICON_SVG_LIMITS, FaviconError, iconBackground, iconPlacement, type IconSettings } from './model'

const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'
const FRAGMENT = /^#[a-z0-9_.-]{1,128}$/i
const SHAPES = 'path rect circle ellipse line polyline polygon text tspan'.split(' ')
const ELEMENTS = new Set([
  ...SHAPES, 'svg', 'g', 'defs', 'linearGradient', 'radialGradient', 'stop',
  'clipPath', 'title', 'desc', 'style', 'symbol', 'use',
])
const GEOMETRY = new Set('id class d points x y x1 y1 x2 y2 width height cx cy r rx ry fx fy fr dx dy rotate viewBox preserveAspectRatio transform gradientUnits gradientTransform spreadMethod offset clipPathUnits pathLength textLength lengthAdjust'.split(' '))
const PAINT = new Set('fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit opacity clip-path clip-rule stop-color stop-opacity color display visibility vector-effect shape-rendering font-family font-weight font-style font-size text-anchor dominant-baseline letter-spacing'.split(' '))
const LOCAL_URLS = new Set(['fill', 'stroke', 'clip-path'])
const COLOR_FUNCTIONS = new Set('rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix'.split(' '))
const SELECTOR_PARTS = new Set(['Selector', 'TypeSelector', 'ClassSelector', 'IdSelector', 'Combinator'])
const LOCAL_HREF_TAGS = new Set(['use', 'linearGradient', 'radialGradient'])
const USE_TARGETS = new Set([...SHAPES, 'g', 'symbol', 'use'])

function staticValue(node: CssNode, property: string) {
  let safe = true
  walk(node, (part) => {
    if ((part.type === 'Url' && (!LOCAL_URLS.has(property) || !FRAGMENT.test(part.value)))
      || (part.type === 'Function' && !COLOR_FUNCTIONS.has(part.name.toLowerCase()))
      || part.type === 'Raw') safe = false
  })
  return safe
}

function staticCss(source: string, sheet: boolean, scope = ''): string {
  try {
    const ast = parse(source, { context: sheet ? 'stylesheet' : 'declarationList' })
    const declarations = (nodes: Iterable<CssNode>) => Array.from(nodes).flatMap(node =>
      node.type === 'Declaration' && PAINT.has(node.property.toLowerCase()) && staticValue(node.value, node.property.toLowerCase())
        ? [generate(node)]
        : [],
    ).join(';')
    if (ast.type === 'DeclarationList') return declarations(ast.children)
    if (ast.type !== 'StyleSheet') return ''
    return ast.children.toArray().flatMap((node) => {
      if (node.type !== 'Rule' || node.prelude.type !== 'SelectorList') return []
      const selectors = node.prelude.children.toArray().filter((selector) => {
        let supported = true
        walk(selector, part => { if (!SELECTOR_PARTS.has(part.type)) supported = false })
        return supported
      })
      const style = declarations(node.block.children)
      if (!selectors.length || !style) return []
      return [`${selectors.map(selector => scope + generate(selector)).join(',')}{${style}}`]
    }).join('')
  }
  catch { return '' }
}

function assertTreeBudget(svg: Document) {
  const elements = svg.getElementsByTagName('*')
  if (elements.length > FAVICON_SVG_LIMITS.maxElements) throw new FaviconError('complexSvg')
  let styleLength = 0
  for (const element of elements) {
    styleLength += element.getAttribute('style')?.length ?? 0
    if (element.localName === 'style') styleLength += element.textContent?.length ?? 0
    if (styleLength > FAVICON_SVG_LIMITS.maxStyleLength) throw new FaviconError('complexSvg')
    let depth = 0
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (++depth > FAVICON_SVG_LIMITS.maxDepth) throw new FaviconError('complexSvg')
    }
  }
}

function filterElements(root: Element) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_PROCESSING_INSTRUCTION | NodeFilter.SHOW_COMMENT)
  const metadata: Node[] = []
  while (walker.nextNode()) metadata.push(walker.currentNode)
  for (const node of metadata) node.parentNode?.removeChild(node)
  for (const node of [root, ...root.querySelectorAll('*')]) {
    if (!root.contains(node)) continue
    if (node.namespaceURI !== SVG_NS || !ELEMENTS.has(node.localName)) {
      node.remove()
      continue
    }
    const href = node.getAttribute('href') ?? node.getAttributeNS(XLINK_NS, 'href')
    for (const attribute of [...node.attributes]) {
      const { name, value, namespaceURI } = attribute
      if (!namespaceURI && GEOMETRY.has(name)) continue
      if (!namespaceURI && PAINT.has(name)) {
        if (!hasPotentialCssReference(value)) continue
        try { if (staticValue(parse(value, { context: 'value' }), name)) continue }
        catch {
          node.removeAttributeNode(attribute)
          continue
        }
      }
      if (!namespaceURI && name === 'style') {
        const style = staticCss(value, false)
        if (style) {
          node.setAttribute('style', style)
          continue
        }
      }
      node.removeAttributeNode(attribute)
    }
    if (href && FRAGMENT.test(href) && LOCAL_HREF_TAGS.has(node.localName)) node.setAttribute('href', href)
    if (node.localName === 'style') node.textContent = staticCss(node.textContent ?? '', true)
  }
}

function assertReferenceBudget(root: Element) {
  const ids = new Map<string, Element>()
  for (const element of [root, ...root.querySelectorAll('[id]')]) {
    if (!element.id) continue
    if (ids.has(element.id)) throw new FaviconError('svg')
    ids.set(element.id, element)
  }
  let remaining = 10_000
  function visit(element: Element, depth: number) {
    remaining -= 1 + Math.ceil((element.getAttribute('d')?.length ?? element.getAttribute('points')?.length ?? 0) / 256)
    if (remaining < 0 || depth > 48) throw new FaviconError('complexSvg')
    const href = element.getAttribute('href')
    const target = href && ids.get(href.slice(1))
    if (target && (element.localName === 'use' ? USE_TARGETS.has(target.localName) : /^(linear|radial)Gradient$/.test(target.localName))) {
      visit(target, depth + 1)
    }
    else if (href) element.removeAttribute('href')
    for (const child of element.children) visit(child, depth + 1)
  }
  visit(root, 0)
}

function dimensions(root: Element) {
  const raw = root.getAttribute('viewBox')
  const box = raw?.trim().split(/[\s,]+/).map(Number)
  if (box && (box.length !== 4 || box.some(value => !Number.isFinite(value) || Math.abs(value) > 10_000_000) || box[2]! <= 0 || box[3]! <= 0)) {
    throw new FaviconError('svg')
  }
  function pixels(name: string) {
    const match = /^(\d+(?:\.\d+)?|\.\d+)(px|in|cm|mm|pt|pc)?$/i.exec(root.getAttribute(name)?.trim() ?? '')
    if (!match) return undefined
    const units: Record<string, number> = { px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16 }
    return Number(match[1]) * units[match[2]?.toLowerCase() || 'px']!
  }
  const explicitWidth = pixels('width')
  const explicitHeight = pixels('height')
  const width = explicitWidth ?? (box && explicitHeight ? explicitHeight * box[2]! / box[3]! : box?.[2] ?? 300)
  const height = explicitHeight ?? (box && explicitWidth ? explicitWidth * box[3]! / box[2]! : box?.[3] ?? 150)
  const roundedWidth = Math.ceil(width)
  const roundedHeight = Math.ceil(height)
  assertFaviconDimensions(roundedWidth, roundedHeight)
  root.setAttribute('width', String(roundedWidth))
  root.setAttribute('height', String(roundedHeight))
  if (!box) root.setAttribute('viewBox', `0 0 ${width} ${height}`)
}

export function cleanFaviconSvg(text: string): Element {
  try {
    assertSupportedXml(text)
    const parser = new DOMParser()
    assertTreeBudget(parser.parseFromString(text, 'image/svg+xml'))
    const { documentElement } = parser.parseFromString(sanitizeSvg(text, window), 'image/svg+xml')
    filterElements(documentElement)
    assertReferenceBudget(documentElement)
    if (!documentElement.querySelector([...SHAPES, 'use[href]'].join(','))) throw new FaviconError('svg')
    dimensions(documentElement)
    return documentElement
  }
  catch (cause) {
    if (cause instanceof FaviconError) throw cause
    throw new FaviconError('svg')
  }
}

export function makeSvgFavicon(source: Element, width: number, height: number, settings: IconSettings): Blob {
  const size = 512
  const layout = iconPlacement(width, height, size, settings, 'regular')
  const root = source.cloneNode(true) as Element
  const svgDocument = root.ownerDocument
  const outer = svgDocument.createElementNS(SVG_NS, 'svg')
  outer.setAttribute('viewBox', `0 0 ${size} ${size}`)
  const background = iconBackground(settings, 'regular')
  if (background) {
    const rect = svgDocument.createElementNS(SVG_NS, 'rect')
    rect.setAttribute('width', String(size))
    rect.setAttribute('height', String(size))
    rect.setAttribute('fill', background)
    outer.append(rect)
  }
  const viewport = svgDocument.createElementNS(SVG_NS, 'svg')
  viewport.setAttribute('x', String(layout.inset))
  viewport.setAttribute('y', String(layout.inset))
  viewport.setAttribute('width', String(layout.side))
  viewport.setAttribute('height', String(layout.side))
  viewport.setAttribute('overflow', 'hidden')

  const scope = svgDocument.createElementNS(SVG_NS, 'g')
  const ids = new Set([root.id, ...[...root.querySelectorAll('[id]')].map(node => node.id)])
  let scopeId = 'webify-favicon-source'
  while (ids.has(scopeId)) scopeId += '-'
  scope.id = scopeId
  for (const style of root.querySelectorAll('style')) style.textContent = staticCss(style.textContent ?? '', true, `:where(#${scopeId}) `)
  root.setAttribute('x', String(layout.x - layout.inset))
  root.setAttribute('y', String(layout.y - layout.inset))
  root.setAttribute('width', String(layout.width))
  root.setAttribute('height', String(layout.height))
  root.setAttribute('overflow', 'hidden')

  scope.append(root)
  viewport.append(scope)
  outer.append(viewport)
  return new Blob([new XMLSerializer().serializeToString(outer)], { type: 'image/svg+xml' })
}
