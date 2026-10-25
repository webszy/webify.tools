/** Virtual-filesystem names. User filenames never become command arguments. */
export const MANAGED_VIRTUAL_FILES = [
  'input.mp4',
  'input.webm',
  'input.bin',
  'output.mp4',
  'output.webm',
  'probe-input.json',
  'probe-output.json',
] as const

export type ManagedVirtualFile = typeof MANAGED_VIRTUAL_FILES[number]

export const PROBE_INPUT_NAME: ManagedVirtualFile = 'probe-input.json'
export const PROBE_OUTPUT_NAME: ManagedVirtualFile = 'probe-output.json'

const SAFE_DOWNLOAD = /[^\p{L}\p{N} ._()-]+/gu

export function inputVirtualName(container: 'mp4' | 'webm' | 'unknown'): ManagedVirtualFile {
  if (container === 'webm') return 'input.webm'
  if (container === 'mp4') return 'input.mp4'
  return 'input.bin'
}

export function outputVirtualName(container: 'mp4' | 'webm'): ManagedVirtualFile {
  return container === 'webm' ? 'output.webm' : 'output.mp4'
}

/** Download names keep a cleaned stem from the original file and a real extension. */
export function mutedDownloadName(originalName: string, container: 'mp4' | 'webm'): string {
  const leaf = (originalName.split(/[/\\]/).pop() ?? '').replace(/\.[^.]+$/, '')
  const cleaned = leaf
    .replace(SAFE_DOWNLOAD, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80)
  return `${cleaned || 'video'}-muted.${container}`
}
