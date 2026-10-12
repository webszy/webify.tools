<script setup lang="ts">

import type { LocalizedTool } from '~/composables/useLocalizedTools'

const { localePath } = useLocaleRoute()
const { tp } = useI18n()

const props = defineProps<{ title: string, tools: LocalizedTool[], url?: string, description?: string, hint?: string, featured?: boolean }>()
const availableCount = computed(() => props.tools.filter(tool => tool.status === 'ready').length)
const comingCount = computed(() => props.tools.filter(tool => tool.status === 'coming').length)
</script>
<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-14">
    <div class="flex flex-wrap items-baseline justify-between gap-2 mb-5">
      <div>
        <div class="flex flex-wrap items-center gap-3">
          <h2 class="text-headline-lg font-semibold">
            <NuxtLink v-if="url" :to="localePath(url)" class="hover:text-primary transition-colors">{{ title }}</NuxtLink>
            <template v-else>{{ title }}</template>
          </h2>
          <template v-if="!featured">
            <span v-if="availableCount" class="tool-count">{{ tp('common.availableToolCount', availableCount) }}</span>
            <span v-if="comingCount" class="tool-count">{{ tp('common.comingToolCount', comingCount) }}</span>
          </template>
        </div>
        <p v-if="description" class="text-body-sm text-secondary mt-0.5">{{ description }}</p>
      </div>
      <span v-if="hint" class="text-body-sm text-secondary hidden sm:inline">{{ hint }}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4" :class="featured ? 'lg:grid-cols-4' : 'lg:grid-cols-3'">
      <ToolsCard v-for="tool in tools" :key="tool.url" v-bind="tool" />
      <slot />
    </div>
  </section>
</template>
