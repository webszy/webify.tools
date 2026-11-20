<script setup lang="ts">
import { canOpenTool } from '~/data/tools'
import dockCenterIcon from '~/assets/images/dock-center.webp'
import type { LocalizedTool } from '~/composables/useLocalizedTools'
import type { HomeCategory } from '~/data/home-categories'
import { getDockGlassMap } from '~/utils/dock-glass-lens'
import { NuxtLink } from '#components'

interface DockGlassLens {
  width: number
  height: number
  scale: number
  tiles: { href: string, x: number, y: number, width: number, height: number }[]
}

const props = defineProps<{ items?: LocalizedTool[] }>()
const { t, tp, localePath } = useI18n()
const { localizedTools } = useLocalizedTools()
const { localizedHomeCategories } = useLocalizedHomeCategories()
const { recentToolUrls } = useRecentTools()
const source = computed(() => props.items ?? localizedTools.value)
const isOpen = ref(false)
const mode = ref<'browse' | 'search'>('browse')
const reducedMotion = ref(false)
const borderMotionAvailable = ref(false)
const pageVisible = ref(false)
// Nested, co-moving dashes form one 10%-long beam with a fading tail.
const borderBeam = [
  { length: 10, opacity: .08 },
  { length: 9, opacity: .08 },
  { length: 8, opacity: .09 },
  { length: 7, opacity: .10 },
  { length: 6, opacity: .11 },
  { length: 5, opacity: .12 },
  { length: 4, opacity: .13 },
  { length: 3, opacity: .14 },
  { length: 2, opacity: .15 },
  { length: 1, opacity: .75 },
]
const query = ref('')
const category = ref<'all' | HomeCategory>('all')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
const toolGrid = useTemplateRef<HTMLElement>('toolGrid')
const launcherButton = useTemplateRef<HTMLButtonElement>('launcherButton')
const dockSurface = useTemplateRef<HTMLElement>('dockSurface')
const lensId = `dock-glass-${useId()}`
const glassLens = shallowRef<DockGlassLens>()
const lensChannels = [
  { name: 'red', scale: 1.08, matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'green', scale: 1, matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'blue', scale: .92, matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
]
const panelTitle = computed(() => mode.value === 'search' ? t('dock.command') : t('dock.launcher'))
let previousFocus: HTMLElement | null = null
let motionPreference: MediaQueryList | undefined
let lensPreference: MediaQueryList | undefined
let lensObserver: ResizeObserver | undefined
let lensRevision = 0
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

function updateMotionPreference() {
  reducedMotion.value = motionPreference?.matches ?? false
}

function updatePageVisibility() {
  pageVisible.value = document.visibilityState === 'visible'
}

async function updateGlassLens() {
  const revision = ++lensRevision
  const surface = dockSurface.value
  if (!surface || lensPreference?.matches) {
    glassLens.value = undefined
    return
  }
  const { width, height } = surface.getBoundingClientRect()
  const shortSide = Math.min(width, height)
  const rim = Math.min(44, Math.max(4, Math.round(shortSide / 3.5)))
  const radius = parseFloat(getComputedStyle(surface).borderTopLeftRadius)
  if (!Number.isFinite(radius) || shortSide < 32 || shortSide <= Math.ceil(Math.max(radius, rim)) * 2) {
    glassLens.value = undefined
    return
  }
  try {
    const { tileSize, scale, tiles } = await getDockGlassMap(radius, rim)
    if (revision !== lensRevision) return
    const left = [0, tileSize, width - tileSize]
    const top = [0, tileSize, height - tileSize]
    const widths = [tileSize, width - 2 * tileSize, tileSize]
    const heights = [tileSize, height - 2 * tileSize, tileSize]
    glassLens.value = {
      width, height, scale,
      tiles: tiles.map(({ row, column, href }) => ({
        href, x: left[column]!, y: top[row]!, width: widths[column]!, height: heights[row]!,
      })),
    }
  } catch {
    if (revision === lensRevision) glassLens.value = undefined
  }
}

onMounted(() => {
  updatePageVisibility()
  document.addEventListener('visibilitychange', updatePageVisibility)
  borderMotionAvailable.value = typeof SVGRectElement !== 'undefined'
    && 'pathLength' in SVGRectElement.prototype
    && typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
    && CSS.supports('rx', '1px') && CSS.supports('animation', 'dock-border-travel 20s linear infinite')
  window.addEventListener('keydown', openWithShortcut)
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  updateMotionPreference()
  motionPreference.addEventListener('change', updateMotionPreference)
  if (dockSurface.value && typeof ResizeObserver !== 'undefined'
    && /\b(?:Chrome|HeadlessChrome|Chromium)\//.test(navigator.userAgent)
    && CSS.supports('backdrop-filter', `url(#${lensId})`)) {
    lensPreference = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)')
    lensPreference.addEventListener('change', updateGlassLens)
    lensObserver = new ResizeObserver(updateGlassLens)
    lensObserver.observe(dockSurface.value, { box: 'border-box' })
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', updatePageVisibility)
  window.removeEventListener('keydown', openWithShortcut)
  motionPreference?.removeEventListener('change', updateMotionPreference)
  lensPreference?.removeEventListener('change', updateGlassLens)
  lensObserver?.disconnect()
  lensRevision++
})
</script>

<template>
  <Teleport to="#teleports">
    <Transition name="webify-overlay" :duration="reducedMotion ? 120 : mode === 'browse' ? 240 : 220">
      <div v-if="isOpen" class="webify-overlay-backdrop" :class="{ 'webify-overlay-command': mode === 'search' }" aria-hidden="true" />
    </Transition>
    <div class="dockbar" :data-page-visible="pageVisible">
      <svg v-if="glassLens" class="dockbar-lens" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter :id="lensId" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" :width="glassLens.width" :height="glassLens.height">
            <feFlood flood-color="#808080" result="neutral" />
            <feImage
              v-for="(tile, index) in glassLens.tiles"
              :key="index"
              :href="tile.href"
              :x="tile.x" :y="tile.y" :width="tile.width" :height="tile.height"
              preserveAspectRatio="none"
              :result="`rim-${index}`"
            />
            <feMerge result="rim-map">
              <feMergeNode in="neutral" />
              <feMergeNode v-for="index in glassLens.tiles.length" :key="index" :in="`rim-${index - 1}`" />
            </feMerge>
            <template v-for="channel in lensChannels" :key="channel.name">
              <feDisplacementMap
                in="SourceGraphic" in2="rim-map"
                :scale="glassLens.scale * channel.scale"
                xChannelSelector="R" yChannelSelector="G"
                :result="`bent-${channel.name}`"
              />
              <feColorMatrix :in="`bent-${channel.name}`" type="matrix" :values="channel.matrix" :result="channel.name" />
            </template>
            <feBlend in="red" in2="green" mode="screen" result="red-green" />
            <feBlend in="red-green" in2="blue" mode="screen" />
          </filter>
        </defs>
      </svg>
      <nav ref="dockSurface" class="dockbar-surface" :style="glassLens && { '--dock-refraction': `url(#${lensId})` }" :aria-label="t('dock.recent')">
        <svg v-if="borderMotionAvailable" class="dockbar-border-light" aria-hidden="true" focusable="false">
          <rect
            v-for="(segment, index) in borderBeam"
            :key="index"
            class="dockbar-border-beam"
            x="1" y="1" pathLength="100"
            :stroke="index === borderBeam.length - 1 ? '#EDE9FE' : '#A78BFA'"
            :stroke-opacity="segment.opacity"
            :stroke-dasharray="`${segment.length} ${100 - segment.length}`"
            :style="{ '--beam-offset': `${segment.length - 10}px` }"
          />
        </svg>
        <div class="dockbar-flank">
          <component
            :is="canOpenTool(shortcut.tool) ? NuxtLink : 'button'"
            v-for="shortcut in shortcuts.filter(item => item.side === 'left')"
            :key="shortcut.url"
            :to="canOpenTool(shortcut.tool) ? localePath(shortcut.url) : undefined"
            :type="canOpenTool(shortcut.tool) ? undefined : 'button'"
            :disabled="!canOpenTool(shortcut.tool) || undefined"
            :aria-label="canOpenTool(shortcut.tool) ? shortcut.tool.name : t('dock.comingNamed', { name: shortcut.tool.name })"
            class="dockbar-shortcut"
            :class="{ 'dockbar-wide-only': shortcut.wideOnly }"
          >
            <span class="dockbar-icon" :data-category="shortcut.tool.category">
              <UIcon :name="shortcut.tool.icon || 'i-lucide-wrench'" class="size-4" aria-hidden="true" />
            </span>
            <span class="dockbar-shortcut-copy"><span>{{ shortcut.label }}</span><small>{{ shortcut.tool.uiPreview ? shortcut.tool.badge : shortcut.tool.status === 'coming' ? t('common.soon') : shortcut.hint }}</small></span>
          </component>
        </div>

        <div class="dockbar-center" :data-open="isOpen">
          <UPopover
            :open="isOpen"
            :modal="false"
            :content="{ side: 'top', align: 'center', sideOffset: 24, collisionPadding: 16, onOpenAutoFocus: focusSearch, onCloseAutoFocus: restoreFocus }"
            :ui="{ content: `dockbar-launcher ${mode === 'search' ? 'dockbar-command' : 'dockbar-browse'} bg-transparent rounded-3xl ring-0 shadow-none` }"
            @update:open="updatePopoverOpen"
          >
            <button ref="launcherButton" type="button" class="dockbar-toggle" :aria-label="t('dock.allTools')" aria-describedby="dockbar-tooltip" aria-keyshortcuts="Meta+K Control+K">
              <img :src="dockCenterIcon" class="dockbar-center-image" alt="" width="192" height="192" draggable="false">
              <span class="dockbar-toggle-label">{{ t('dock.allTools') }}</span>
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
                    :is="canOpenTool(tool) ? NuxtLink : 'button'"
                    v-for="tool in filteredTools"
                    :key="tool.url"
                    :to="canOpenTool(tool) ? localePath(tool.url) : undefined"
                    :type="canOpenTool(tool) ? undefined : 'button'"
                    :disabled="!canOpenTool(tool) || undefined"
                    class="dockbar-tool"
                    :title="tool.description"
                    @click="canOpenTool(tool) && (isOpen = false)"
                  >
                    <span class="dockbar-icon dockbar-tool-icon" :data-category="tool.category">
                      <UIcon :name="tool.icon || 'i-lucide-wrench'" class="size-5" aria-hidden="true" />
                    </span>
                    <span class="dockbar-tool-name">{{ tool.name }}</span>
                    <span class="dockbar-tool-detail">{{ tool.uiPreview ? tool.badge : tool.status === 'coming' ? t('common.soon') : tool.detail }}</span>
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
            :is="canOpenTool(shortcut.tool) ? NuxtLink : 'button'"
            v-for="shortcut in shortcuts.filter(item => item.side === 'right')"
            :key="shortcut.url"
            :to="canOpenTool(shortcut.tool) ? localePath(shortcut.url) : undefined"
            :type="canOpenTool(shortcut.tool) ? undefined : 'button'"
            :disabled="!canOpenTool(shortcut.tool) || undefined"
            :aria-label="canOpenTool(shortcut.tool) ? shortcut.tool.name : t('dock.comingNamed', { name: shortcut.tool.name })"
            class="dockbar-shortcut"
            :class="{ 'dockbar-wide-only': shortcut.wideOnly }"
          >
            <span class="dockbar-icon" :data-category="shortcut.tool.category">
              <UIcon :name="shortcut.tool.icon || 'i-lucide-wrench'" class="size-4" aria-hidden="true" />
            </span>
            <span class="dockbar-shortcut-copy"><span>{{ shortcut.label }}</span><small>{{ shortcut.tool.uiPreview ? shortcut.tool.badge : shortcut.tool.status === 'coming' ? t('common.soon') : shortcut.hint }}</small></span>
          </component>
        </div>
      </nav>
    </div>
  </Teleport>
</template>

<style scoped>
@property --dock-glass-opacity {
  syntax: "<number>";
  inherits: false;
  initial-value: .7;
}

@property --dock-glass-tint {
  syntax: "<color>";
  inherits: false;
  initial-value: #16161c;
}

/* The teleported panel keeps its light material; only the fixed Dock is dark. */
:global(.dockbar-launcher) {
  --dock-glass-background: #ffffff;
  --dock-glass-border: color-mix(in srgb, var(--color-outline-variant) 40%, var(--color-surface-container-lowest));
  --dock-glass-blur: 12px;
  --dock-glass-filter: blur(var(--dock-glass-blur)) saturate(100%);
  --dock-glass-inset-shadow: none;
}

.dockbar {
  --dock-radius: 26px;
  --dock-glass-rgb: 22 22 28;
  --dock-glass-sheen: radial-gradient(ellipse 74% 62% at 9% -12%, rgb(255 255 255 / 18%), transparent);
  --dock-glass-backdrop: blur(3px) saturate(145%) brightness(.64);
  --dock-glass-edge:
    inset 1.5px 1.5px 1px -1px rgb(255 255 255 / 53%),
    inset -1.5px -1.5px 1px -1px rgb(255 255 255 / 25%),
    inset 0 0 0 .5px rgb(255 255 255 / 13%),
    inset 0 8px 12px -10px rgb(255 255 255 / 48%),
    inset 0 -7px 12px -8px rgb(0 0 0 / 55%),
    0 0 0 .5px rgb(0 0 0 / 26%),
    0 12px 36px rgb(16 16 24 / 24%);
  --dock-border: rgb(255 255 255 / 14%);
  --dock-text: #f5f5f7;
  --dock-text-secondary: #b8b8c4;
  --dock-accent: #d5c5ff;
  --dock-item-background: rgb(213 197 255 / 10%);
  --dock-item-hover: rgb(255 255 255 / 8%);
  position: fixed;
  isolation: isolate;
  inset-inline: 24px;
  bottom: calc(var(--dock-bottom-offset) + env(safe-area-inset-bottom, 0px));
  z-index: var(--z-dock);
  width: max-content;
  max-width: min(1040px, calc(100vw - 48px));
  margin-inline: auto;
  color: var(--dock-text);
}

.dockbar-surface {
  --dock-glass-opacity: .7;
  --dock-glass-tint: rgb(var(--dock-glass-rgb) / var(--dock-glass-opacity));
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 18px;
  border: 1px solid var(--dock-border);
  border-radius: var(--dock-radius);
  background: var(--dock-glass-sheen), var(--dock-glass-tint);
  -webkit-backdrop-filter: var(--dock-glass-backdrop);
  backdrop-filter: var(--dock-glass-backdrop) var(--dock-refraction,);
  box-shadow: var(--dock-glass-edge);
  transition: --dock-glass-opacity 180ms ease;
}

@media (hover: hover) {
  .dockbar-surface:hover { --dock-glass-opacity: .67; }
}

.dockbar-lens { position: absolute; overflow: hidden; pointer-events: none; }

/* Pixel geometry follows the outer border without stretching a viewBox.
   pathLength normalizes both long edges and arcs to a single, constant-speed loop. */
.dockbar-border-light { display: none; position: absolute; inset: -1px; width: calc(100% + 2px); height: calc(100% + 2px); overflow: visible; pointer-events: none; z-index: 0; }
.dockbar-border-beam { width: calc(100% - 2px); height: calc(100% - 2px); rx: calc(var(--dock-radius) - 1px); fill: none; stroke-width: 2px; stroke-linecap: round; stroke-dashoffset: var(--beam-offset); }
.dockbar-surface > :not(.dockbar-border-light) { position: relative; z-index: 1; }
@media (prefers-reduced-motion: no-preference) {
  .dockbar-border-light { display: block; }
  .dockbar-border-beam { animation: dock-border-travel 20s linear infinite; }
  .dockbar[data-page-visible="false"] .dockbar-border-beam { animation-play-state: paused; }
}
@keyframes dock-border-travel {
  0% { stroke-dashoffset: var(--beam-offset); opacity: 0; }
  1%, 39% { opacity: 1; }
  /* Travel once in 8s, then stay invisible for the remaining 12s. */
  40%, 100% { stroke-dashoffset: calc(var(--beam-offset) - 100px); opacity: 0; }
}

.dockbar-flank { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dockbar-shortcut { display: flex; align-items: center; gap: 10px; min-width: 44px; min-height: 48px; padding: 6px; border-radius: 14px; transition: transform 180ms ease, background 180ms ease; }
.dockbar-shortcut:not(:disabled):hover { background: var(--dock-item-hover); }
.dockbar-shortcut:not(:disabled):active { transform: translateY(1px); background: rgb(255 255 255 / 12%); }
.dockbar-shortcut:focus-visible, .dockbar-toggle:focus-visible { outline: 2px solid var(--dock-accent); outline-offset: 3px; }
.dockbar-shortcut-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; max-width: 110px; white-space: nowrap; font-size: 13px; font-weight: 600; line-height: 18px; color: var(--dock-text); }
.dockbar-shortcut-copy > * { overflow: hidden; text-overflow: ellipsis; }
.dockbar-shortcut-copy small { font-size: 11px; font-weight: 400; line-height: 14px; color: var(--dock-text-secondary); }
/* Shared icon geometry; material for shortcuts is overridden inside the Dock only. */
.dockbar-icon { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 12px; background: var(--color-primary-fixed); color: var(--color-primary); }
.dockbar-shortcut .dockbar-icon { background: var(--dock-item-background); color: var(--dock-accent); }
.dockbar-center { position: relative; flex-shrink: 0; }
.dockbar-toggle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 80px; min-height: 66px; padding: 0 8px; border: 1px solid transparent; border-radius: 16px; background: var(--dock-item-background); color: var(--dock-text); cursor: pointer; transition: transform 180ms ease, background 180ms ease, border-color 180ms ease; }
.dockbar-center-image { display: block; width: 48px; height: 48px; object-fit: contain; pointer-events: none; user-select: none; }
.dockbar-toggle-label { font-size: 12px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.dockbar-toggle:hover { background: rgb(213 197 255 / 16%); }
.dockbar-toggle:active { transform: translateY(1px); }
.dockbar-center[data-open="true"] .dockbar-toggle { background: rgb(213 197 255 / 16%); border-color: var(--dock-accent); }
.dockbar-tooltip { position: absolute; bottom: calc(100% + 14px); left: 50%; z-index: 3; width: max-content; padding: 6px 10px; border: 1px solid var(--color-outline-variant); border-radius: 9px; background: white; box-shadow: 0 4px 12px rgb(15 23 42 / 8%); font-size: 11px; color: var(--color-on-surface-variant); transform: translateX(-50%); opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 160ms ease, visibility 160ms; }
.dockbar-center[data-open="false"]:has(.dockbar-toggle:focus-visible) .dockbar-tooltip { opacity: 1; visibility: visible; }
@media (hover: hover) and (pointer: fine) {
  .dockbar-center[data-open="false"]:hover .dockbar-tooltip { opacity: 1; visibility: visible; transition-delay: 300ms; }
}

:global(.dockbar-launcher) {
  --dock-glass-blur: 12px;
  isolation: isolate;
  z-index: var(--z-launcher);
  width: min(760px, calc(100vw - 32px));
  color: var(--color-on-surface);
  font-family: Geist, Inter, ui-sans-serif, system-ui, sans-serif;
  box-shadow: 0 24px 60px -12px color-mix(in srgb, var(--color-on-surface) 22%, transparent), 0 4px 16px -4px color-mix(in srgb, var(--color-on-surface) 12%, transparent);
  transform-origin: bottom center;
}

:global(.dockbar-browse[data-state="open"]) { animation: dockbar-browse-in 240ms cubic-bezier(.22, 1, .36, 1) both; }
:global(.dockbar-browse[data-state="closed"]) { animation: dockbar-browse-out 240ms cubic-bezier(.4, 0, .2, 1) both; pointer-events: none; }
:global([data-reka-popper-content-wrapper]:has(> .dockbar-command)) { position: fixed !important; top: 50% !important; left: 50% !important; transform: translate(-50%, -50%) !important; }
:global(.dockbar-command) { transform-origin: center; }
:global(.dockbar-command[data-state="open"]) { animation: dockbar-command-in 220ms cubic-bezier(.22, 1, .36, 1) both; }
:global(.dockbar-command[data-state="closed"]) { animation: dockbar-command-out 220ms cubic-bezier(.4, 0, .2, 1) both; pointer-events: none; }
:global(.dockbar-launcher.dockbar-browse .dockbar-tool-grid) { height: 300px; align-content: start; grid-auto-rows: max-content; }
:global(.dockbar-launcher.dockbar-command .dockbar-launcher-surface) { max-height: min(560px, calc(100dvh - 48px)); }
:global(.dockbar-launcher.dockbar-command .dockbar-tool-grid) { max-height: 380px; }
:global(.dockbar-command .dockbar-bridge) { display: none; }

@keyframes dockbar-browse-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes dockbar-browse-out { from { opacity: 1; transform: translateY(0) scale(1); } to { opacity: 0; transform: translateY(10px) scale(.98); } }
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
.dockbar-search input:focus { outline: none; border-color: var(--color-primary); background: var(--color-surface-container-lowest); box-shadow: 0 0 0 2px var(--color-primary-fixed); }
.dockbar-search input::-webkit-search-cancel-button { display: none; }
.dockbar-search-actions { position: absolute; right: 8px; display: flex; align-items: center; gap: 6px; }
.dockbar-search-shortcut, .dockbar-launcher-footer kbd { border-radius: 4px; padding: 2px 6px; background: var(--color-surface-container); font-family: ui-monospace, monospace; font-size: 10px; line-height: 16px; color: var(--color-secondary); }
.dockbar-clear { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 6px; color: var(--color-secondary); }
.dockbar-clear:hover { background: var(--color-surface-container); color: var(--color-primary); }
.dockbar-filter-row { display: flex; align-items: center; gap: 12px; margin-top: 14px; }
.dockbar-filters { display: flex; align-items: center; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; }
.dockbar-filters::-webkit-scrollbar { display: none; }
.dockbar-filters button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex-shrink: 0; min-height: 44px; padding: 6px 12px; border-radius: 8px; color: var(--color-on-surface-variant); font-size: 13px; line-height: 18px; transition: background .2s, color .2s; }
.dockbar-filters button:hover { background: var(--color-surface-container-low); }
.dockbar-filters button.is-active { background: var(--color-primary-fixed); color: var(--color-primary); font-weight: 500; box-shadow: inset 0 0 0 1px rgb(99 102 241 / 12%); }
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
.dockbar-empty button { margin-top: 4px; min-height: 44px; padding: 6px 12px; border-radius: 8px; background: var(--color-surface-container-low); color: var(--color-primary); }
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

