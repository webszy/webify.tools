<script setup lang="ts">
import type { MetadataEntry } from '~/processing/document-metadata/types'

withDefaults(defineProps<{ entries: MetadataEntry[], removed?: boolean }>(), { removed: false })
const { t } = useI18n()
</script>

<template>
  <dl class="property-list">
    <div v-for="entry in entries" :key="entry.key" class="property-row">
      <dt>
        <strong>{{ t(`pages.documentMetadata.fields.${entry.label}`) }}</strong>
        <span v-if="entry.name" class="property-name">{{ entry.name }}</span>
        <span class="property-source">{{ entry.source }}</span>
      </dt>
      <dd>
        <span v-if="!removed" class="property-value" dir="auto">{{ entry.value || t('pages.documentMetadata.emptyValue') }}</span>
        <span class="property-support" :class="{ 'is-removed': removed }">
          <UIcon v-if="removed" name="i-lucide-check" aria-hidden="true" />
          {{ t(`pages.documentMetadata.${removed ? 'removed' : entry.removable ? 'supported' : 'retained'}`) }}
        </span>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.property-list { margin: 0; max-height: 520px; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
.property-row { display: grid; grid-template-columns: minmax(130px, .8fr) minmax(0, 1.7fr); gap: 12px 20px; padding: 16px 20px; }
.property-row + .property-row { border-top: 1px solid var(--color-outline-variant); }
dt, dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
dt { display: grid; align-content: start; gap: 3px; }
dt strong { color: var(--color-on-surface); font-size: 13px; font-weight: 600; }
.property-name { color: var(--color-secondary); font-size: 12px; }
.property-source { color: var(--color-secondary); font-size: 11px; font-family: monospace; }
dd { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.property-value { display: block; max-width: 100%; max-height: 160px; overflow: auto; font-size: 13px; line-height: 1.6; white-space: pre-wrap; }
.property-support { display: inline-flex; align-items: center; gap: 4px; color: var(--color-secondary); font-size: 11px; }
.is-removed { color: #276447; }
@media (max-width: 479px) { .property-row { grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 14px; } }
</style>
