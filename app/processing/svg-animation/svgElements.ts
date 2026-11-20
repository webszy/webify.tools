export const SVG_NS = 'http://www.w3.org/2000/svg'
export const SVG_ANIMATION_MAX_BYTES = 1024 * 1024
export const SVG_ANIMATION_MAX_ELEMENTS = 2000

export const geometryElements = ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']
export const artworkElements = new Set([...geometryElements, 'g', 'a', 'svg', 'text', 'use'])

export function matchingElements(root: Element, selector: string) {
  const descendants = [...root.querySelectorAll(selector)]
  return root.matches(selector) ? [root, ...descendants] : descendants
}
