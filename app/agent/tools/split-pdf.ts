import { downloadCurrent, openAgentPage, selectSourceFile, submitParameters } from '../steps'
import { mergePdfDefinition } from './merge-pdf'

// Host delivery limits. The existing splitter has no business-wide file or page cap.
const members = {
  kind: 'part-{position}', target: 'download-{position}', positionBase: 1, mimeType: 'application/pdf',
  minCount: 1, maxCount: 100, order: 'requestedGroups', readBack: ['position', 'memberPages', 'memberBytes'],
} as const
const waitForSplit = mergePdfDefinition.steps[7]

export const splitPdfDefinition = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'formControls',
    'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'pdfParse', 'boundedWait', 'cancelOperation',
    'stagedDownload', 'artifactGroup', 'pageGroups',
  ],
  inputs: { file: { type: 'authorizedLocalFile', count: 1, minBytes: 1, mimeTypes: ['application/pdf'], encrypted: false, minPages: 1 } },
  parameters: {
    mode: {
      type: 'enum', default: 'every', explicitConsent: true,
      options: [
        { value: 'every', target: 'mode-every', readBack: 'option-every' },
        { value: 'ranges', target: 'mode-ranges', readBack: 'option-ranges' },
      ],
    },
    groups: {
      type: 'pageGroups', when: 'ranges', requiredWhenApplicable: true, minItems: 1, maxItems: members.maxCount,
      pageBase: 1, maxPage: 'pageCount', maxDigits: 7, endpoints: 'inclusive', groupOrder: 'asRequested',
      pagesWithinGroup: 'ascendingContiguous', duplicates: 'reject', overlaps: 'reject', encoding: 'commaSeparatedClosedRanges',
    },
  },
  steps: [
    {
      action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pages', 'time', 'outputBytes', 'fileCount'],
      require: ['requestedMembersOnly', 'totalOutputBudget', 'explicitPageSelection'],
    },
    ...openAgentPage,
    selectSourceFile,
    {
      action: 'wait_for', state: 'ready', whileState: 'reading', timeoutMs: 40000,
      require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'matchingPageCount', 'noResult'],
      remember: ['inputRevision', 'executionId', 'inputBytes', 'pageCount'],
    },
    { action: 'set_parameter', parameter: 'mode', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'groups', target: 'groups', commit: 'input', when: 'ranges' },
    {
      action: 'verify', readBack: ['pageCount', 'effectiveMode', 'effectiveGroups', 'plannedCount'],
      require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters', 'exactRequestedSet', 'noResult'],
    },
    submitParameters,
    { ...waitForSplit, require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters'] },
    {
      action: 'verify', targets: ['result'], require: ['exactRequestedSet', 'totalOutputBudget'],
      matchRoot: ['inputRevision', 'executionId', 'appliedMode', 'appliedGroups', 'pageCount', 'outputCount', 'outputBytes', 'outcome'],
    },
    {
      ...downloadCurrent, target: members.target, per: 'requestedMember',
      require: ['requestedMembersOnly', 'sameInputRevision', 'sameExecutionId', 'isolateUntilVerified'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'parsedPdf', 'sumOfPages', 'everyPageInRequestedOrder',
        'sourceIntact', 'matchingSourcePages', 'exactRequestedSet', 'totalOutputBudget', 'matchingOutputBytes',
        'crossArtifactConsistency', 'sameExecutionId'],
    },
  ],
  output: {
    type: 'local-file', count: 'requestedMembers', members, overwrite: false, outcome: 'split', mimeType: members.mimeType,
    maxTotalBytes: 64 * 1024 * 1024, sameExecution: true, beforeSave: 'verifyEntireGroup', partialSave: 'reportAndStop',
  },
} as const
