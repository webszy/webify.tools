import type { InjectionKey } from 'vue'

export const dockSearchKey: InjectionKey<() => void> = Symbol('dock-search')

export function useDockSearch() {
  const openDockSearch = inject(dockSearchKey)
  if (!openDockSearch) throw new Error('Dock search requires the default layout')
  return { openDockSearch }
}
