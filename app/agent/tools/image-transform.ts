import { compressImageMetadata } from './compress-image'
import { downloadCurrent, imagePermissions, openAgentPage, selectSourceFile, submitParameters } from '../steps'

// These two transforms use the compression decoder and the same local file permissions.
export const imageTransformInput = {
  requiredCapabilities: compressImageMetadata.requiredHostCapabilities,
  inputs: { file: { type: 'authorizedLocalFile', ...compressImageMetadata.input } },
} as const

export const selectImageSteps = [
  imagePermissions,
  ...openAgentPage,
  selectSourceFile,
  {
    action: 'wait_for', state: 'ready', require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'matchingDimensions', 'noResult'],
    remember: ['inputType', 'inputWidth', 'inputHeight'], timeoutMs: 40000,
  },
] as const

export const transformImageSteps = [
  submitParameters,
  {
    action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 90000,
    require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
  },
  { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedWidth', 'appliedHeight', 'appliedFormat', 'outcome'] },
  downloadCurrent,
  { action: 'verify_file', require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'matchingSignature', 'matchingMime', 'decodedDimensions', 'sourceIntact'] },
] as const
