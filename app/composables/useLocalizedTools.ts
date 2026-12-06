import { en, type ToolCopy } from '~/i18n/en'
import { tools, type Tool, type ToolId } from '~/data/tools'
import { toolCategories, type ToolCategorySlug } from '~/data/tool-categories'
import { homeCategories } from '~/data/home-categories'
import { localizeKnownMessage } from '~/i18n/localize-message'

export interface LocalizedTool extends Tool {
  name: string
  description: string
  keywords: string
  detail: string
  badge: string
  searchText: string
}

export function useLocalizedTools() {
  const { t, messages } = useI18n()
  const localizedTools = computed<LocalizedTool[]>(() => tools.map((tool) => {
    const copy = messages.value.tools[tool.id]
    const english = en.tools[tool.id]
    return {
      ...tool,
      name: copy.name,
      description: copy.description,
      keywords: copy.keywords,
      detail: copy.detail,
      badge: tool.status === 'coming' && !tool.uiPreview ? t('common.soon') : copy.badge,
      searchText: [copy.name, copy.description, copy.keywords, copy.detail, english.keywords, tool.category].join(' ').toLowerCase(),
    }
  }))
  return { localizedTools }
}

export function useLocalizedTool<T extends ToolId>(id: T) {
  const { messages } = useI18n()
  return computed(() => messages.value.tools[id])
}

export function useLocalizedCategories() {
  const { messages } = useI18n()
  const localizedCategories = computed(() => toolCategories.map(category => ({
    slug: category.slug,
    ...messages.value.categories[category.slug],
  })))
  return { localizedCategories }
}

export function useCategoryCopy(slug: MaybeRefOrGetter<ToolCategorySlug>) {
  const { localizedCategories } = useLocalizedCategories()
  return computed(() => localizedCategories.value.find(category => category.slug === toValue(slug))!)
}

/** Homepage taxonomy, kept separate from the URL taxonomy in `localizedCategories`. */
export function useLocalizedHomeCategories() {
  const { messages } = useI18n()
  const localizedHomeCategories = computed(() => homeCategories.map(category => ({
    ...category,
    ...messages.value.homeCategories[category.id],
  })))
  return { localizedHomeCategories }
}

export function useUserMessage() {
  const { t } = useI18n()
  return (message: string) => localizeKnownMessage(message, t)
}

export type { ToolCopy }
