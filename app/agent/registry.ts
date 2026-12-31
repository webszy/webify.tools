import { tools, type ToolId } from '../data/tools'
import { agentContractVersion } from './contract'

export type Compatibility = 'implemented' | 'locally_verified' | 'production_verified' | 'disabled'
type Registration = {
  toolId: ToolId
  agentMode: boolean
  contractVersion: typeof agentContractVersion
  recipeVersion: string
  schemaVersion: '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10'
  status: Compatibility
}

const common = { agentMode: true, contractVersion: agentContractVersion, recipeVersion: '1.0.0' } as const

export const compressionRegistration = { ...common, toolId: 'compress-image', schemaVersion: '1', status: 'production_verified' } as const

// Keep the document gate small. Adding a page or a definition never opts a tool in.
export const agentRegistry = [
  compressionRegistration,
  { ...common, toolId: 'resize-image', schemaVersion: '2', status: 'production_verified' },
  { ...common, toolId: 'convert-image', schemaVersion: '2', status: 'production_verified' },
  { ...common, toolId: 'merge-pdf', schemaVersion: '2', status: 'production_verified' },
  { ...common, toolId: 'exif-viewer', schemaVersion: '2', status: 'production_verified' },
  { ...common, toolId: 'video-trimmer', schemaVersion: '2', status: 'production_verified' },
  { ...common, toolId: 'make-picture-black-and-white', schemaVersion: '3', status: 'production_verified' },
  { ...common, toolId: 'app-icon-alpha-remover', schemaVersion: '3', status: 'production_verified' },
  { ...common, toolId: 'compress-image-to-target-size', schemaVersion: '3', status: 'production_verified' },
  { ...common, toolId: 'palette-extractor', schemaVersion: '4', status: 'production_verified' },
  { ...common, toolId: 'crop-image', schemaVersion: '4', status: 'production_verified' },
  { ...common, toolId: 'sprite-normal-map-generator', schemaVersion: '5', status: 'production_verified' },
  { ...common, toolId: 'favicon-generator', schemaVersion: '5', status: 'production_verified' },
  { ...common, toolId: 'svg-optimizer', schemaVersion: '5', status: 'production_verified' },
  { ...common, toolId: 'heic-to-jpg', schemaVersion: '6', status: 'production_verified' },
  { ...common, toolId: 'compress-image-with-pngdeer', schemaVersion: '6', status: 'production_verified' },
  { ...common, toolId: 'image-to-pdf', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'smart-print', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'save-your-paper', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'chinese-homework-printer', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'split-pdf', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'pdf-to-image', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'markdown-to-html', schemaVersion: '7', status: 'production_verified' },
  { ...common, toolId: 'remove-metadata', schemaVersion: '8', status: 'production_verified' },
  { ...common, toolId: 'word-counter', schemaVersion: '8', status: 'production_verified' },
  { ...common, toolId: 'file-text-count', schemaVersion: '8', status: 'production_verified' },
  { ...common, toolId: 'qr-generator', schemaVersion: '8', status: 'production_verified' },
  { ...common, toolId: 'local-llm-hardware-calculator', schemaVersion: '8', status: 'production_verified' },
  { ...common, toolId: 'video-mute', schemaVersion: '9', status: 'production_verified' },
  { ...common, toolId: 'video-contact-sheet', schemaVersion: '9', status: 'production_verified' },
  { ...common, toolId: 'video-frame-extractor', schemaVersion: '9', status: 'production_verified' },
  { ...common, toolId: 'increase-video-volume', schemaVersion: '9', status: 'production_verified' },
  { ...common, toolId: 'decrease-video-volume', schemaVersion: '9', status: 'production_verified' },
  { ...common, toolId: 'audio-trimmer', schemaVersion: '10', status: 'production_verified' },
] as const satisfies readonly Registration[]

export type AgentToolId = typeof agentRegistry[number]['toolId']

// Preserve site ordering and check page eligibility once for both SSR and lookup.
// Implemented adapters are testable in-process but still fail discoverable().
export const registeredTools = tools.flatMap((tool) => {
  if (!tool.localOnly || tool.status !== 'ready') return []
  const entry = agentRegistry.find((item: Registration) => item.toolId === tool.id && item.agentMode && item.status !== 'disabled')
  return entry ? [{ tool, entry }] : []
})

export function registration(id: unknown) {
  return registeredTools.find(({ entry }) => entry.toolId === id)?.entry
}

export function discoverable(status: Compatibility, local: boolean) {
  return status === 'production_verified' || (local && status === 'locally_verified')
}
