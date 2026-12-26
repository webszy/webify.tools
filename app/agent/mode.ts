import { supportedLocales } from '../config/locales'
import { tools } from '../data/tools'
import { buildLocalePath } from '../utils/locale'

export type AgentMode = 'normal' | 'agent'

const compression = tools.find(tool => tool.id === 'compress-image' && tool.status === 'ready' && tool.localOnly)
const paths = new Set(compression ? supportedLocales.map(({ code }) => buildLocalePath(code, compression.url)) : [])

/** Only the canonical, localized reference tool opts in. Never infer permissions from this value. */
export function resolveAgentMode(url: URL): AgentMode {
  if (!paths.has(url.pathname)) return 'normal'
  const modes = url.searchParams.getAll('mode')
  return modes.length === 1 && modes[0] === 'agent' ? 'agent' : 'normal'
}
