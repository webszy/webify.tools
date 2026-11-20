import { escapeMarkdownHtml, isEmbeddedMarkdownImage } from './convert'

const readingStyle = `
:root {
  color-scheme: light dark;
  --paper: #fff;
  --ink: #171720;
  --muted: #5b5b66;
  --line: #dcdce6;
  --inset: #f5f4f8;
  --accent: #5429c9;
}
@media (prefers-color-scheme: dark) {
  :root { --paper: #1d1d27; --ink: #eeedf6; --muted: #bcbacb; --line: #444355; --inset: #272736; --accent: #cbb9ff; }
}
html { background: var(--paper); color: var(--ink); }
body { margin: 0 auto; max-width: 70ch; padding: clamp(16px, 5vw, 36px); font: 1rem/1.65 system-ui, sans-serif; overflow-wrap: anywhere; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.3em 0 .5em; }
body > :first-child { margin-top: 0; }
p, ul, ol, pre, blockquote, table { margin: 0 0 1em; }
li > :is(ul, ol) { margin-bottom: 0; }
blockquote { border-inline-start: 3px solid var(--line); padding: .15em 1em; color: var(--muted); }
blockquote > :last-child { margin-bottom: 0; }
a { color: var(--accent); text-decoration: underline; }
a:not([href]) { text-decoration-style: dotted; }
hr { border: 0; border-top: 1px solid var(--line); margin: 1.5em 0; }
pre, code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; background: var(--inset); }
pre { padding: 12px 16px; border: 1px solid var(--line); border-radius: 8px; overflow-x: auto; }
code { padding: .12em .3em; border-radius: 4px; }
pre code { padding: 0; }
table { border-collapse: collapse; }
th, td { padding: 6px 10px; border: 1px solid var(--line); }
th { background: var(--inset); }
img { max-width: 100%; height: auto; }
input[type=checkbox] { accent-color: var(--accent); }
.markdown-blocked-image { display: inline-block; padding: 2px 8px; border: 1px dashed var(--line); border-radius: 6px; color: var(--muted); }
`

interface DocumentOptions {
  lang: string
  title: string
}

function buildDocument(html: string, { lang, title }: DocumentOptions, imagePolicy: string): string {
  const csp = `default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src ${imagePolicy}; base-uri 'none'; form-action 'none'`
  return [
    '<!DOCTYPE html>',
    `<html lang="${escapeMarkdownHtml(lang)}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<title>${escapeMarkdownHtml(title)}</title>`,
    `<style>${readingStyle}</style>`,
    '</head>',
    '<body>',
    html,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

export function buildMarkdownDocument(html: string, options: DocumentOptions): string {
  return buildDocument(html, options, "data: http: https: 'self' file:")
}

export function buildMarkdownPreview(
  html: string,
  options: DocumentOptions & { blockedImage: string },
  root = document,
): string {
  const template = root.createElement('template')
  template.innerHTML = html
  for (const link of template.content.querySelectorAll('a[href]')) {
    link.removeAttribute('href')
    link.removeAttribute('rel')
  }
  for (const image of template.content.querySelectorAll('img')) {
    if (isEmbeddedMarkdownImage(image.getAttribute('src') ?? '')) continue
    const placeholder = template.content.ownerDocument.createElement('span')
    placeholder.className = 'markdown-blocked-image'
    placeholder.textContent = image.getAttribute('alt') || options.blockedImage
    image.replaceWith(placeholder)
  }
  return buildDocument(template.innerHTML, options, 'data:')
}
