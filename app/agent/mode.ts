import { supportedLocales } from '../config/locales'
import { tools } from '../data/tools'
import { buildLocalePath } from '../utils/locale'
import { registration } from './registry'

export type AgentMode = 'normal' | 'agent'

const paths = new Set(tools
  .filter(tool => registration(tool.id) && tool.status === 'ready' && tool.localOnly)
  .flatMap(tool => supportedLocales.map(({ code }) => buildLocalePath(code, tool.url))))

/** Match explicitly registered, localized routes only. Never infer permissions from this value. */
export function resolveAgentMode(url: URL): AgentMode {
  if (!paths.has(url.pathname)) return 'normal'
  const modes = url.searchParams.getAll('mode')
  return modes.length === 1 && modes[0] === 'agent' ? 'agent' : 'normal'
}
