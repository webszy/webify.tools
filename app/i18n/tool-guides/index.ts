import type { Locale } from '~/config/locales'
import { tools, type ToolId } from '~/data/tools'
import { documentGuides } from './documents'
import { imageGuides } from './image'
import { privacyGuides } from './privacy'
import type { ToolGuide, ToolGuideCatalog } from './types'
import { videoGuides } from './video'
import { workflowGuides } from './workflows'

const catalogs: readonly ToolGuideCatalog[] = [imageGuides, documentGuides, privacyGuides, videoGuides, workflowGuides]

export const toolGuideLabels = {
  en: { faq: 'Questions about the result', related: 'Related tools' },
  'zh-cn': { faq: '结果相关问题', related: '相关工具' },
  'zh-tw': { faq: '結果相關問題', related: '相關工具' },
  ja: { faq: '処理結果について', related: '関連ツール' },
  es: { faq: 'Preguntas sobre el resultado', related: 'Herramientas relacionadas' },
} satisfies Record<Locale, { faq: string, related: string }>

export function toolGuideCopy(locale: Locale, id: ToolId): ToolGuide | undefined {
  return catalogs.find(catalog => catalog[locale][id])?.[locale][id]
}

export function toolGuideLinks(guide: ToolGuide) {
  return Object.entries(guide.related ?? {}).flatMap(([id, explanation]) => {
    const tool = tools.find(item => item.id === id && item.status === 'ready' && item.indexable)
    return tool ? [{ id: tool.id, url: tool.url, explanation }] : []
  })
}
