<script setup lang="ts">
import { homeUpcomingTools } from '~/data/home-upcoming.js'

const { t } = useI18n()
const items = computed(() => homeUpcomingTools.map(item => ({
  ...item,
  name: t(`home.upcoming.${item.id}`),
  badge: t(item.status === 'wip' ? 'home.wip' : 'common.soon'),
})))
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-16">
    <div class="flex flex-col sm:flex-row items-start sm:items-baseline justify-between gap-2 mb-6">
      <div class="min-w-0">
        <h2 class="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">{{ t('home.upcomingTitle') }}</h2>
        <p class="font-body-sm text-body-sm text-secondary mt-0.5">{{ t('home.upcomingBody') }}</p>
      </div>
      <span class="font-label-sm text-label-sm text-outline">{{ t('home.comingNext') }}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-3">
      <div v-for="item in items" :key="item.id" class="p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex items-center justify-between gap-2 min-w-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <UIcon class="shrink-0 text-[18px] text-secondary" :name="item.icon" />
          <span class="font-body-sm text-body-sm text-on-surface font-medium break-words">{{ item.name }}</span>
        </div>
        <span class="shrink-0 px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">{{ item.badge }}</span>
      </div>
    </div>
  </section>
</template>
