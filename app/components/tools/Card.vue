<script setup lang="ts">

import type { Tool } from '~/data/tools'
import { formatPopularity } from '~/utils/format-popularity'
import { NuxtLink } from '#components'

defineOptions({ inheritAttrs: false })

const { localePath } = useLocaleRoute()
const { t, htmlLang } = useI18n()
const { data: stats } = useNuxtData<Record<string, number>>('tool-stats')

const props = withDefaults(defineProps<{
  id: Tool['id']
  name: string
  url: string
  status?: Tool['status']
  description?: string
  icon?: string
  detail?: string
  badge?: string
  badgeTone?: Tool['badgeTone']
  tone?: Tool['tone']
}>(), { icon: 'i-lucide-wrench', tone: 'neutral', status: 'ready', badge: '', description: '', detail: '', badgeTone: undefined })
const displayBadge = computed(() => props.status === 'coming' ? t('common.comingSoon') : props.badge)
const badgeClass = computed(() => props.status !== 'coming' && props.badgeTone ? `tool-badge-${props.badgeTone}` : '')
const openCount = computed(() => stats.value ? (stats.value[props.id] ?? 0) : null)
const popularityDisplay = computed(() => formatPopularity(openCount.value, t('common.popularityNew')))
const popularityLabel = computed(() => t('common.popularity', {
  value: openCount.value == null ? '—' : openCount.value.toLocaleString(htmlLang.value),
}))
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
      <span v-if="status === 'ready'" class="tool-popularity" :aria-label="popularityLabel" :title="popularityLabel">
        <span aria-hidden="true">🔥</span> {{ popularityDisplay }}
      </span>
    </div>
    <span v-if="displayBadge" class="tool-badge" :class="badgeClass">{{ displayBadge }}</span>
    <UIcon v-if="status !== 'coming'" name="i-lucide-chevron-right" class="tool-card-arrow" aria-hidden="true" />
  </component>
</template>
