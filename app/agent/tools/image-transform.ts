import { compressImageMetadata } from './compress-image'

// These two transforms use the compression decoder and the same local file permissions.
export const imageTransformInput = {
  requiredCapabilities: compressImageMetadata.requiredHostCapabilities,
  inputs: { file: { type: 'authorizedLocalFile', ...compressImageMetadata.input } },
} as const

export const selectImageSteps = [
  { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'time', 'outputBytes'] },
  { action: 'navigate', redirects: false, timeoutMs: 45000 },
  { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
  { action: 'select_files', target: 'source-file', input: 'file' },
  {
    action: 'wait_for', state: 'ready', require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'matchingDimensions', 'noResult'],
    remember: ['inputType', 'inputWidth', 'inputHeight'], timeoutMs: 40000,
  },
] as const

export const transformImageSteps = [
  { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters'] },
  {
    action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 90000,
    require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
  },
  { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedWidth', 'appliedHeight', 'appliedFormat', 'outcome'] },
  { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 },
  { action: 'verify_file', require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'matchingSignature', 'matchingMime', 'decodedDimensions', 'sourceIntact'] },
] as const

// Existing ImageTransformProcessor canvas limits also apply to conversions.
export const canvasLimits = { maxDimension: 32767, maxPixels: 64 * 1024 * 1024 } as const
