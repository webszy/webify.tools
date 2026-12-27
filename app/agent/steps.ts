// Only steps with identical wire semantics across the reviewed recipes.
export const openAgentPage = [
  { action: 'navigate', redirects: false, timeoutMs: 45000 },
  { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
] as const

// A query parameter cannot isolate a root-scope controller. Stop before
// selecting media if the host could not create a clean browser context.
export const openVideoPage = [
  openAgentPage[0],
  { ...openAgentPage[1], require: [...openAgentPage[1].require, 'noServiceWorkerController', 'noServiceWorkerRegistration', 'emptyCacheStorage'] },
] as const

export const imagePermissions = { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'time', 'outputBytes'] } as const
export const selectSourceFile = { action: 'select_files', target: 'source-file', input: 'file' } as const
export const submitParameters = { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters'] } as const
export const downloadCurrent = { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 } as const

// One activation starts full-resolution processing and the browser download.
export const generateDownload = {
  action: 'download', target: 'download', generate: true, listenBeforeClick: true, count: 1, timeoutMs: 90000,
  require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters', 'isolateUntilVerified'],
} as const

// Opaque RGB only. Each tool declares its accepted digit counts and applicability.
export const hexColor = { type: 'hexColor', normalized: '#RRGGBB', opaque: true } as const
