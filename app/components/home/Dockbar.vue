<script setup lang="ts">
import dockCenterIcon from '~/assets/images/dock-center.webp'
import type { LocalizedTool } from '~/composables/useLocalizedTools'
import type { HomeCategory } from '~/data/home-categories'
import { NuxtLink } from '#components'

const props = defineProps<{ items?: LocalizedTool[] }>()
const { t, tp, localePath } = useI18n()
const { localizedTools } = useLocalizedTools()
const { localizedHomeCategories } = useLocalizedHomeCategories()
const { recentToolUrls } = useRecentTools()
const source = computed(() => props.items ?? localizedTools.value)
const isOpen = ref(false)
const mode = ref<'browse' | 'search'>('browse')
const reducedMotion = ref(false)
const wCue = ref<'off' | 'intro' | 'idle'>('off')
let introPlayed = false
let introTimer = 0
let idleTimer = 0
const query = ref('')
const category = ref<'all' | HomeCategory>('all')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
const toolGrid = useTemplateRef<HTMLElement>('toolGrid')
const dockSurface = useTemplateRef<HTMLElement>('dockSurface')
const launcherButton = computed(() => dockSurface.value?.querySelector<HTMLButtonElement>('.dockbar-toggle') ?? null)
const panelTitle = computed(() => mode.value === 'search' ? t('dock.command') : t('dock.launcher'))
let previousFocus: HTMLElement | null = null
let motionPreference: MediaQueryList | undefined
let hoverPreference: MediaQueryList | undefined
let pointerX: number | null = null
let magnificationFrame = 0
let dockItems: { element: HTMLElement, center: number, spacing: number }[] = []
// The launcher browses the same homepage taxonomy as the homepage filters.
const categories = computed(() => [
  { id: 'all' as const, name: t('home.all') },
  ...localizedHomeCategories.value.map(item => ({ id: item.id, name: item.short })),
])
const filteredTools = computed(() => {
  const search = query.value.trim().toLowerCase()
  return source.value.filter(tool => (category.value === 'all' || tool.homeCategory === category.value)
    && (!search || tool.searchText.includes(search)))
})
const shortcutKeys = {
  '/image-tools/compress-image': 'compress',
  '/image-tools/resize-image': 'resize',
  '/video-tools/video-frame-extractor': 'frames',
  '/image-tools/heic-to-jpg': 'heic',
  '/privacy-tools/screenshot-redactor': 'redactor',
  '/privacy-tools/remove-metadata': 'exif',
} as const
const shortcuts = computed(() => [...new Set([
  ...recentToolUrls.value,
  ...Object.keys(shortcutKeys),
])].flatMap((url) => {
  const tool = source.value.find(item => item.url === url)
  if (!tool) return []
  const key = shortcutKeys[url as keyof typeof shortcutKeys]
  return [{
    url,
    label: key ? t(`dock.shortcuts.${key}.label`) : tool.name,
    hint: key ? t(`dock.shortcuts.${key}.hint`) : tool.detail,
    tool,
  }]
}).slice(0, 6).map((item, index) => ({ ...item, side: index < 3 ? 'left' : 'right', wideOnly: index === 2 || index === 3 })))

function clearFilters() {
  query.value = ''
  category.value = 'all'
  searchInput.value?.focus()
}

function focusSearch(event: Event) {
  event.preventDefault()
  searchInput.value?.focus({ preventScroll: true })
}

function restoreFocus(event: Event) {
  // Reka calls this after its exit animation has finished.
  event.preventDefault()
  const target = mode.value === 'search' && previousFocus?.isConnected ? previousFocus : launcherButton.value
  target?.focus({ preventScroll: true })
}

function updatePopoverOpen(open: boolean) {
  if (open) {
    mode.value = 'browse'
    previousFocus = null
  }
  isOpen.value = open
}

function openDockSearch() {
  if (!isOpen.value || mode.value !== 'search') {
    // A focus inside the browse panel will disappear on close; use W in that case.
    const active = document.activeElement
    previousFocus = active instanceof HTMLElement && !active.closest('.dockbar-launcher') ? active : launcherButton.value
  }
  mode.value = 'search'
  isOpen.value = true
  nextTick(() => {
    if (isOpen.value && mode.value === 'search') searchInput.value?.focus({ preventScroll: true })
  })
}

defineExpose({ openDockSearch })

function navigateTools(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  const links = Array.from(toolGrid.value?.querySelectorAll<HTMLAnchorElement>('a.dockbar-tool[href]') ?? [])
  if (!links.length) return
  const current = links.indexOf(event.target as HTMLAnchorElement)
  const fromSearch = event.target === searchInput.value
  if (fromSearch && event.key === 'Enter') {
    event.preventDefault()
    links[0]?.click()
    return
  }
  if (fromSearch && event.key !== 'ArrowDown') return
  if (!fromSearch && current < 0) return

  const grid = toolGrid.value
  const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
  let next = current
  switch (event.key) {
    case 'ArrowDown': next = fromSearch ? 0 : Math.min(current + columns, links.length - 1); break
    case 'ArrowUp':
      if (current < columns) {
        event.preventDefault()
        searchInput.value?.focus()
        return
      }
      next = current - columns
      break
    case 'ArrowRight': next = Math.min(current + 1, links.length - 1); break
    case 'ArrowLeft': next = Math.max(current - 1, 0); break
    case 'Home': next = 0; break
    case 'End': next = links.length - 1; break
    default: return
  }
  event.preventDefault()
  links[next]?.focus()
}

function openWithShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.repeat || event.isComposing) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    const dialog = document.activeElement?.closest('[role="dialog"]')
    if (dialog && !dialog.classList.contains('dockbar-launcher')) return
    event.preventDefault()
    openDockSearch()
  }
}

function cacheDockItems() {
  const items = Array.from(dockSurface.value?.querySelectorAll<HTMLElement>('[data-dock-item]') ?? [])
    .map(element => ({ element, rect: element.getBoundingClientRect() }))
    .filter(item => item.rect.width > 0)
    .map(item => ({ element: item.element, center: item.rect.left + item.rect.width / 2 }))
  dockItems = items.map((item, index) => {
    const before = items[index - 1]
    const after = items[index + 1]
    const spacing = before && after ? (after.center - before.center) / 2
      : after ? after.center - item.center : before ? item.center - before.center : 80
    return { ...item, spacing }
  })
}

function updateMagnification() {
  magnificationFrame = 0
  if (pointerX === null) return
  const launcher = launcherButton.value
  const hoveringLauncher = launcher?.matches(':hover') ?? false
  for (const item of dockItems) {
    const distance = Math.abs(pointerX - item.center) / item.spacing
    const influence = distance < 2 ? Math.exp(-1.1 * distance * distance) : 0
    const amount = item.element === launcher ? 0.06 : hoveringLauncher ? 0 : 0.16
    item.element.style.setProperty('--dock-scale', (1 + amount * influence).toFixed(4))
  }
}

function movePointer(event: PointerEvent) {
  if (event.pointerType !== 'mouse') {
    resetMagnification()
    return
  }
  if (!hoverPreference?.matches || motionPreference?.matches) return
  if (pointerX === null) cacheDockItems()
  pointerX = event.clientX
  if (!magnificationFrame) magnificationFrame = requestAnimationFrame(updateMagnification)
}

function resetMagnification() {
  cancelAnimationFrame(magnificationFrame)
  magnificationFrame = 0
  pointerX = null
  for (const item of dockItems) item.element.style.removeProperty('--dock-scale')
}

function updateMotionPreference() {
  reducedMotion.value = motionPreference?.matches ?? false
  resetMagnification()
}

function clearWCueTimers() {
  window.clearTimeout(introTimer)
  window.clearTimeout(idleTimer)
  introTimer = 0
  idleTimer = 0
}

function stopWCue() {
  clearWCueTimers()
  wCue.value = 'off'
}

function startIdleCue() {
  clearWCueTimers()
  wCue.value = reducedMotion.value || isOpen.value ? 'off' : 'idle'
}

function acknowledgeWCue() {
  // Interaction already reveals the button; avoid stacking the intro with feedback.
  introPlayed = true
  startIdleCue()
}

function scheduleIntro() {
  clearWCueTimers()
  wCue.value = 'off'
  if (reducedMotion.value || isOpen.value || introPlayed) return
  introTimer = window.setTimeout(() => {
    introTimer = 0
    if (reducedMotion.value || isOpen.value) return
    introPlayed = true
    wCue.value = 'intro'
    idleTimer = window.setTimeout(() => {
      idleTimer = 0
      startIdleCue()
    }, 880)
  }, 1200)
}

watch(isOpen, (open) => {
  if (open) {
    introPlayed = true
    stopWCue()
    return
  }
  startIdleCue()
})

watch(reducedMotion, (reduce) => {
  if (reduce) {
    stopWCue()
    return
  }
  if (isOpen.value) return
  if (introPlayed) startIdleCue()
  else scheduleIntro()
})

onMounted(() => {
  window.addEventListener('keydown', openWithShortcut)
  window.addEventListener('resize', resetMagnification)
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  hoverPreference = window.matchMedia('(hover: hover) and (pointer: fine)')
  updateMotionPreference()
  motionPreference.addEventListener('change', updateMotionPreference)
  hoverPreference.addEventListener('change', resetMagnification)
  scheduleIntro()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', openWithShortcut)
  window.removeEventListener('resize', resetMagnification)
  motionPreference?.removeEventListener('change', updateMotionPreference)
  hoverPreference?.removeEventListener('change', resetMagnification)
  resetMagnification()
  stopWCue()
})
</script>

