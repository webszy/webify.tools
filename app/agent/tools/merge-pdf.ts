// Serials identify selections within one workspace. The host keeps the actual list local.
export const mergePdfDefinition = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'orderedFileSelection',
    'domAttributes', 'formControls', 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'pdfParse',
  ],
  inputs: {
    files: {
      type: 'authorizedLocalFileList', ordered: true, minCount: 2, minBytes: 1,
      mimeTypes: ['application/pdf'], encrypted: false, minPages: 1, expandDirectories: false,
    },
  },
  parameters: {},
  steps: [
    { action: 'check_permissions', input: 'files', output: 'separateDirectory', budgets: ['fileCount', 'bytes', 'pages', 'time', 'outputBytes'] },
    { action: 'navigate', redirects: false, timeoutMs: 45000 },
    { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
    { action: 'select_files', target: 'source-file', input: 'files', order: 'asRequested' },
    { action: 'wait_for', state: 'ready', require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'], timeoutMs: 40000 },
    {
      action: 'confirm_order', target: 'file-list', input: 'files', serial: 'selectionIndexFromOne',
      rowPrefix: 'file-', localNamePrefix: 'name-', moveUpPrefix: 'move-up-', moveDownPrefix: 'move-down-',
      readBack: ['fileCount', 'order', 'pageCount'], require: ['authorizedFilesOnly', 'unambiguousIdentity', 'requestedOrder', 'sumOfPages'],
      afterEachMove: ['nextInputRevision', 'sameExecutionId', 'expectedOrder', 'noResult'], timeoutMs: 30000,
    },
    { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'requestedOrder'] },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 90000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'requestedOrder', 'matchingAppliedOrder'],
    },
    { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedOrder', 'pageCount', 'outcome'] },
    { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 },
    { action: 'verify_file', require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'parsedPdf', 'sumOfPages', 'everyPageInRequestedOrder', 'sourcesIntact'] },
  ],
  output: { type: 'local-file', count: 1, overwrite: false, outcome: 'merged', mimeType: 'application/pdf' },
} as const
