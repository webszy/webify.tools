import type { Locale } from '~/config/locales'
import type { ToolId } from '~/data/tools'

export interface ToolGuide {
  sections?: readonly {
    title: string
    body?: string
    points?: readonly string[]
  }[]
  faq?: readonly { question: string, answer: string }[]
  related?: Partial<Record<ToolId, string>>
}

export type ToolGuideCatalog = Record<Locale, Partial<Record<ToolId, ToolGuide>>>
