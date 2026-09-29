<script setup lang="ts">

import type { Tool } from '~/data/tools'
import { formatPopularity } from '~/utils/format-popularity'

const { localePath } = useLocaleRoute()

withDefaults(defineProps<Pick<Tool, 'name' | 'url' | 'description' | 'icon' | 'detail' | 'badge' | 'tone' | 'popularity'>>(), { icon: 'i-lucide-wrench', tone: 'neutral', popularity: 0 })
</script>
<template>
  <NuxtLink :to="localePath(url)" class="tool-card" :class="[badge ? 'tool-card-featured' : '', `tool-tone-${tone}`]">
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
      <span class="tool-popularity" :aria-label="`Popularity: ${formatPopularity(popularity)}`">
        <span aria-hidden="true">🔥</span> {{ formatPopularity(popularity) }}
      </span>
    </div>
    <span v-if="badge" class="tool-badge" :class="{ 'tool-badge-private': badge === 'Privacy', 'tool-badge-video': badge === 'Video', 'tool-badge-image': badge === 'Image' }">{{ badge }}</span>
    <UIcon name="i-lucide-chevron-right" class="tool-card-arrow" aria-hidden="true" />
  </NuxtLink>
</template>

<style scoped>
.tool-tone-emerald .tool-badge-private {
  background: #10b9811a;
  color: #059669;
}

.tool-tone-purple .tool-badge-private {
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
  text-align: center;
  white-space: nowrap;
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
