export interface TokenUsage {
  input: number
  output: number
  cached: number | null
}

export interface TokenRecord {
  id: string
  entryIds: readonly string[]
  agent: string
  source: string
  tokens: TokenUsage | null
}

export const tokenRecords: readonly TokenRecord[] = []
