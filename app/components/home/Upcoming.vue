<script setup lang="ts">
const { t } = useI18n()
const items = computed(() => [
  { icon: 'i-lucide-braces', name: t('home.upcoming.json'), badge: t('home.wip') },
  { icon: 'i-lucide-hash', name: t('home.upcoming.base64'), badge: t('home.wip') },
  { icon: 'i-lucide-palette', name: t('home.upcoming.palette'), badge: t('common.soon') },
  { icon: 'i-lucide-qr-code', name: t('home.upcoming.qr'), badge: t('common.soon') },
  { icon: 'i-lucide-file-code', name: t('home.upcoming.markdown'), badge: t('common.soon') },
  { icon: 'i-lucide-app-window', name: t('home.upcoming.favicon'), badge: t('common.soon') },
  { icon: 'i-lucide-file-code-2', name: t('home.upcoming.css'), badge: t('common.soon') },
  { icon: 'i-lucide-fingerprint', name: t('home.upcoming.uuid'), badge: t('common.soon') },
])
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
    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
      <div v-for="item in items" :key="item.name" class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between gap-2 min-w-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <UIcon class="shrink-0 text-[18px] text-secondary" :name="item.icon" />
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">{{ item.name }}</span>
        </div>
        <span class="shrink-0 px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">{{ item.badge }}</span>
      </div>
    </div>
  </section>
</template>
