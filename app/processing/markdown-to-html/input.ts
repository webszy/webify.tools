export const MARKDOWN_FILE_ACCEPT = '.md,.markdown,.txt'
export const MARKDOWN_MAX_MIB = 5
export const MARKDOWN_MAX_BYTES = MARKDOWN_MAX_MIB * 1024 * 1024

const textDecoder = new TextDecoder('utf-8', { fatal: true })
const textEncoder = new TextEncoder()
const binaryControls = /(?![\t\n\r])\p{Cc}/u

export function markdownExceedsLimit(source: string): boolean {
  return source.length > MARKDOWN_MAX_BYTES
    || (source.length * 3 > MARKDOWN_MAX_BYTES && textEncoder.encode(source).length > MARKDOWN_MAX_BYTES)
}

export async function readMarkdownFile(file: File): Promise<string> {
  if (!/\.(?:md|markdown|txt)$/i.test(file.name) || file.size > MARKDOWN_MAX_BYTES) {
    throw new Error('Unsupported Markdown file type or size')
  }
  const source = textDecoder.decode(await file.arrayBuffer())
  if (binaryControls.test(source)) throw new Error('Expected a UTF-8 text file')
  return source.replace(/\r\n?/g, '\n')
}
