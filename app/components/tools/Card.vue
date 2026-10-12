<script setup lang="ts">

import type { Tool } from '~/data/tools'
import { formatPopularity } from '~/utils/format-popularity'
import { NuxtLink } from '#components'

defineOptions({ inheritAttrs: false })

const { localePath } = useLocaleRoute()
const { t } = useI18n()

const props = withDefaults(defineProps<{
  name: string
  url: string
  status?: Tool['status']
  description?: string
  icon?: string
  detail?: string
  badge?: string
  badgeTone?: Tool['badgeTone']
  tone?: Tool['tone']
  popularity?: Tool['popularity']
}>(), { icon: 'i-lucide-wrench', tone: 'neutral', popularity: null, status: 'ready', badge: '', description: '', detail: '', badgeTone: undefined })
const displayBadge = computed(() => props.status === 'coming' ? t('common.comingSoon') : props.badge)
const badgeClass = computed(() => props.status !== 'coming' && props.badgeTone ? `tool-badge-${props.badgeTone}` : '')
// Popularity data is not connected yet; every card uses the no-data placeholder.
const popularityDisplay = formatPopularity()
</script>
<template>
  <component :is="status === 'coming' ? 'div' : NuxtLink" :to="status === 'coming' ? undefined : localePath(url)" class="tool-card" :class="[displayBadge ? 'tool-card-featured' : '', `tool-tone-${tone}`, { 'tool-card-coming': status === 'coming' }]">
    <div>
      <div class="flex items-center justify-between mb-4">
        <span class="tool-icon">
          <UIcon :name="icon" class="size-5" />
        </span>
      </div>
      <h3>{{ name }}</h3>
      <p v-if="description">{{ description }}</p>
    </div>
    <div class="tool-detail">
      <span v-if="detail">{{ detail }}</span>
      <span class="tool-popularity" :aria-label="t('common.popularity', { value: popularityDisplay })">
        <span aria-hidden="true">🔥</span> {{ popularityDisplay }}
      </span>
    </div>
    <span v-if="displayBadge" class="tool-badge" :class="badgeClass">{{ displayBadge }}</span>
    <UIcon v-if="status !== 'coming'" name="i-lucide-chevron-right" class="tool-card-arrow" aria-hidden="true" />
  </component>
</template>

<style scoped>
.tool-card-coming {
  opacity: 0.7;
}

.tool-tone-emerald .tool-badge-privacy {
  background: #10b9811a;
  color: #059669;
}

.tool-tone-purple .tool-badge-privacy {
  background: #a855f71a;
  color: #9333ea;
}

.tool-badge-image {
  background: #3b82f61a;
  color: #2563eb;
}

.tool-badge-video {
  background: color-mix(in srgb, var(--color-primary-container) 10%, transparent);
  color: var(--color-primary-container);
}

.tool-card {
  position: relative;
  padding-right: 60px;
}

.tool-card-arrow {
  position: absolute;
  top: 50%;
  right: 20px;
  width: 24px;
  height: 24px;
  transform: translateY(-50%);
  color: #565e74;
  pointer-events: none;
}

.tool-card:hover .tool-card-arrow {
  color: #3525cd;
}

.tool-card-featured {
  --tool-action-width: 48px;
  padding-right: calc(36px + var(--tool-action-width));
}

.tool-card-featured .tool-badge {
  position: absolute;
  top: 20px;
  right: 20px;
  width: max-content;
  max-width: 7.5rem;
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.25;
}

.tool-detail {
  margin-right: -40px;
  align-items: flex-end;
  gap: 12px;
}

.tool-card-featured .tool-detail {
  margin-right: calc(-16px - var(--tool-action-width));
}

.tool-popularity {
  margin-left: auto;
  flex-shrink: 0;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
