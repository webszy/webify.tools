/**
 * Gate on the selection before any media parser runs.
 * An empty MIME falls back to the extension. A present MIME must itself be
 * MP4 or WebM; the extension is not enough to admit a QuickTime or AVI type.
 * Bytes and FFprobe still decide what the file actually is.
 */
export function isSupportedVideoSelection(file: { name: string, type: string }): boolean {
  const type = file.type.trim().toLowerCase()
  const leaf = file.name.split(/[/\\]/).pop()?.toLowerCase() ?? ''
  const extension = leaf.match(/\.([^.]+)$/)?.[1]
  if (type && type !== 'application/octet-stream') return type === 'video/mp4' || type === 'video/webm'
  return extension === 'mp4' || extension === 'webm'
}
