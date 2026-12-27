<script setup lang="ts">
const { localePath } = useLocaleRoute()
const { t } = useI18n()

const props = defineProps<{
  title: string
  description: string
  categoryName: string
  categoryPath: string
}>()
const route = useRoute()
const { isAgentMode } = useAgentMode()
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: props.categoryName, path: localePath(props.categoryPath) },
  { name: props.title, path: localePath(route.path) },
])
</script>

<template>
  <div class="tool-page">
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="tool-page-breadcrumb">
      <NuxtLink :to="localePath(categoryPath)">{{ categoryName }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ title }}</span>
    </nav>
    <header class="tool-page-heading">
      <ToolsPageTitle><h1>{{ title }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ description }}</p>
    </header>
    <slot />
  </div>
</template>

<style scoped>
.tool-page { max-width: 960px; margin-inline: auto; }
.tool-page-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.tool-page-breadcrumb a { transition: color 180ms ease; }
.tool-page-breadcrumb a:hover { color: var(--color-primary); }
.tool-page-breadcrumb > .iconify { width: 13px; height: 13px; }
.tool-page-heading { margin-bottom: 28px; }
.tool-page-heading h1 { margin: 0 0 12px; font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.tool-page :deep(p) { margin: 0; color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.tool-page-heading p { font-size: 15px; }

/* Page chrome only. Pane grid, preview height, and the arrow stay in TransformToolLayout. */
.tool-page :deep(.tool-page-picker),
.tool-page :deep(.tool-page-picker .file-picker),
.tool-page :deep(.tool-page-stage) { height: 100%; min-width: 0; border-radius: inherit; }
/* Cover the surface border so the picker's existing hover, drag, and error borders remain visible. */
.tool-page :deep(.tool-page-picker .file-picker-well) { width: calc(100% + 2px); height: calc(100% + 2px); margin: -1px; border: 1px solid transparent; border-radius: inherit; background: transparent; box-shadow: none; padding: 28px 20px; backdrop-filter: none; -webkit-backdrop-filter: none; }
.tool-page :deep(.tool-page-picker .file-picker-primary) { font-size: 15px; }
.tool-page :deep(.tool-page-zoom) { display: block; width: 100%; height: 100%; padding: 18px; border: 0; background: transparent; cursor: zoom-in; }
.tool-page :deep(.tool-page-zoom .image-loader) { --color-background: var(--transform-preview-background); height: 100%; }
.tool-page :deep(.tool-page-zoom:focus-visible) { outline-offset: -5px; border-radius: inherit; }
.tool-page :deep(.tool-page-placeholder),
.tool-page :deep(.tool-page-file-mark) { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; width: 100%; height: 100%; padding: 24px; text-align: center; }
.tool-page :deep(.tool-page-placeholder-icon),
.tool-page :deep(.tool-page-file-mark .iconify) { width: 28px; height: 28px; color: color-mix(in srgb, var(--color-secondary) 40%, white); }
.tool-page :deep(.tool-page-placeholder p),
.tool-page :deep(.tool-page-file-mark p) { max-width: 220px; color: var(--color-secondary); font-size: 13px; line-height: 21px; }
.tool-page :deep(.tool-page-file-mark p) { font-weight: 600; letter-spacing: .04em; }

.tool-page :deep(.tool-page-file-row) { display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 36px; }
.tool-page :deep(.tool-page-file-row h3) { flex: 1 1 0%; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.tool-page :deep(.tool-page-file-meta) { color: var(--color-secondary); font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.tool-page :deep(.tool-page-file-meta > span) { margin-inline: 3px; }

.tool-page :deep(.tool-page-control-bar) { display: flex; align-items: center; gap: 28px; min-width: 0; min-height: 80px; padding: 16px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 17px; background: #fff; box-shadow: 0 1px 5px rgb(15 23 42 / 2%); }
.tool-page :deep(.tool-page-settings) { flex: 1; min-width: 0; margin: 0; padding: 0; border: 0; }
.tool-page :deep(.tool-page-settings:disabled) { opacity: .6; }
.tool-page :deep(.tool-page-note strong) { display: inline-flex; align-items: center; gap: 6px; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.tool-page :deep(.tool-page-note strong .iconify) { flex-shrink: 0; width: 15px; height: 15px; color: var(--color-secondary); }
.tool-page :deep(.tool-page-note p) { margin-top: 3px; font-size: 12px; line-height: 20px; }
.tool-page :deep(.tool-page-note p > span) { margin-inline: 3px; }
.tool-page :deep(.tool-page-actions) { display: flex; flex-wrap: wrap; align-items: center; flex-shrink: 0; gap: 4px; }
.tool-page :deep(.tool-page-button) { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; max-width: 100%; padding: 10px 16px; border: 1px solid transparent; border-radius: 10px; font-size: 13px; line-height: 20px; font-weight: 500; white-space: normal; overflow-wrap: anywhere; text-align: center; transition: background-color 180ms ease, color 180ms ease; }
.tool-page :deep(.tool-page-button > .iconify) { flex-shrink: 0; width: 16px; height: 16px; }
.tool-page :deep(.tool-page-button-primary) { color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.tool-page :deep(.tool-page-button-primary:hover:not(:disabled)) { background: var(--color-primary); }
.tool-page :deep(.tool-page-button-quiet) { color: var(--color-secondary); background: transparent; }
.tool-page :deep(.tool-page-button-quiet:hover) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.tool-page :deep(.tool-page-button:disabled) { opacity: .55; cursor: default; }
.tool-page :deep(.tool-page-file-action) { flex: 0 0 auto; }
.tool-page :deep(.tool-page-file-row .tool-page-file-action) { min-height: 36px; margin-right: -8px; padding: 6px 8px; font-size: 12px; }
.tool-page :deep(.tool-page-status) { margin-top: 12px; text-align: center; }
.tool-page :deep(.tool-page-error) { display: flex; align-items: center; justify-content: center; gap: 7px; margin-top: 12px; color: var(--color-error); font-size: 13px; text-align: center; }
.tool-page :deep(.tool-page-error .iconify) { flex-shrink: 0; width: 16px; height: 16px; }

.tool-page :deep(.tool-page-format) { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; min-width: 0; }
.tool-page :deep(.tool-page-format-label) { min-width: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; white-space: normal; overflow-wrap: anywhere; }
.tool-page :deep(.tool-page-segments) { display: inline-flex; flex-wrap: wrap; max-width: 100%; min-width: 0; padding: 3px; border: 1px solid var(--transform-preview-border); border-radius: 9px; background: var(--transform-preview-background); }
.tool-page :deep(.tool-page-segment) { position: relative; }
.tool-page :deep(.tool-page-segment input) { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.tool-page :deep(.tool-page-segment span) { display: block; min-width: 0; padding: 6px 10px; border-radius: 7px; color: var(--color-secondary); font-size: 13px; line-height: 20px; font-weight: 500; text-align: center; white-space: normal; overflow-wrap: anywhere; }
.tool-page :deep(.tool-page-segment input:checked + span) { color: var(--color-on-surface); background: white; box-shadow: 0 1px 3px rgb(15 23 42 / 6%); }
.tool-page :deep(.tool-page-segment input:focus-visible + span) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .tool-page :deep(.tool-page-settings:not(:disabled) .tool-page-segment:hover span) { color: var(--color-on-surface); }
}

.tool-page :deep(.tool-page-dimensions) { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; min-width: 0; }
.tool-page :deep(.tool-page-dimensions > .tool-page-dimension:nth-child(1)) { order: 1; }
.tool-page :deep(.tool-page-dimensions > .tool-page-dimension:nth-child(2)) { order: 3; }
.tool-page :deep(.tool-page-dimension) { display: flex; align-items: center; gap: 8px; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.tool-page :deep(.tool-page-dimension input) { width: 84px; height: 32px; padding: 5px 8px; border: 1px solid var(--transform-preview-border); border-radius: 7px; appearance: textfield; -moz-appearance: textfield; background: var(--transform-preview-background); color: var(--color-on-surface); font: inherit; font-size: 13px; line-height: 20px; font-weight: 400; text-align: center; font-variant-numeric: tabular-nums; }
.tool-page :deep(.tool-page-dimension input::-webkit-inner-spin-button),
.tool-page :deep(.tool-page-dimension input::-webkit-outer-spin-button) { margin: 0; -webkit-appearance: none; }
.tool-page :deep(.tool-page-dimension input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.tool-page :deep(.tool-page-lock) { display: inline-flex; align-items: center; order: 2; gap: 8px; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.tool-page :deep(.tool-page-lock input) { width: 16px; height: 16px; margin: 0; accent-color: var(--color-primary-container); }

@media (min-width: 768px) and (max-width: 959px) {
  .tool-page :deep(.tool-page-control-bar) { gap: 20px; }
}
@media (max-width: 767px) {
  .tool-page :deep(.tool-page-control-bar) { flex-direction: column; align-items: stretch; gap: 14px; padding: 16px; }
  .tool-page :deep(.tool-page-dimensions) { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .tool-page :deep(.tool-page-dimensions > .tool-page-dimension:nth-child(1)),
  .tool-page :deep(.tool-page-dimensions > .tool-page-dimension:nth-child(2)),
  .tool-page :deep(.tool-page-lock) { order: 0; }
  .tool-page :deep(.tool-page-lock) { grid-column: 1 / -1; }
  .tool-page :deep(.tool-page-dimension) { display: grid; grid-template-columns: auto minmax(0, 1fr); }
  .tool-page :deep(.tool-page-dimension input) { width: 100%; min-width: 0; }
  .tool-page :deep(.tool-page-actions) { gap: 8px; }
  .tool-page :deep(.tool-page-actions > .tool-page-button:first-child) { flex: 1; }
  .tool-page :deep(.tool-page-segment span) { padding-inline: 8px; }
}
@media (max-width: 639px) {
  .tool-page-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .tool-page-heading h1 { font-size: 34px; line-height: 1.15; }
  .tool-page-heading p { font-size: 14px; }
  .tool-page :deep(.tool-page-zoom) { padding: 14px; }
  .tool-page :deep(.tool-page-file-row) { gap: 8px; }
  .tool-page :deep(.tool-page-file-row .tool-page-file-action) { min-height: 44px; }
  .tool-page :deep(.tool-page-file-meta) { font-size: 11px; }
}
@media (prefers-reduced-motion: reduce) {
  .tool-page-breadcrumb a,
  .tool-page :deep(.tool-page-button) { transition: none; }
}
</style>
