import DOMPurify, { type Config, type WindowLike } from 'dompurify'
import MarkdownIt from 'markdown-it'
import { ProcessingError } from '../errors'
import { markdownExceedsLimit } from './input'

const parser = new MarkdownIt({ html: false, linkify: false })
export const escapeMarkdownHtml = parser.utils.escapeHtml

parser.core.ruler.after('inline', 'markdown_task_lists', (state) => {
  const { tokens } = state
  for (let index = 2; index < tokens.length; index++) {
    const token = tokens[index]!
    if (token.type !== 'inline' || tokens[index - 1]?.type !== 'paragraph_open' || tokens[index - 2]?.type !== 'list_item_open') continue
    const marker = /^\[([ xX])\](?:[ \t]+|(?=\n|$))/.exec(token.content)
    if (!marker) continue

    const checkbox = new state.Token('task_checkbox', 'input', 0)
    checkbox.attrSet('type', 'checkbox')
    checkbox.attrSet('disabled', '')
    if (marker[1] !== ' ') checkbox.attrSet('checked', '')
    const space = new state.Token('text', '', 0)
    space.content = ' '
    const children: typeof tokens = []
    state.md.inline.parse(token.content.slice(marker[0].length), state.md, state.env, children)
    token.children = [checkbox, space, ...children]
  }
})

for (const type of ['th_open', 'td_open']) {
  parser.renderer.rules[type] = (tokens, index, options, _env, renderer) => {
    const token = tokens[index]!
    const alignment = /^text-align:(left|center|right)$/.exec(String(token.attrGet('style') ?? ''))?.[1]
    token.attrs = alignment ? [['align', alignment]] : null
    return renderer.renderToken(tokens, index, options)
  }
}

const sanitizerConfig = {
  ALLOWED_TAGS: [
    'a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'img', 'input', 'li', 'ol', 'p', 'pre', 's', 'strong', 'table', 'tbody',
    'td', 'th', 'thead', 'tr', 'ul',
  ],
  ALLOWED_ATTR: ['align', 'alt', 'checked', 'class', 'disabled', 'href', 'src', 'start', 'title', 'type'],
  ALLOWED_NAMESPACES: ['http://www.w3.org/1999/xhtml'],
  ALLOW_ARIA_ATTR: false,
  ALLOW_DATA_ATTR: false,
  ALLOW_UNKNOWN_PROTOCOLS: false,
  RETURN_DOM_FRAGMENT: true,
} satisfies Config

const embeddedImage = /^data:image\/(?:gif|jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i
const urlControls = /[\p{Cc} \\]/u
const urlBase = 'https://markdown.invalid/'
const purifiers = new WeakMap<WindowLike, ReturnType<typeof DOMPurify>>()

export function isEmbeddedMarkdownImage(src: string): boolean {
  return embeddedImage.test(src)
}

function safeUrl(value: string, allowEmail = false): boolean {
  if (!value || urlControls.test(value) || value.startsWith('//')) return false
  try {
    const { protocol } = new URL(value, urlBase)
    return protocol === 'https:' || protocol === 'http:' || (allowEmail && protocol === 'mailto:')
  }
  catch {
    return false
  }
}

export function convertMarkdownToHtml(markdown: string, root?: WindowLike): string {
  if (markdownExceedsLimit(markdown)) throw new ProcessingError('invalid-input', 'Markdown exceeds the input size limit')
  if (!markdown.trim()) return ''

  const browser = root ?? (typeof window === 'undefined' ? undefined : window)
  if (!browser) throw new ProcessingError('processing-failed', 'HTML sanitization requires a browser DOM')
  let purifier = purifiers.get(browser)
  if (!purifier) {
    purifier = DOMPurify(browser)
    purifiers.set(browser, purifier)
  }
  if (!purifier.isSupported) throw new ProcessingError('processing-failed', 'HTML sanitization is unavailable')

  const fragment = purifier.sanitize(parser.render(markdown), sanitizerConfig)
  for (const link of fragment.querySelectorAll('a[href]')) {
    if (safeUrl(link.getAttribute('href')!, true)) link.setAttribute('rel', 'noopener noreferrer')
    else link.removeAttribute('href')
  }
  for (const image of fragment.querySelectorAll('img[src]')) {
    const src = image.getAttribute('src')!
    if (!isEmbeddedMarkdownImage(src) && !safeUrl(src)) image.removeAttribute('src')
  }
  for (const input of fragment.querySelectorAll('input')) {
    if (input.getAttribute('type') !== 'checkbox' || !input.hasAttribute('disabled')) input.remove()
  }
  const holder = fragment.ownerDocument.createElement('div')
  holder.append(fragment)
  return holder.innerHTML
}
