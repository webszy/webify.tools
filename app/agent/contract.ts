export const agentContractVersion = '1'

export type AgentToolState =
  | 'mounting'
  | 'idle'
  | 'reading'
  | 'ready'
  | 'processing'
  | 'completed'
  | 'stale'
  | 'cancelled'
  | 'error'

export type AgentErrorCode =
  | 'invalid_input'
  | 'unsupported_format'
  | 'input_read_failed'
  | 'processing_failed'
  | 'download_start_failed'