/* Hide secondary copy before reducing the number of visible shortcuts. */
@media (max-width: 1279px), (max-height: 800px) {
  .dockbar-shortcut-copy small { display: none; }
  .dockbar-surface { gap: 12px; padding-inline: 14px; }
  .dockbar-flank { gap: 4px; }
}

@media (min-width: 1024px) {
  .dockbar { --dock-radius: 28px; max-width: min(1144px, calc(100vw - 48px)); }
  .dockbar-surface { gap: 24px; padding: 9px 22px; }
  .dockbar-flank { gap: 12px; }
  .dockbar-shortcut { min-height: 52px; padding: 8px; }
  .dockbar-shortcut .dockbar-icon { width: 40px; height: 40px; }
  .dockbar-shortcut-copy { max-width: 126px; }
  .dockbar-shortcut-copy > span { white-space: normal; overflow: visible; overflow-wrap: anywhere; }
  .dockbar-toggle { min-width: 88px; min-height: 74px; }
  .dockbar-center-image { width: 54px; height: 54px; }
}

@media (min-width: 1024px) and (max-width: 1279px), (min-width: 1024px) and (max-height: 800px) {
  .dockbar-surface { gap: 16px; padding-inline: 20px; }
  .dockbar-flank { gap: 8px; }
  .dockbar-shortcut { padding: 6px 7px; }
}

