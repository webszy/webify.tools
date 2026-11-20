/**
 * The single place PDF.js is loaded, and the single place its security posture is
 * decided.
 *
 * Both PDF tools — text extraction and the Document Viewer — import from here, so
 * the application ships exactly one PDF.js engine and there is exactly one file to
 * audit when its version changes.
 *
 * ## Engine
 *
 * `pdfjs-dist@5.4.624`. Checked against OSV for both this version and the current
 * latest (`6.4.299`): neither has a published advisory. `CVE-2024-4367` — arbitrary
 * JavaScript execution through font handling — affects `< 4.2.67` and is therefore
 * not present here.
 *
 * ## What the engine cannot do, verified against the build rather than the docs
 *
 * The core build (`build/pdf.mjs`) contains **no scripting subsystem**:
 * `ScriptingManager`, `PDFScriptingManager` and `executeScript` do not appear, and
 * the strings `sandbox`/`Sandbox` do not appear at all. The scripting sandbox is a
 * separate bundle (`build/pdf.sandbox.mjs`) referenced only by `web/pdf_viewer.mjs`
 * — the full viewer application, which this project does not use. PDF JavaScript,
 * `OpenAction` scripts and additional-action scripts therefore have nothing that
 * could run them.
 *
 * `enableScripting` exists, but only as an `AnnotationLayer` render option, and it
 * is read as `params.enableScripting === true`, so its default is already false.
 * The annotation layer belongs to the viewer application; this project renders
 * pages to a canvas and reads annotations as data, so the option is never set.
 *
 * ## What the engine can do, and what is switched off
 *
 * `isEvalSupported` is a real document option and its default is **true**. It gates
 * exactly one path: `PostScriptCompiler` for PDF type 4 PostScript functions, which
 * compiles a function body derived from the document and evaluates it with
 * `new Function("src", "srcOffset", "dest", "destOffset", compiled)`. Setting it to
 * `false` falls back to the interpreter. This is the one place in PDF.js where
 * document content reaches an evaluator, so it is always disabled here.
 *
 * `enableXfa` is read as `src.enableXfa === true`, so it defaults to false and XFA
 * forms are not rendered. It is passed explicitly anyway, so the intent is on the
 * record rather than resting on an upstream default.
 */

export type PdfjsModule = typeof import('pdfjs-dist')

/** Where the copied PDF.js data files are served from. See `scripts/copy-pdfjs-assets.mjs`. */
export const PDFJS_ASSET_BASE = '/pdfjs'

let pdfjsModule: Promise<PdfjsModule> | undefined

/**
 * Load PDF.js once per session.
 *
 * The browser gets the modern build and a module worker so parsing stays off the
 * main thread. Node — the test runner, and the server import graph, which is never
 * executed — gets the legacy build, which ships the DOM polyfills the modern build
 * assumes. `import.meta.client` is replaced at build time, so only one of the two
 * ever reaches a given bundle.
 */
export function loadPdfjs(): Promise<PdfjsModule> {
  pdfjsModule ??= (async () => {
    if (import.meta.client) {
      const pdfjs = await import('pdfjs-dist')
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      }
      return pdfjs
    }
    return (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfjsModule
  })()
  return pdfjsModule
}

type GetDocumentParams = Parameters<PdfjsModule['getDocument']>[0]

/**
 * Hardened `getDocument` parameters.
 *
 * Every value here is either a capability being switched off or an asset URL being
 * pinned to this origin. Nothing is left to an upstream default, because a default
 * is a decision someone else can change.
 */
export function securePdfParams(data: Uint8Array) {
  return {
    // PDF.js takes ownership of the buffer, so hand it a copy.
    data: new Uint8Array(data),
    // The one evaluator in PDF.js: PostScript type 4 function compilation.
    isEvalSupported: false,
    // XFA forms are out of scope for v0 and are another parsing surface.
    enableXfa: false,
    // Render with the fonts PDF.js ships rather than whatever is installed, so a
    // document cannot use font metrics to probe the local system.
    useSystemFonts: false,
    // The bytes are already in memory; there is nothing to stream or pre-fetch,
    // and no request should leave the page.
    disableAutoFetch: true,
    disableStream: true,
    // Data files come from this origin only. A document cannot redirect them.
    cMapUrl: `${PDFJS_ASSET_BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_ASSET_BASE}/standard_fonts/`,
    wasmUrl: `${PDFJS_ASSET_BASE}/wasm/`,
    iccUrl: `${PDFJS_ASSET_BASE}/iccs/`,
    // Cap the bitmap a single page may allocate, so a crafted page size cannot
    // exhaust memory before the canvas is drawn.
    canvasMaxAreaInBytes: 32 * 1024 * 1024,
    // Errors only.
    verbosity: 0,
  } satisfies GetDocumentParams
}
