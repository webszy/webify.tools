import wasmUrl from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url'

type PngOptimizer = typeof import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js')
let ready: Promise<PngOptimizer> | undefined

export async function preparePngOptimizer(): Promise<PngOptimizer> {
  if (!ready) {
    ready = (async () => {
      // Use the package's single-thread codec explicitly. Its public wrapper may
      // otherwise create a thread pool on cross-origin-isolated pages.
      const codec = await import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js')
      await codec.default(wasmUrl)
      return codec
    })().catch((cause) => { ready = undefined; throw cause })
  }
  return ready
}

export function optimizePngBytes(codec: PngOptimizer, bytes: Uint8Array): Uint8Array {
  // Level 2 is the library default. Keep RGB under transparent pixels intact;
  // no raw pixel re-encoding, strip-all metadata option, or alpha quantization.
  return codec.optimise(bytes, 2, false, false)
}