@media (min-width: 1024px) and (max-height: 800px) {
  .dockbar { --dock-bottom-offset: 16px; }
}

/* The taller bar keeps the first title row clear on 720px laptop screens. */
@media (min-width: 1024px) and (max-height: 740px) {
  .dockbar { --dock-bottom-offset: 10px; }
}

@media (max-width: 1023px) {
  .dockbar-wide-only { display: none; }
}

@media (max-width: 767px) {
  .dockbar-shortcut-copy { display: none; }
  .dockbar-flank { gap: 8px; }
  .dockbar-tool-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  :global(.dockbar-launcher.dockbar-browse .dockbar-tool-grid) { height: 240px; }
  .dockbar-count { display: none; }
}

@media (max-width: 479px) {
  .dockbar { --dock-radius: 24px; inset-inline: 12px; max-width: calc(100vw - 24px); }
  .dockbar-surface { gap: 8px; padding: 8px; }
  .dockbar-flank { gap: 4px; }
  .dockbar-shortcut { padding: 4px; min-height: 44px; }
  .dockbar-toggle { width: 84px; min-width: 84px; padding-inline: 2px; }
  .dockbar-center-image { width: 44px; height: 44px; }
  .dockbar-toggle-label { max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: center; }
  .dockbar-launcher-header { padding: 16px 16px 10px; }
  .dockbar-search input { padding-right: 76px; }
  .dockbar-search-shortcut { display: none; }
  .dockbar-filters button { padding-inline: 10px; }
  .dockbar-tool-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 4px 16px 16px; }
  .dockbar-launcher-footer { padding-inline: 16px; font-size: 10px; gap: 8px; }
}

