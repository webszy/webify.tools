import { isCalendarDateKey } from './calendar'

export interface ToolStory {
  title?: string
  paragraphs: readonly string[]
  author?: string
  publishedAt?: string
  source?: { href: string, label: string, attribution?: string }
}

export const toolStoryBrand = 'ONE TOOL, ONE STORY'

export function resolveToolStory(story: ToolStory | undefined, defaultTitle: string) {
  if (!story?.paragraphs?.length) return
  const paragraphs = story.paragraphs.map(text => text.trim()).filter(Boolean)
  if (!paragraphs.length) return
  const href = story.source?.href.trim()
  const label = story.source?.label.trim()
  return {
    title: story.title?.trim() || defaultTitle,
    paragraphs,
    author: story.author?.trim() || undefined,
    publishedAt: isCalendarDateKey(story.publishedAt) ? story.publishedAt : undefined,
    source: href && label && /^https:\/\//i.test(href) && URL.canParse(href) ? { ...story.source, href, label } : undefined,
  }
}
