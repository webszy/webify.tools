import type { ToolId } from '~/data/tools'
import { compressionMimeTypes, compressionQuality } from '~/processing/image-compression/constraints'
import { agentContractVersion } from '../contract'

export type CompressImageOutcome = 'compressed' | 'unchanged'

export const compressImageMetadata = {
  toolId: 'compress-image' satisfies ToolId,
  contractVersion: agentContractVersion,
  executionMode: 'local-browser',
  input: { count: 1, staticOnly: true, minBytes: 1, mimeTypes: compressionMimeTypes },
  parameters: {
    quality: { ...compressionQuality, type: 'integer', whenMime: compressionMimeTypes.filter(mime => mime !== 'image/png') },
    lossless: { whenMime: 'image/png', fixed: true },
  },
  trigger: 'manual',
  output: { type: 'file', count: 1, sameFormat: true, sameDimensions: true, outcomes: ['compressed', 'unchanged'] satisfies CompressImageOutcome[] },
  requiredHostCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes',
    'formControls', 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'imageDecode',
  ],
  compatibility: {
    contract: 'implemented',
    localPlaywrightSdk: 'verified',
    playwrightMcp: 'verified_with_restricted_host',
    chromeDevToolsMcp: 'not_verified',
    remoteMcp: 'production_verified',
    remoteMcpEvidence: 'docs/mcp/PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md',
    localAgentMode: 'implemented',
    productionAgentMode: 'verified',
    agentModeEvidence: 'docs/mcp/PHASE_3_AGENT_MODE_REPORT.md',
    evidence: 'docs/mcp/PHASE_2_AGENT_CONTRACT_REPORT.md',
  },
} as const
