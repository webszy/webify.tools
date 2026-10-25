/**
 * Homepage utility ideas, in display order. Each id maps to home.upcoming[id]
 * in the i18n catalogs; status controls the Wip / Soon badge.
 * @type {ReadonlyArray<{ id: string, icon: string, status: 'wip' | 'soon' }>}
 */
export const homeUpcomingTools = [
  { id: 'json', icon: 'i-lucide-braces', status: 'wip' },
  { id: 'base64', icon: 'i-lucide-hash', status: 'wip' },
  { id: 'palette', icon: 'i-lucide-palette', status: 'soon' },
  { id: 'qr', icon: 'i-lucide-qr-code', status: 'soon' },
  { id: 'markdown', icon: 'i-lucide-file-code', status: 'soon' },
  { id: 'favicon', icon: 'i-lucide-app-window', status: 'soon' },
  { id: 'css', icon: 'i-lucide-file-code-2', status: 'soon' },
  { id: 'uuid', icon: 'i-lucide-fingerprint', status: 'soon' },
]
