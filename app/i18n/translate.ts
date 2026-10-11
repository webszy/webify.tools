export type TranslateVars = Record<string, string | number>

export type DeepString<T> = T extends string
  ? string
  : T extends object
    ? { [K in keyof T]: DeepString<T[K]> }
    : T

export function fill(template: string, vars?: TranslateVars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match)
}

export function lookup(catalog: unknown, path: string): unknown {
  let current: unknown = catalog
  for (const part of path.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

export function pluralForm(locale: string, count: number): 'one' | 'other' {
  return (locale === 'en' || locale === 'es') && count === 1 ? 'one' : 'other'
}

/** Flatten catalog leaves. Plural objects become `.one` and `.other`. */
export function messageKeys(catalog: unknown, prefix = ''): string[] {
  if (typeof catalog === 'string') return prefix ? [prefix] : []
  if (!catalog || typeof catalog !== 'object') return []
  const record = catalog as Record<string, unknown>
  if (typeof record.one === 'string' && typeof record.other === 'string' && Object.keys(record).length === 2) {
    return [`${prefix}.one`, `${prefix}.other`]
  }
  return Object.entries(record).flatMap(([key, value]) => messageKeys(value, prefix ? `${prefix}.${key}` : key))
}
