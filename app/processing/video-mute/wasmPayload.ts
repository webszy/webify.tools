/**
 * The hosted file is a gzip of the unmodified single-thread core.
 * Cloudflare static assets reject a file over 25 MiB, and this core is 30.7 MiB.
 * A response may already be decoded, so a raw WebAssembly body is accepted too.
 */
export async function wasmBytesFromHostedPayload(payload: Uint8Array): Promise<Uint8Array> {
  let bytes = payload
  for (let layer = 0; layer < 2 && bytes[0] === 0x1f && bytes[1] === 0x8b; layer += 1) {
    const source = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(source).set(bytes)
    const stream = new Blob([source]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  if (bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
    throw new Error('wasm-magic')
  }
  return bytes
}
