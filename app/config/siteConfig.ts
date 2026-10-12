import { isSupportedLocale, type Locale } from './locales'

export type SiteProject = {
  id: string
  name: string
  url: string
  description: { en: string } & Partial<Record<Exclude<Locale, 'en'>, string>>
  visible?: boolean
}

export type PublishedProject = {
  id: string
  name: string
  url: string
  description: string
}

/**
 * Public site facts that pages may render.
 * Replace a null only with a verified value. Do not invent one.
 * social.x: a verified https://x.com/ or https://twitter.com/ profile only.
 * projects: other public sites. description.en is the source copy.
 * Other locales translate that English line. Order is the display order.
 */
export const siteConfig = {
  name: 'Webify',
  contact: {
    email: 'cycceme@gmail.com',
  },
  maker: {
    name: 'Walter',
  },
  social: {
    x: 'https://x.com/WalterAIBuilder' as string | null,
  },
  projects: [
    {
      id: '01',
      name: 'DeepUsername',
      url: 'https://deepusername.ai',
      description: {
        en: 'Find people by username',
        'zh-cn': '按用户名找人',
        'zh-tw': '依使用者名稱找人',
        ja: 'ユーザー名で人を探す',
        es: 'Encuentra personas por nombre de usuario',
      },
      visible: true,
    },
    {
      id: '02',
      name: 'My Blog',
      url: 'https://webopc.space',
      description: {
        en: 'Record my thinking about AI',
        'zh-cn': '记录我对 AI 的思考',
        'zh-tw': '記錄我對 AI 的思考',
        ja: 'AI についての考えを記録する',
        es: 'Registro lo que pienso sobre la IA',
      },
      visible: true,
    },
  ],
}

/** Accept only an https X or Twitter profile URL. Anything else stays unpublished. */
export function publishedXUrl(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    const host = url.hostname.toLowerCase()
    const allowed = host === 'x.com' || host === 'www.x.com' || host === 'twitter.com' || host === 'www.twitter.com'
    if (url.protocol !== 'https:' || !allowed || url.username || url.password) return null
    return url.href
  }
  catch {
    return null
  }
}

/** Accept only an https URL without embedded credentials. */
export function publishedProjectUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return url.href
  }
  catch {
    return null
  }
}

function projectDescription(project: SiteProject, locale: string): string | null {
  const localized = isSupportedLocale(locale) && locale !== 'en'
    ? project.description[locale]?.trim()
    : ''
  const text = localized || project.description.en.trim()
  return text || null
}

/** Visible projects with a usable https URL, in config order. Missing locale copy falls back to English. */
export function publishedProjects(projects: readonly SiteProject[], locale: string): PublishedProject[] {
  const published: PublishedProject[] = []
  for (const project of projects) {
    if (project.visible === false) continue
    const id = project.id.trim()
    const name = project.name.trim()
    const url = publishedProjectUrl(project.url)
    const description = projectDescription(project, locale)
    if (!id || !name || !url || !description) continue
    published.push({ id, name, url, description })
  }
  return published
}
