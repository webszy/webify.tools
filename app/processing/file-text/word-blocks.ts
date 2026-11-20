export interface WordCell {
  column: number
  span: number
  blocks: WordBlock[]
}

export type WordBlock =
  | { kind: 'paragraph', text: string }
  | { kind: 'table', rows: WordCell[][] }
