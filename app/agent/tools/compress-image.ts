import { compressionMimeTypes, compressionQuality } from '~/processing/image-compression/constraints'
import { compressionRegistration } from '../registry'

export type CompressImageOutcome = 'compressed' | 'unchanged'

export const compressImageMetadata = {
  toolId: compressionRegistration.toolId,
  contractVersion: compressionRegistration.contractVersion,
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
    remoteMcp: compressionRegistration.status,
    remoteMcpEvidence: 'docs/mcp/PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md',
    localAgentMode: 'implemented',
    productionAgentMode: 'verified',
    agentModeEvidence: 'docs/mcp/PHASE_3_AGENT_MODE_REPORT.md',
    evidence: 'docs/mcp/PHASE_2_AGENT_CONTRACT_REPORT.md',
  },
} as const
