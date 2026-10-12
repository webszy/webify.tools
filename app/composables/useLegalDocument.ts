import { formatLegalDate } from '~/config/legal'

const privacySectionIds = [
  'overview', 'files', 'metadata', 'collect', 'use', 'storage', 'analytics', 'advertising',
  'authentication', 'infrastructure', 'retention', 'choices', 'security', 'children',
  'international', 'changes', 'contact',
] as const

const termsSectionIds = [
  'acceptance', 'about', 'local', 'files', 'acceptable', 'output', 'thirdParties',
  'intellectualProperty', 'availability', 'disclaimer', 'liability', 'suspension',
  'governing', 'changes', 'contact',
] as const

export interface LegalSection {
  id: string
  title: string
  body: string
  notes?: 'contact' | 'governing'
}

export function useLegalDocument(kind: 'privacy' | 'terms') {
  const { t } = useI18n()
  const { currentLanguage } = useLocaleRoute()
  const ids = kind === 'privacy' ? privacySectionIds : termsSectionIds
  const title = computed(() => t(`legal.${kind}Title`))
  const description = computed(() => t(`legal.${kind}Description`))
  const updated = computed(() => t('legal.updated', { date: formatLegalDate(currentLanguage.value.htmlLang) }))
  const lead = computed(() => t('legal.languageNotice'))
  const sections = computed<LegalSection[]>(() => ids.map(id => ({
    id,
    title: t(`legal.${kind}.${id}Title`),
    body: t(`legal.${kind}.${id}Body`),
    notes: id === 'contact' ? 'contact' : id === 'governing' ? 'governing' : undefined,
  })))
  return { title, description, updated, lead, sections }
}
