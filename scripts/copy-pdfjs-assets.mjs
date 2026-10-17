import { cp, mkdir, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Copy PDF.js data files into `public/pdfjs/`.
 *
 * PDF.js resolves CMaps, standard fonts, wasm decoders and ICC profiles at
 * runtime by URL. Pointing those URLs at a CDN would mean the viewer loads
 * third-party code-shaped assets while displaying an untrusted document, which is
 * exactly the dependency the Document Viewer exists to avoid. They are served from
 * this origin instead, and `app/processing/pdf/loader.ts` is the only place the
 * URLs are written.
 *
 * The files are generated rather than committed: they are 3.3 MB of upstream
 * binaries that would otherwise churn in every diff.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'node_modules', 'pdfjs-dist')
const target = join(root, 'public', 'pdfjs')

/** Kept in sync with `PDFJS_ASSET_BASE` in `app/processing/pdf/loader.ts`. */
const DIRECTORIES = ['cmaps', 'standard_fonts', 'wasm', 'iccs']

async function exists(path) {
  try {
    await stat(path)
    return true
  }
  catch {
    return false
  }
}

if (!await exists(source)) {
  console.warn('[pdfjs-assets] node_modules/pdfjs-dist is missing; run pnpm install first.')
  process.exit(0)
}

// Replace rather than merge, so a downgrade cannot leave stale files behind.
await rm(target, { recursive: true, force: true })
await mkdir(target, { recursive: true })

for (const directory of DIRECTORIES) {
  const from = join(source, directory)
  if (!await exists(from)) {
    console.warn(`[pdfjs-assets] skipping missing directory: ${directory}`)
    continue
  }
  await cp(from, join(target, directory), { recursive: true })
}

console.log(`[pdfjs-assets] copied ${DIRECTORIES.join(', ')} to public/pdfjs`)
