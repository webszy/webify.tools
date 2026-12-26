import { tools, type ToolId } from '../data/tools'
import { agentContractVersion } from './contract'

export type Compatibility = 'implemented' | 'locally_verified' | 'production_verified' | 'disabled'
type Registration = {
  toolId: ToolId
  agentMode: boolean
  contractVersion: typeof agentContractVersion
  recipeVersion: string
  schemaVersion: '1' | '2'
  status: Compatibility
}

const common = { agentMode: true, contractVersion: agentContractVersion, recipeVersion: '1.0.0' } as const

export const compressionRegistration = { ...common, toolId: 'compress-image', schemaVersion: '1', status: 'production_verified' } as const

// Keep the document gate small. Adding a page or a definition never opts a tool in.
export const agentRegistry = [
  compressionRegistration,
  { ...common, toolId: 'resize-image', schemaVersion: '2', status: 'locally_verified' },
  { ...common, toolId: 'convert-image', schemaVersion: '2', status: 'locally_verified' },
  { ...common, toolId: 'merge-pdf', schemaVersion: '2', status: 'locally_verified' },
  { ...common, toolId: 'exif-viewer', schemaVersion: '2', status: 'locally_verified' },
  { ...common, toolId: 'video-trimmer', schemaVersion: '2', status: 'locally_verified' },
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
