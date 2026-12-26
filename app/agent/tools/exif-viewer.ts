import { compressionMimeTypes } from '../../processing/image-compression/constraints'

// Only fixed, reviewed field names may appear in the contract. Never copy raw tag keys or values.
export const readableFields = ['Make', 'Model', 'LensModel', 'DateTimeOriginal', 'FNumber', 'ISO', 'ExposureTime', 'FocalLength'] as const

export const exifViewerDefinition = {
  requiredCapabilities: ['isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'scopedTextRead', 'boundedWait'],
  inputs: { file: { type: 'authorizedLocalFile', count: 1, minBytes: 1, mimeTypes: compressionMimeTypes } },
  parameters: { fields: { type: 'requestedFieldList', allowed: readableFields, minItems: 1, unique: true, explicitConsent: true } },
  steps: [
    { action: 'check_permissions', input: 'file', output: 'requestedFieldsOnly', budgets: ['bytes', 'pixels', 'time', 'textBytes'] },
    { action: 'navigate', redirects: false, timeoutMs: 45000 },
    { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
    { action: 'select_files', target: 'source-file', input: 'file', trigger: 'automatic' },
    { action: 'wait_for', state: 'completed', whileState: 'reading', require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'noError'], timeoutMs: 40000 },
    { action: 'verify', targets: ['result'], matchRoot: ['inputRevision', 'executionId', 'outcome'] },
    { action: 'read_result', target: 'result', fields: 'fields', attribute: 'data-agent-field', textOnly: true, recheckCurrentResult: true, missing: 'absent', snapshots: false },
  ],
  output: { type: 'local-data', outcomes: ['metadata', 'no_metadata'], requestedFieldsOnly: true, missing: 'absent', treatTextAsUntrusted: true },
} as const
