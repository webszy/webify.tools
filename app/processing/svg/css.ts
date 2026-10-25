import { generate, ident, parse, walk, type CssNode, type List, type ListItem } from 'css-tree'

const SAFE_RASTER = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/]+={0,2}$/i
const FRAGMENT = /^#[^\s:<>"'\\]+$/
const SAFE_AT_RULES = new Set(['media', 'supports', 'layer', 'container', 'scope', 'keyframes', '-webkit-keyframes', 'font-face'])
const RESOURCE_FUNCTIONS = new Set(['url', 'src', 'image', 'image-set', '-webkit-image-set', 'cross-fade', '-webkit-cross-fade', 'expression'])

export function hasPotentialCssReference(value: string): boolean {
  return /[\\@]|(?:url|src|image(?:-set)?|(?:-webkit-)?(?:image-set|cross-fade)|expression)\s*\(|(?:javascript|vbscript)\s*:/i.test(value)
}

/** Parse CSS tokens, including escaped names. Unknown/raw syntax fails closed. */
export function sanitizeCss(value: string, context: 'stylesheet' | 'declarationList' | 'value'): string {
  let invalid = false
  const licenses: string[] = []
  try {
    const ast = parse(value, {
      context, parseCustomProperty: true,
      onParseError: () => { invalid = true },
      onComment: (comment) => { if (comment.startsWith('!')) licenses.push(`/*${comment}*/`) },
    })
    walk(ast, {
      enter(node: CssNode, item: ListItem<CssNode> | null, list: List<CssNode> | null) {
        const remove = () => {
          if (item && list) list.remove(item)
          else invalid = true
          return walk.skip
        }
        const replaceWithNone = () => {
          if (item && list) list.replace(item, list.createItem({ type: 'Identifier', name: 'none' }))
          else invalid = true
          return walk.skip
        }
        if (node.type === 'Atrule' && !SAFE_AT_RULES.has(ident.decode(node.name).toLowerCase())) return remove()
        if (node.type === 'Declaration' && ['behavior', '-moz-binding'].includes(ident.decode(node.property).toLowerCase())) return remove()
        if (node.type === 'Raw') invalid = true
        if (node.type === 'Url' && !FRAGMENT.test(node.value) && !SAFE_RASTER.test(node.value)) return replaceWithNone()
        // A literal url() becomes a Url node. Escaped/alternative resource
        // functions and their string arguments must not bypass that policy.
        if (node.type === 'Function' && RESOURCE_FUNCTIONS.has(ident.decode(node.name).toLowerCase())) return replaceWithNone()
      },
    })
    return invalid ? '' : licenses.join('') + generate(ast)
  }
  catch {
    return ''
  }
}
