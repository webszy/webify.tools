import { supportedLocales } from '../config/locales'
import { buildLocalePath } from '../utils/locale'
import { registeredTools } from './registry'

export type AgentMode = 'normal' | 'agent'

const paths = new Set(registeredTools
  .flatMap(({ tool }) => supportedLocales.map(({ code }) => buildLocalePath(code, tool.url))))

/** Match explicitly registered, localized routes only. Never infer permissions from this value. */
export function resolveAgentMode(url: URL): AgentMode {
  if (!paths.has(url.pathname)) return 'normal'
  const modes = url.searchParams.getAll('mode')
  return modes.length === 1 && modes[0] === 'agent' ? 'agent' : 'normal'
}