<template>
  <Teleport to="#teleports">
    <Transition name="webify-overlay" :duration="reducedMotion ? 120 : mode === 'browse' ? 280 : 220">
      <div v-if="isOpen" class="webify-overlay-backdrop" :class="{ 'webify-overlay-command': mode === 'search' }" aria-hidden="true" />
    </Transition>
    <div class="dockbar">
      <nav ref="dockSurface" class="dockbar-surface" :aria-label="t('dock.recent')" @pointerenter="movePointer" @pointermove="movePointer" @pointerleave="resetMagnification" @pointercancel="resetMagnification">
        <div class="dockbar-flank">
          <component
            :is="shortcut.tool.status === 'coming' ? 'button' : NuxtLink"
            v-for="shortcut in shortcuts.filter(item => item.side === 'left')"
            :key="shortcut.url"
            :to="shortcut.tool.status === 'ready' ? localePath(shortcut.url) : undefined"
            :type="shortcut.tool.status === 'coming' ? 'button' : undefined"
            :disabled="shortcut.tool.status === 'coming' || undefined"
            :aria-label="shortcut.tool.status === 'coming' ? t('dock.comingNamed', { name: shortcut.tool.name }) : shortcut.tool.name"
            class="dockbar-shortcut"
            :class="{ 'dockbar-wide-only': shortcut.wideOnly }"
            data-dock-item
          >
            <span class="dockbar-icon" :data-category="shortcut.tool.category">
              <UIcon :name="shortcut.tool.icon || 'i-lucide-wrench'" class="size-4" aria-hidden="true" />
            </span>
            <span class="dockbar-shortcut-copy"><span>{{ shortcut.label }}</span><small>{{ shortcut.tool.status === 'coming' ? t('common.soon') : shortcut.hint }}</small></span>
          </component>
        </div>

        <div class="dockbar-center" :data-open="isOpen" :data-cue="wCue">
          <UPopover
            :open="isOpen"
            :modal="false"
            :content="{ side: 'top', align: 'center', sideOffset: 24, collisionPadding: 16, onOpenAutoFocus: focusSearch, onCloseAutoFocus: restoreFocus }"
            :ui="{ content: `dockbar-launcher ${mode === 'search' ? 'dockbar-command' : 'dockbar-browse'} bg-transparent rounded-3xl ring-0 shadow-none` }"
            @update:open="updatePopoverOpen"
          >
            <button type="button" class="dockbar-toggle" :aria-label="t('dock.launcher')" aria-describedby="dockbar-tooltip" aria-keyshortcuts="Meta+K Control+K" data-dock-item @pointerenter="acknowledgeWCue" @focus="acknowledgeWCue" @pointerdown="acknowledgeWCue">
              <img :src="dockCenterIcon" class="dockbar-center-image" alt="" width="192" height="192" draggable="false">
              <span v-if="isOpen" class="dockbar-active-dot" aria-hidden="true" />
            </button>

            <template #content>
              <div class="dockbar-launcher-surface" @keydown="navigateTools">
                <h2 class="sr-only">{{ panelTitle }}</h2>
                <div class="dockbar-launcher-header">
                  <div class="dockbar-search">
                    <UIcon name="i-lucide-search" class="dockbar-search-icon size-5" aria-hidden="true" />
                    <input ref="searchInput" v-model="query" type="search" :aria-label="t('dock.searchLabel')" :placeholder="t('dock.searchPlaceholder')" autocomplete="off" spellcheck="false">
                    <div class="dockbar-search-actions">
                      <button v-if="query" type="button" class="dockbar-clear" :aria-label="t('dock.clearSearch')" @click="query = ''; searchInput?.focus()">
                        <UIcon name="i-lucide-x" class="size-4" aria-hidden="true" />
                      </button>
                      <kbd v-else class="dockbar-search-shortcut">{{ t('dock.shortcutKey') }}</kbd>
                      <button type="button" class="dockbar-clear" :aria-label="t('dock.closePanel', { panel: panelTitle })" @click="isOpen = false">
                        <UIcon :name="mode === 'search' ? 'i-lucide-x' : 'i-lucide-chevron-down'" class="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div class="dockbar-filter-row">
                    <div class="dockbar-filters" role="group" :aria-label="t('dock.categories')">
                      <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="category === item.id" :class="{ 'is-active': category === item.id }" @click="category = item.id">
                        <span v-if="category === item.id" class="dockbar-filter-dot" aria-hidden="true" />
                        {{ item.name }}
                      </button>
                    </div>
                    <span class="dockbar-count" role="status" aria-live="polite">{{ tp('common.toolCount', filteredTools.length) }}</span>
                  </div>
                </div>

                <div ref="toolGrid" class="dockbar-tool-grid">
                  <component
                    :is="tool.status === 'coming' ? 'button' : NuxtLink"
                    v-for="tool in filteredTools"
                    :key="tool.url"
                    :to="tool.status === 'ready' ? localePath(tool.url) : undefined"
                    :type="tool.status === 'coming' ? 'button' : undefined"
                    :disabled="tool.status === 'coming' || undefined"
                    class="dockbar-tool"
                    :title="tool.description"
                    @click="tool.status === 'ready' && (isOpen = false)"
                  >
                    <span class="dockbar-icon dockbar-tool-icon" :data-category="tool.category">
                      <UIcon :name="tool.icon || 'i-lucide-wrench'" class="size-5" aria-hidden="true" />
                    </span>
                    <span class="dockbar-tool-name">{{ tool.name }}</span>
                    <span class="dockbar-tool-detail">{{ tool.status === 'coming' ? t('common.soon') : tool.detail }}</span>
                  </component>
                  <div v-if="!filteredTools.length" class="dockbar-empty">
                    <UIcon name="i-lucide-search-x" class="size-8" aria-hidden="true" />
                    <p>{{ t('dock.emptyTitle') }}</p>
                    <span>{{ t('dock.emptyBody') }}</span>
                    <button type="button" @click="clearFilters">{{ t('common.clearFilters') }}</button>
                  </div>
                </div>

                <div class="dockbar-launcher-footer">
                  <span><kbd>↑↓</kbd> {{ t('dock.navigate') }}</span>
                  <span><kbd>↵</kbd> {{ t('dock.open') }}</span>
                  <button type="button" @click="isOpen = false"><kbd>Esc</kbd> {{ t('dock.close') }}</button>
                </div>
              </div>
              <span class="dockbar-bridge" aria-hidden="true" />
            </template>
          </UPopover>
          <span id="dockbar-tooltip" role="tooltip" class="dockbar-tooltip">{{ t('dock.explore') }}</span>
        </div>

        <div class="dockbar-flank dockbar-flank-right">
          <component
            :is="shortcut.tool.status === 'coming' ? 'button' : NuxtLink"
            v-for="shortcut in shortcuts.filter(item => item.side === 'right')"
            :key="shortcut.url"
            :to="shortcut.tool.status === 'ready' ? localePath(shortcut.url) : undefined"
            :type="shortcut.tool.status === 'coming' ? 'button' : undefined"
            :disabled="shortcut.tool.status === 'coming' || undefined"
            :aria-label="shortcut.tool.status === 'coming' ? t('dock.comingNamed', { name: shortcut.tool.name }) : shortcut.tool.name"
            class="dockbar-shortcut"
            :class="{ 'dockbar-wide-only': shortcut.wideOnly }"
            data-dock-item
          >
            <span class="dockbar-icon" :data-category="shortcut.tool.category">
              <UIcon :name="shortcut.tool.icon || 'i-lucide-wrench'" class="size-4" aria-hidden="true" />
            </span>
            <span class="dockbar-shortcut-copy"><span>{{ shortcut.label }}</span><small>{{ shortcut.tool.status === 'coming' ? t('common.soon') : shortcut.hint }}</small></span>
          </component>
        </div>
      </nav>
      <div class="dockbar-hint">
        <span class="dockbar-privacy"><span class="dockbar-status-dot" />{{ t('home.localProcessing') }}</span>
        <span aria-hidden="true">·</span>
        <button type="button" @click="openDockSearch">{{ t('dock.exploreHint') }}</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* The teleported launcher needs the same glass tokens as the fixed Dock. */
