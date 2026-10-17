/**
 * The sandboxed document surface.
 *
 * Sanitized document markup is never placed in the Webify DOM. It is placed in an
 * iframe with an empty `sandbox` attribute, which gives it an opaque origin and
 * withholds every capability at once: no scripts, no forms, no popups, no
 * navigation of itself or of the top-level page, no access to cookies, storage or
 * any other same-origin resource.
 *
 * Inside that iframe a second, independent barrier applies: a Content-Security-
 * Policy meta tag that denies every network fetch. Even if the sanitizer were
 * bypassed, the payload would land in a document that cannot script, cannot reach
 * the parent and cannot phone home.
 *
 * Neither barrier is a substitute for the other, and neither is a substitute for
 * `sanitize.ts`.
 */

/**
 * The inner policy.
 *
 * `default-src 'none'` denies everything; the two exceptions are deliberate:
 *
 *   img-src   data:/blob:  — the only image sources the URL policy lets through
 *   style-src 'unsafe-inline' — this stylesheet, which the file cannot influence
 *
 * `script-src 'none'` is redundant given the sandbox, and is written out anyway so
 * the intent survives anyone later relaxing the `sandbox` attribute.
 */
const SURFACE_CSP = [
  'default-src \'none\'',
  'script-src \'none\'',
  'style-src \'unsafe-inline\'',
  'img-src data: blob:',
  'font-src \'none\'',
  'connect-src \'none\'',
  'media-src \'none\'',
  'frame-src \'none\'',
  'child-src \'none\'',
  'worker-src \'none\'',
  'object-src \'none\'',
  'base-uri \'none\'',
  'form-action \'none\'',
].join('; ')

/**
 * The surface's own stylesheet.
 *
 * Fixed, written here, and never derived from the file: `sanitize.ts` removes
 * every `<style>` element and every `style` attribute, so document content cannot
 * contribute a single declaration — no `url()` pointing at a third party, no
 * `@import`, no override of anything outside this frame.
 */
const SURFACE_STYLE = `
:root { color-scheme: light; }
html, body { margin: 0; padding: 0; background: #fff; }
body {
  padding: 28px 32px 40px;
  color: #1f2430;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif;
  font-size: 15px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.dv-doc > :first-child { margin-top: 0; }
.dv-doc > :last-child { margin-bottom: 0; }
h1, h2, h3, h4, h5, h6 { margin: 1.6em 0 .6em; color: #101420; font-weight: 650; line-height: 1.3; letter-spacing: -.01em; }
h1 { font-size: 26px; }
h2 { font-size: 21px; }
h3 { font-size: 18px; }
h4, h5, h6 { font-size: 16px; }
p { margin: 0 0 1em; }
ul, ol { margin: 0 0 1em; padding-left: 24px; }
li + li { margin-top: .3em; }
blockquote { margin: 1em 0; padding: 2px 0 2px 16px; border-left: 3px solid #d5d9e2; color: #4b5262; }
hr { height: 1px; margin: 2em 0; border: 0; background: #e4e7ee; }
code, pre, kbd, samp { font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace; font-size: .92em; }
code { padding: 2px 5px; border-radius: 5px; background: #f2f4f8; }
pre { margin: 0 0 1em; padding: 14px 16px; border: 1px solid #e4e7ee; border-radius: 10px; background: #f8f9fc; overflow-x: auto; }
pre code { padding: 0; background: none; }
table { width: 100%; margin: 0 0 1em; border-collapse: collapse; font-size: 14px; }
th, td { padding: 8px 10px; border: 1px solid #e0e4ec; text-align: left; vertical-align: top; }
th { background: #f6f7fb; font-weight: 600; }
img { max-width: 100%; height: auto; }
figure { margin: 1em 0; }
figcaption { margin-top: 6px; color: #6b7280; font-size: 13px; }
.dv-link { color: #2f5bd7; text-decoration: underline; text-decoration-style: dotted; }
.dv-media-blocked { display: inline-block; padding: 3px 9px; border: 1px dashed #c8cede; border-radius: 6px; color: #6b7280; font-size: 13px; }
`

/**
 * Build the document that goes into the iframe's `srcdoc`.
 *
 * The body is already-sanitized markup; it is interpolated as HTML because being
 * parsed as HTML is the point. Everything that makes that safe — the sandbox, the
 * policy above, and the fixed stylesheet — is established here rather than by the
 * caller, so there is no code path that can render document markup without them.
 */
export function buildSurfaceDocument(bodyHtml: string, lang = 'en'): string {
  return [
    '<!DOCTYPE html>',
    `<html lang="${lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${SURFACE_CSP}">`,
    `<style>${SURFACE_STYLE}</style>`,
    '</head>',
    '<body>',
    `<div class="dv-doc">${bodyHtml}</div>`,
    '</body>',
    '</html>',
  ].join('')
}

/**
 * The `sandbox` attribute value.
 *
 * Empty means maximum restriction: unique opaque origin, no scripts, no forms, no
 * popups, no pointer lock, no downloads and no navigation of the top-level page.
 *
 * `allow-scripts` and `allow-same-origin` are never combined here — doing so on
 * same-origin content is equivalent to removing the sandbox altogether.
 */
export const SURFACE_SANDBOX = ''
