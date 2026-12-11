import { tools } from '~/data/tools'
import { migrateLegacyPublicPath } from '~/utils/legacy-document-redirects'
import { stripLocalePath } from '~/utils/locale'

const storageKey = 'webify:recent-tools'
const limit = 6

export function useRecentTools() {
  const recentToolUrls = useState<string[]>('recent-tool-urls', () => [])

  function restoreRecentTools() {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]')
      if (Array.isArray(saved)) {
        const urls = saved.filter((url): url is string => typeof url === 'string')
          .map(migrateLegacyPublicPath)
          .filter(url => tools.some(tool => tool.url === url))
        recentToolUrls.value = [...new Set(urls)].slice(0, limit)
      }
    }
    catch { /* Storage may be unavailable; the Dock still works in memory. */ }
  }

  function rememberTool(path: string) {
    const url = stripLocalePath(path).replace(/\/$/, '')
    if (!tools.some(tool => tool.url === url) || recentToolUrls.value[0] === url) return
    recentToolUrls.value = [url, ...recentToolUrls.value.filter(item => item !== url)].slice(0, limit)
    try {
      localStorage.setItem(storageKey, JSON.stringify(recentToolUrls.value))
    }
    catch { /* Keep this visit for the current session when storage is blocked. */ }
  }

  return { recentToolUrls, restoreRecentTools, rememberTool }
}