.dockbar, :global(.dockbar-launcher) {
  --dock-glass-background: color-mix(in srgb, var(--color-surface-container-lowest) 88%, transparent);
  --dock-glass-border: color-mix(in srgb, var(--color-outline-variant) 40%, var(--color-surface-container-lowest));
  --dock-glass-blur: 22px;
  --dock-glass-filter: blur(var(--dock-glass-blur)) saturate(140%);
  --dock-glass-inset-shadow: inset 0 1px 0 var(--color-surface-container-lowest), inset 0 -1px 0 color-mix(in srgb, var(--color-outline-variant) 24%, transparent);
}

.dockbar {
  /* Dock-only material: the teleported Launcher retains its existing tokens. */
  --dock-glass-background: linear-gradient(180deg, rgb(226 232 240 / 20%), rgb(203 213 225 / 12%));
  --dock-glass-border: rgb(255 255 255 / 28%);
  --dock-glass-blur: 26px;
  --dock-glass-filter: blur(var(--dock-glass-blur)) saturate(150%);
  --dock-glass-inset-shadow: inset 0 1px 1px rgb(255 255 255 / 52%), inset 0 -1px 1px rgb(71 85 105 / 16%), inset 1px 0 1px rgb(255 255 255 / 16%), inset -1px 0 1px rgb(255 255 255 / 10%);
  position: fixed;
  isolation: isolate;
  inset-inline: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  z-index: var(--z-dock);
  max-width: 940px;
  margin-inline: auto;
  color: var(--color-on-surface);
}

.dockbar-surface {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 24px;
  border: 1px solid var(--dock-glass-border);
  border-radius: 24px;
  background: var(--dock-glass-background);
  -webkit-backdrop-filter: var(--dock-glass-filter);
  backdrop-filter: var(--dock-glass-filter);
  box-shadow: 0 18px 44px -12px color-mix(in srgb, var(--color-on-surface) 16.2%, transparent), 0 4px 12px -4px color-mix(in srgb, var(--color-on-surface) 9%, transparent), var(--dock-glass-inset-shadow);
}

.dockbar-surface::before, .dockbar-launcher-surface::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(135deg, var(--color-surface-container-lowest), var(--dock-glass-border) 36%, var(--color-surface-container-lowest) 70%, var(--dock-glass-border));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.dockbar-surface::after, .dockbar-launcher-surface::after {
  content: '';
  position: absolute;
  inset: 1px;
  z-index: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-surface-container-lowest) 24%, transparent), transparent 70%);
  pointer-events: none;
}