@media (max-width: 359px) {
  .dockbar-surface { gap: 4px; }
  .dockbar-flank { gap: 2px; }
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .dockbar-surface { background: rgb(var(--dock-glass-rgb)); }
  .dockbar-launcher-surface, .dockbar-bridge { background: rgb(255 255 255 / 95%); }
  :global(.dockbar-browse::after) { background: rgb(255 255 255 / 95%); }
  :global(.dockbar-browse .dockbar-bridge) { background: transparent; }
}

@media (prefers-reduced-transparency: reduce) {
  .dockbar-launcher-surface, .dockbar-bridge { background: var(--color-background); -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse::after) { background: var(--color-background); -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(.dockbar-browse .dockbar-bridge) { background: transparent; }
}

@media (prefers-reduced-transparency: reduce), (forced-colors: active) {
  .dockbar-surface { background: rgb(var(--dock-glass-rgb)); -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; }
  .dockbar-border-light { display: none; }
}

@media (forced-colors: active) {
  .dockbar { --dock-border: CanvasText; --dock-text: CanvasText; --dock-text-secondary: CanvasText; --dock-accent: Highlight; }
  .dockbar-surface { background: Canvas; }
}

@media (prefers-reduced-motion: reduce) {
  .dockbar *, .dockbar *::before, .dockbar *::after, :global(.dockbar-launcher *) { transition: none !important; animation: none !important; }
  .dockbar-shortcut:active, .dockbar-toggle:active, .dockbar-tool:hover, .dockbar-tool:focus-visible { transform: none; }
  :global(.dockbar-launcher[data-state="open"]) { animation: dockbar-fade-in 120ms ease-out both; }
  :global(.dockbar-launcher[data-state="closed"]) { animation: dockbar-fade-out 120ms ease-out both; }
}
</style>
