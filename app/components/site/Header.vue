<script setup lang="ts">
import { toolCategories } from '~/data/tool-categories'

const route = useRoute()
const { open } = useLoginModal()
const navigation = [
  { label: 'Terms', to: '/terms' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'About Us', to: '/#about' },
]
const toolMenuItems = [toolCategories.map(category => ({ label: category.name, to: `/${category.slug}` }))]
const mobileMenuItems = [...toolMenuItems, navigation]
const toolsActive = computed(() => route.path === '/' && route.hash !== '#about' || toolCategories.some(category =>
  route.path === `/${category.slug}` || route.path.startsWith(`/${category.slug}/`)))
</script>

<template>
  <header class="sticky top-0 w-full z-50 bg-surface-container-lowest border-b border-outline-variant/60">
    <div class="h-14 max-w-7xl mx-auto px-gutter-desktop flex items-center justify-between gap-3 md:grid md:grid-cols-[1fr_auto_1fr]">
      <NuxtLink class="flex items-center gap-2 justify-self-start shrink-0" to="/" aria-label="Webify.tools home">
        <div class="w-8 h-8 rounded-lg bg-primary-container/10 flex items-center justify-center">
          <UIcon class="shrink-0 text-[20px] text-primary" name="i-lucide-wrench" />
        </div>
        <span class="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">Webify<span class="text-primary-container">.tools</span></span>
      </NuxtLink>
      <nav aria-label="Main navigation" class="hidden md:flex items-center gap-space-xl h-full">
        <UDropdownMenu :items="toolMenuItems" :content="{ align: 'start' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
          <button type="button" class="inline-flex items-center gap-1 py-space-sm text-body-sm font-medium hover:text-primary" :class="toolsActive ? 'text-primary' : 'text-on-surface-variant'">
            Tools
            <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <NuxtLink v-for="item in navigation" :key="item.to" :to="item.to" class="text-body-sm font-medium py-space-sm hover:text-primary" :class="(item.to.includes('#') ? route.fullPath === item.to : route.path === item.to) ? 'text-primary' : 'text-on-surface-variant'">{{ item.label }}</NuxtLink>
      </nav>
      <div class="flex items-center gap-3 justify-self-end">
        <nav aria-label="Mobile navigation" class="md:hidden">
          <UDropdownMenu :items="mobileMenuItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
            <button type="button" class="inline-flex items-center gap-1 py-space-sm text-body-sm font-medium text-on-surface-variant hover:text-primary">
              Tools
              <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
            </button>
          </UDropdownMenu>
        </nav>
        <button type="button" class="shrink-0 text-body-sm font-medium text-on-surface-variant hover:text-primary py-space-sm" @click="open()">Sign in</button>
      </div>
    </div>
  </header>
</template>
