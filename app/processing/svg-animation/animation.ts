import { presetCss, type AnimationSettings, type PresetId } from './animationPresets'
import type { SvgAnimationSource } from './source'
import { artworkElements, geometryElements, matchingElements, SVG_NS } from './svgElements'

const GEOMETRY = geometryElements.join(',')
const NON_RENDERING = 'defs,symbol,clipPath,mask,linearGradient,radialGradient'
const TRANSPARENT_STROKE = /^(?:rgba|hsla)\([^)]*,\s*0(?:\.0+)?\s*\)$|\/\s*0(?:\.0+)?%?\s*\)$/i
export const SVG_DOCUMENT_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"

export interface AnimationArtwork {
  root: SVGSVGElement
  target: string
  lengths: number[]
}

export interface AnimationScene {
  motion: AnimationArtwork | null
  draw: AnimationArtwork | null
}

function groupedArtwork(source: SvgAnimationSource): AnimationArtwork | null {
  const root = source.root.cloneNode(true) as SVGSVGElement
  const matches = source.selectors.map(selector => new Set(matchingElements(root, selector)))
  const children = [...root.children].filter(element => artworkElements.has(element.localName))
  const group = root.ownerDocument.createElementNS(SVG_NS, 'g')
  const target = `${source.scope}-group`
  group.setAttribute('class', target)
  root.insertBefore(group, children[0]!)
  group.append(...children)
  const compatible = source.selectors.every((selector, index) => {
    const before = matches[index]!
    const after = matchingElements(root, selector)
    return before.size === after.length && after.every(element => before.has(element))
  })
  return compatible ? { root, target, lengths: [] } : null
}

function visibleStroke(element: SVGGeometryElement, window: Window) {
  if (element.closest(NON_RENDERING)) return false
  const style = window.getComputedStyle(element)
  if (style.visibility !== 'visible' || !style.stroke || style.stroke === 'none' || style.stroke === 'transparent'
    || TRANSPARENT_STROKE.test(style.stroke) || Number.parseFloat(style.strokeWidth) <= 0 || Number.parseFloat(style.strokeOpacity) <= 0
    || element.style.getPropertyPriority('stroke-dasharray') || element.style.getPropertyPriority('stroke-dashoffset')) return false
  for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
    const computed = window.getComputedStyle(ancestor)
    if (computed.display === 'none' || Number(computed.opacity) === 0) return false
  }
  return true
}

function outlineArtwork(source: SvgAnimationSource, rendered: SVGSVGElement): AnimationArtwork | null {
  const window = rendered.ownerDocument.defaultView
  if (!window) return null
  const elements = [...rendered.querySelectorAll<SVGGeometryElement>(GEOMETRY)]
  const protectedDash = new Set(source.importantDashSelectors.flatMap(selector => matchingElements(rendered, selector)))
  const lengths: number[] = []
  const indices: number[] = []
  elements.forEach((element, index) => {
    if (!visibleStroke(element, window) || protectedDash.has(element)) return
    try {
      const measured = element.getTotalLength()
      const length = element.hasAttribute('pathLength') ? Number(element.getAttribute('pathLength')) : measured
      if (!Number.isFinite(measured) || measured <= 0 || !Number.isFinite(length) || length <= 0) return
      lengths.push(length)
      indices.push(index)
    }
    catch {
      return
    }
  })
  if (!indices.length) return null
  const root = source.root.cloneNode(true) as SVGSVGElement
  const clones = root.querySelectorAll(GEOMETRY)
  const target = `${source.scope}-outline`
  indices.forEach((index, position) => clones[index]!.classList.add(target, `${target}-${position + 1}`))
  return { root, target, lengths }
}

export function prepareAnimationScene(source: SvgAnimationSource, rendered: SVGSVGElement): AnimationScene {
  return {
    motion: groupedArtwork(source),
    draw: outlineArtwork(source, rendered),
  }
}

export function animationCss(artwork: AnimationArtwork, preset: PresetId, settings: AnimationSettings, reducedMotion = true) {
  const { target, lengths } = artwork
  const pathRules = lengths.map((length, index) => `.${target}-${index + 1} { --${target}-length: ${length}; }\n`).join('')
  return presetCss(preset, target, settings, reducedMotion) + pathRules
}

export function animationStyle(root: SVGSVGElement) {
  const style = root.ownerDocument.createElementNS(SVG_NS, 'style')
  root.appendChild(style)
  return style
}

export function serializeAnimation(
  type: 'svg' | 'css' | 'html',
  artwork: AnimationArtwork,
  preset: PresetId,
  settings: AnimationSettings,
  copy: { title: string, lang: string, cssHelp: string },
) {
  const css = animationCss(artwork, preset, settings)
  if (type === 'css') return `/* ${copy.cssHelp}\n   .${artwork.target} */\n${css}`
  const svg = artwork.root.cloneNode(true) as SVGSVGElement
  animationStyle(svg).textContent = css
  if (type === 'svg') return new XMLSerializer().serializeToString(svg)

  const document = svg.ownerDocument.implementation.createHTMLDocument(copy.title)
  document.documentElement.lang = copy.lang
  const charset = document.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  const csp = document.createElement('meta')
  csp.httpEquiv = 'Content-Security-Policy'
  csp.content = SVG_DOCUMENT_CSP
  const viewport = document.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1'
  document.head.prepend(charset, csp, viewport)
  document.body.appendChild(document.importNode(svg, true))
  return `<!doctype html>\n${document.documentElement.outerHTML}\n`
}
