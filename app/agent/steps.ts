// Only steps with identical wire semantics across the reviewed recipes.
export const openAgentPage = [
  { action: 'navigate', redirects: false, timeoutMs: 45000 },
  { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
] as const

export const imagePermissions = { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'time', 'outputBytes'] } as const
export const selectSourceFile = { action: 'select_files', target: 'source-file', input: 'file' } as const
export const submitParameters = { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters'] } as const
export const downloadCurrent = { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 } as const