.dockbar-surface::before { background: linear-gradient(135deg, rgb(255 255 255 / 72%), rgb(255 255 255 / 12%) 28%, transparent 48%, rgb(148 163 184 / 20%) 72%, rgb(255 255 255 / 42%)); }
.dockbar-surface::after { background: linear-gradient(180deg, rgb(255 255 255 / 5%), transparent 24%, transparent 76%, rgb(148 163 184 / 4%)); }
.dockbar-surface > * { position: relative; z-index: 1; }
.dockbar-flank { display: flex; flex: 1; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.dockbar-flank-right { justify-content: space-between; }
.dockbar-shortcut { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 6px; border-radius: 12px; transform: scale(var(--dock-scale, 1)); transform-origin: center bottom; transition: transform 180ms cubic-bezier(.2, .8, .2, 1), background .2s; }
.dockbar-shortcut:not(:disabled):hover { background: var(--color-surface-container-low); }
.dockbar-shortcut-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; max-width: 110px; white-space: nowrap; font-size: 13px; font-weight: 600; line-height: 16px; color: var(--color-on-surface); }
.dockbar-shortcut-copy > * { overflow: hidden; text-overflow: ellipsis; }
.dockbar-shortcut-copy small { font-size: 10px; font-weight: 400; line-height: 12px; color: var(--color-secondary); }
.dockbar-icon { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 12px; border: 1px solid var(--dock-glass-border); background: linear-gradient(145deg, rgb(255 255 255 / 50%), transparent 70%), rgb(219 234 254 / 72%); color: #2563eb; box-shadow: inset 0 1px 1px rgb(255 255 255 / 80%), 0 2px 5px rgb(15 23 42 / 5%); }
.dockbar-icon[data-category="document-tools"] { background-color: rgb(224 231 255 / 72%); color: #4338ca; }
.dockbar-icon[data-category="video-tools"] { background-color: rgb(237 233 254 / 72%); color: #7c3aed; }
.dockbar-icon[data-category="privacy-tools"] { background-color: rgb(209 250 229 / 72%); color: #059669; }
.dockbar-icon[data-category="metadata-tools"] { background-color: rgb(226 232 240 / 72%); color: #475569; }
.dockbar-icon[data-category="text-tools"] { background-color: rgb(207 250 254 / 72%); color: #0e7490; }
.dockbar-center { position: relative; flex-shrink: 0; }
.dockbar-center::before { content: ''; position: absolute; inset: -8px; border-radius: 24px; background: var(--color-primary-container); filter: blur(12px); opacity: .16; pointer-events: none; transform-origin: center; transition: opacity 200ms cubic-bezier(.2, .8, .2, 1), transform 200ms cubic-bezier(.2, .8, .2, 1); }
.dockbar-center[data-open="true"]::before { opacity: .5; animation: none; }
.dockbar-toggle { position: relative; display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; border-radius: 16px; background: transparent; cursor: pointer; transform: scale(var(--dock-scale, 1)); transform-origin: center bottom; transition: transform 200ms cubic-bezier(.2, .8, .2, 1); }
.dockbar-center-image { display: block; width: 100%; height: 100%; object-fit: contain; transform-origin: center; filter: drop-shadow(0 2px 3px rgb(15 23 42 / 18%)) drop-shadow(0 7px 10px rgb(79 70 229 / 30%)); transition: filter 180ms ease-out; pointer-events: none; user-select: none; }
.dockbar-toggle::after { content: ''; position: absolute; inset: 4px; border-radius: 14px; background: linear-gradient(135deg, rgb(255 255 255 / 28%), transparent 55%); opacity: 0; transition: opacity 180ms ease-out; pointer-events: none; }
.dockbar-toggle:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
.dockbar-center[data-open="false"] .dockbar-toggle:focus-visible { transform: translateY(-1px) scale(1.05); }
.dockbar-center[data-open="false"]:has(.dockbar-toggle:focus-visible)::before { animation: none; opacity: .52; transform: scale(1.06); }
.dockbar-center[data-open="false"]:has(.dockbar-toggle:focus-visible) .dockbar-tooltip { opacity: 1; visibility: visible; }
.dockbar-center[data-open="false"][data-cue="intro"] .dockbar-center-image { animation: dock-w-intro 880ms cubic-bezier(.4, 0, .2, 1) both; }
.dockbar-center[data-open="false"][data-cue="intro"]::before { animation: dock-w-intro-halo 880ms cubic-bezier(.4, 0, .2, 1) both; }
.dockbar-center[data-open="false"][data-cue="idle"]::before { animation: dock-w-halo-breathe 6s ease-in-out infinite; }
@keyframes dock-w-intro { 0% { transform: scale(1); } 42% { transform: scale(1.07); } 100% { transform: scale(1); } }
@keyframes dock-w-intro-halo { 0% { transform: scale(1); opacity: .16; } 42% { transform: scale(1.2); opacity: .58; } 100% { transform: scale(1); opacity: .16; } }
@keyframes dock-w-halo-breathe { 0%, 100% { transform: scale(1); opacity: .16; } 50% { transform: scale(1.12); opacity: .58; } }
.dockbar-active-dot { position: absolute; bottom: -3px; width: 6px; height: 6px; border-radius: 50%; background: white; box-shadow: 0 0 8px white; }
.dockbar-hint { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 12px; width: fit-content; max-width: 100%; margin: var(--spacing-space-lg) auto 0; padding: 6px 12px; border: 1px solid var(--dock-glass-border); border-radius: 999px; background: color-mix(in srgb, var(--color-surface-container-lowest) 94%, transparent); -webkit-backdrop-filter: blur(16px) saturate(140%); backdrop-filter: blur(16px) saturate(140%); box-shadow: 0 3px 10px color-mix(in srgb, var(--color-on-surface) 5%, transparent), inset 0 1px 0 var(--color-surface-container-lowest); font-size: 11px; line-height: 16px; font-weight: 400; color: var(--color-secondary); }
.dockbar-hint button { color: var(--color-primary); }
.dockbar-privacy { display: inline-flex; align-items: center; gap: 8px; }
.dockbar-status-dot { width: 6px; height: 6px; border-radius: 50%; background: #10b981; flex-shrink: 0; }
.dockbar-tooltip { position: absolute; bottom: calc(100% + 14px); left: 50%; z-index: 3; width: max-content; padding: 6px 10px; border: 1px solid rgb(255 255 255 / 70%); border-radius: 9px; background: rgb(255 255 255 / 90%); box-shadow: 0 4px 12px rgb(15 23 42 / 8%); font-size: 11px; color: var(--color-on-surface-variant); transform: translateX(-50%); opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 160ms ease, visibility 160ms; }

@media (hover: hover) and (pointer: fine) {
  .dockbar-center[data-open="false"]:hover::before { animation: none; opacity: .52; transform: scale(1.08); }
  .dockbar-center[data-open="true"]:hover::before { animation: none; opacity: .56; transform: none; }
  .dockbar-toggle:hover { transform: translateY(-1.5px) scale(var(--dock-scale, 1.05)); }
  .dockbar-toggle:hover .dockbar-center-image { filter: drop-shadow(0 3px 4px rgb(15 23 42 / 22%)) drop-shadow(0 9px 13px rgb(79 70 229 / 40%)); }
  .dockbar-toggle:hover::after { opacity: 1; }
  .dockbar-center[data-open="false"]:hover .dockbar-tooltip { opacity: 1; visibility: visible; transition-delay: 300ms; }
}

.dockbar-center .dockbar-toggle:active,
.dockbar-center .dockbar-toggle:hover:active,
.dockbar-center[data-open="false"] .dockbar-toggle:focus-visible:active { transform: scale(.97); transition: transform 70ms ease-out; }

:global(.dockbar-launcher) {
  --dock-glass-blur: 30px;
  isolation: isolate;
  z-index: var(--z-launcher);
  width: min(760px, calc(100vw - 32px));
  color: var(--color-on-surface);
  font-family: Geist, Inter, ui-sans-serif, system-ui, sans-serif;
  box-shadow: 0 24px 60px -12px color-mix(in srgb, var(--color-on-surface) 22%, transparent), 0 4px 16px -4px color-mix(in srgb, var(--color-on-surface) 12%, transparent);
  transform-origin: bottom center;
}

:global(.dockbar-browse[data-state="open"]) { animation: dockbar-browse-in 280ms cubic-bezier(.22, 1, .36, 1) both; }
:global(.dockbar-browse[data-state="closed"]) { animation: dockbar-browse-out 280ms cubic-bezier(.4, 0, .2, 1) both; pointer-events: none; }
:global([data-reka-popper-content-wrapper]:has(> .dockbar-command)) { position: fixed !important; top: 50% !important; left: 50% !important; transform: translate(-50%, -50%) !important; }
:global(.dockbar-command) { transform-origin: center; }
:global(.dockbar-command[data-state="open"]) { animation: dockbar-command-in 220ms cubic-bezier(.22, 1, .36, 1) both; }
:global(.dockbar-command[data-state="closed"]) { animation: dockbar-command-out 220ms cubic-bezier(.4, 0, .2, 1) both; pointer-events: none; }
:global(.dockbar-launcher.dockbar-browse .dockbar-tool-grid) { height: 300px; align-content: start; grid-auto-rows: max-content; }
:global(.dockbar-launcher.dockbar-command .dockbar-launcher-surface) { max-height: min(560px, calc(100dvh - 48px)); }
:global(.dockbar-launcher.dockbar-command .dockbar-tool-grid) { max-height: 380px; }
:global(.dockbar-command .dockbar-bridge) { display: none; }

@keyframes dockbar-browse-in { from { opacity: 0; transform: translateY(24px) scale(.92); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes dockbar-browse-out { from { opacity: 1; transform: translateY(0) scale(1); } to { opacity: 0; transform: translateY(24px) scale(.92); } }
@keyframes dockbar-command-in { from { opacity: 0; transform: translateY(8px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes dockbar-command-out { from { opacity: 1; transform: translateY(0) scale(1); } to { opacity: 0; transform: translateY(8px) scale(.96); } }
@keyframes dockbar-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes dockbar-fade-out { from { opacity: 1; } to { opacity: 0; } }

.dockbar-launcher-surface { position: relative; isolation: isolate; display: flex; flex-direction: column; max-height: min(480px, var(--reka-popover-content-available-height)); border-radius: 24px; overflow: hidden; background: var(--dock-glass-background); -webkit-backdrop-filter: var(--dock-glass-filter); backdrop-filter: var(--dock-glass-filter); box-shadow: var(--dock-glass-inset-shadow); }
.dockbar-launcher-header, .dockbar-tool-grid, .dockbar-launcher-footer { position: relative; z-index: 1; }
.dockbar-launcher-header { flex-shrink: 0; padding: 20px 20px 12px; }
.dockbar-search { position: relative; display: flex; align-items: center; }
.dockbar-search-icon { position: absolute; left: 14px; color: var(--color-secondary); pointer-events: none; }
.dockbar-search input { width: 100%; min-width: 0; height: 44px; padding: 0 142px 0 44px; border: 1px solid var(--dock-glass-border); border-radius: 12px; background: color-mix(in srgb, var(--color-surface-container-low) 70%, transparent); font-size: 14px; transition: border-color .2s, background .2s, box-shadow .2s; }
.dockbar-search input::placeholder { color: var(--color-secondary); }
.dockbar-search input:focus { outline: none; border-color: rgb(99 102 241 / 48%); background: var(--color-surface-container-lowest); box-shadow: 0 0 0 2px rgb(99 102 241 / 7%), 0 2px 8px rgb(79 70 229 / 4%); }
.dockbar-search input::-webkit-search-cancel-button { display: none; }
.dockbar-search-actions { position: absolute; right: 8px; display: flex; align-items: center; gap: 6px; }
.dockbar-search-shortcut, .dockbar-launcher-footer kbd { border-radius: 4px; padding: 2px 6px; background: var(--color-surface-container); font-family: ui-monospace, monospace; font-size: 10px; line-height: 16px; color: var(--color-secondary); }
.dockbar-clear { display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 6px; color: var(--color-secondary); }
.dockbar-clear:hover { background: var(--color-surface-container); color: var(--color-primary); }
.dockbar-filter-row { display: flex; align-items: center; gap: 12px; margin-top: 14px; }
.dockbar-filters { display: flex; align-items: center; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; }
.dockbar-filters::-webkit-scrollbar { display: none; }
.dockbar-filters button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex-shrink: 0; padding: 6px 12px; border-radius: 8px; color: var(--color-on-surface-variant); font-size: 13px; line-height: 18px; transition: background .2s, color .2s; }
.dockbar-filters button:hover { background: var(--color-surface-container-low); }
.dockbar-filters button.is-active { background: rgb(99 102 241 / 10%); color: var(--color-primary); font-weight: 500; box-shadow: inset 0 0 0 1px rgb(99 102 241 / 12%); }
.dockbar-filters button:focus-visible { outline-offset: -2px; }
.dockbar-filter-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.dockbar-count { flex-shrink: 0; margin-left: auto; color: var(--color-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.dockbar-tool-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; min-height: 0; max-height: 300px; padding: 4px 20px 20px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.dockbar-tool { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 6px; padding: 12px 8px; border-radius: 16px; text-align: center; background: color-mix(in srgb, var(--color-surface-container-low) 65%, transparent); transition: transform .2s, background .2s, box-shadow .2s; }
.dockbar-tool:not(:disabled):hover, .dockbar-tool:focus-visible { background: var(--color-surface-container-lowest); box-shadow: 0 3px 12px rgb(15 23 42 / 6%); transform: translateY(-2px); }
.dockbar-tool:focus-visible { outline-offset: -2px; }
.dockbar-tool:disabled, .dockbar-shortcut:disabled { cursor: not-allowed; filter: grayscale(1); opacity: .5; transform: none; }
.dockbar-tool-icon { width: 44px; height: 44px; margin-bottom: 4px; }
.dockbar-tool-name { font-size: 13px; line-height: 18px; font-weight: 600; color: var(--color-on-surface); overflow-wrap: anywhere; }
.dockbar-tool-detail { font-size: 10px; line-height: 14px; color: var(--color-secondary); }
.dockbar-empty { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 28px 16px; color: var(--color-secondary); font-size: 13px; }
.dockbar-empty p { color: var(--color-on-surface); font-weight: 500; }
.dockbar-empty button { margin-top: 4px; padding: 6px 12px; border-radius: 8px; background: var(--color-surface-container-low); color: var(--color-primary); }
.dockbar-launcher-footer { display: flex; flex-shrink: 0; align-items: center; justify-content: flex-end; gap: 16px; padding: 10px 20px; border-top: 1px solid var(--dock-glass-border); background: color-mix(in srgb, var(--color-surface-container-low) 72%, transparent); color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.dockbar-launcher-footer button { white-space: nowrap; }
.dockbar-launcher-footer kbd { background: var(--color-surface-container-lowest); margin-right: 3px; }
.dockbar-bridge {
  position: absolute;
  bottom: -13px;
  left: calc(50% - 14px);
  width: 28px;
  height: 14px;
  clip-path: polygon(0 0, 100% 0, 50% 100%);
  background: var(--dock-glass-background);
  -webkit-backdrop-filter: var(--dock-glass-filter);
  backdrop-filter: var(--dock-glass-filter);
  pointer-events: none;
  z-index: 3;
}

.dockbar-bridge::before {
  content: '';
  position: absolute;
  top: -10px;
  left: 4px;
  width: 20px;
  height: 20px;
  transform: rotate(45deg);
  border-right: 1px solid var(--dock-glass-border);
  border-bottom: 1px solid var(--dock-glass-border);
}

:global(.dockbar-browse[data-side="top"] .dockbar-launcher-surface::before) {
  clip-path: polygon(0 0, 100% 0, 100% 100%, calc(50% + 14px) 100%, calc(50% + 14px) calc(100% - 2px), calc(50% - 14px) calc(100% - 2px), calc(50% - 14px) 100%, 0 100%);
}

:global(.dockbar-browse[data-side="top"] .dockbar-launcher-surface) {
  box-shadow: inset 0 1px 0 var(--color-surface-container-lowest);
}

:global(.dockbar-launcher[data-side="bottom"] .dockbar-bridge) { top: -13px; bottom: auto; transform: rotate(180deg); }
:global(.dockbar-browse[data-side="bottom"] .dockbar-launcher-surface::before) {
  clip-path: polygon(0 0, calc(50% - 14px) 0, calc(50% - 14px) 2px, calc(50% + 14px) 2px, calc(50% + 14px) 0, 100% 0, 100% 100%, 0 100%);
}

/* Sample the glass backdrop once, across both the panel and its pointer. */
@supports (clip-path: shape(from 0 0, line to 100% 0, line to 50% 100%, close)) {
  :global(.dockbar-browse) { isolation: isolate; }
  :global(.dockbar-browse::after) {
    content: '';
    position: absolute;
    inset: 0 0 -13px;
    z-index: -1;
    pointer-events: none;
    background: var(--dock-glass-background);
    -webkit-backdrop-filter: var(--dock-glass-filter);
    backdrop-filter: var(--dock-glass-filter);
    clip-path: shape(from 24px 0,
      line to calc(100% - 24px) 0,
      curve to 100% 24px with 100% 0,
      line to 100% calc(100% - 37px),
      curve to calc(100% - 24px) calc(100% - 13px) with 100% calc(100% - 13px),
      line to calc(50% + 14px) calc(100% - 13px),
      line to 50% 100%,
      line to calc(50% - 14px) calc(100% - 13px),
      line to 24px calc(100% - 13px),
      curve to 0 calc(100% - 37px) with 0 calc(100% - 13px),
      line to 0 24px,
      curve to 24px 0 with 0 0, close);
  }
  :global(.dockbar-browse .dockbar-launcher-surface) { background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse .dockbar-bridge) { background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse[data-side="bottom"]::after) { inset: -13px 0 0; transform: rotate(180deg); }
}

/* At 768px height the full Dock intersects the first Featured title row.
   Keep tablet/mobile width rules; only desktop density responds to height. */
@media (min-width: 1024px) and (max-height: 900px) {
  .dockbar { bottom: calc(10px + env(safe-area-inset-bottom, 0px)); }
  .dockbar-surface { padding-block: 6px; }
  .dockbar-shortcut-copy small, .dockbar-hint { display: none; }
}

@media (max-width: 1023px) {
  .dockbar-wide-only { display: none; }
  .dockbar-flank { justify-content: flex-start; gap: 20px; }
  .dockbar-flank-right { justify-content: flex-end; }
}

@media (max-width: 767px) {
  .dockbar-shortcut-copy { display: none; }
  .dockbar-flank { gap: 12px; }
  .dockbar-tool-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  :global(.dockbar-launcher.dockbar-browse .dockbar-tool-grid) { height: 240px; }
  .dockbar-count { display: none; }
}

@media (max-width: 479px) {
  .dockbar { inset-inline: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
  .dockbar-surface { gap: 12px; padding: 10px; border-radius: 22px; }
  .dockbar-flank { gap: 4px; }
  .dockbar-shortcut { padding: 4px; }
  .dockbar-toggle { width: 48px; height: 48px; border-radius: 14px; }
  .dockbar-hint { margin-top: var(--spacing-space-md); gap: 4px 8px; padding-inline: 10px; font-size: 10px; }
  .dockbar-hint > span[aria-hidden] { display: none; }
  .dockbar-launcher-header { padding: 16px 16px 10px; }
  .dockbar-search input { padding-right: 76px; }
  .dockbar-search-shortcut { display: none; }
  .dockbar-filters button { padding-inline: 10px; }
  .dockbar-tool-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 4px 16px 16px; }
  .dockbar-launcher-footer { padding-inline: 16px; font-size: 10px; gap: 8px; }
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .dockbar-surface, .dockbar-launcher-surface, .dockbar-bridge { background: rgb(255 255 255 / 95%); }
  :global(.dockbar-browse::after) { background: rgb(255 255 255 / 95%); }
  :global(.dockbar-browse .dockbar-bridge) { background: transparent; }
}

@media (prefers-reduced-transparency: reduce) {
  .dockbar-surface, .dockbar-launcher-surface, .dockbar-hint, .dockbar-bridge { background: #f8f9ff; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse::after) { background: #f8f9ff; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse .dockbar-bridge) { background: transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .dockbar *, .dockbar *::before, .dockbar *::after, :global(.dockbar-launcher *) { transition: none !important; animation: none !important; }
  .dockbar-shortcut, .dockbar-toggle, .dockbar-toggle:hover, .dockbar-toggle:focus-visible, .dockbar-toggle:active, .dockbar-center .dockbar-toggle:active, .dockbar-center .dockbar-toggle:hover:active, .dockbar-center[data-open="false"] .dockbar-toggle:focus-visible, .dockbar-center[data-open="false"] .dockbar-toggle:focus-visible:active, .dockbar-tool:hover, .dockbar-tool:focus-visible { transform: none; }
  .dockbar-center::before, .dockbar-center[data-open="false"]:hover::before, .dockbar-center[data-open="false"]:has(.dockbar-toggle:focus-visible)::before { transform: none; }
  :global(.dockbar-launcher[data-state="open"]) { animation: dockbar-fade-in 120ms ease-out both; }
  :global(.dockbar-launcher[data-state="closed"]) { animation: dockbar-fade-out 120ms ease-out both; }
}
</style>
