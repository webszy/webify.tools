<script setup lang="ts">
import { supportedLocales } from '~/config/locales'
import { toolCategories } from '~/data/tool-categories'

const route = useRoute()
const { open } = useLoginModal()
const { currentLanguage, locale, localePath, unprefixedPath, switchLanguagePath } = useLocaleRoute()
const languageItems = computed(() => [
  [{ label: 'Language', type: 'label' as const }],
  supportedLocales.map(item => ({
    label: item.name,
    icon: item.code === locale.value ? 'i-lucide-check' : undefined,
    to: switchLanguagePath(item.code),
  })),
])
const navigation = computed(() => [
  { label: 'Terms', to: localePath('/terms') },
  { label: 'Privacy Policy', to: localePath('/privacy') },
  { label: 'About Us', to: localePath('/#about') },
])
const toolMenuItems = computed(() => [
  [{ label: 'All Tools', to: localePath('/'), exact: true }],
  toolCategories.map(category => ({ label: category.name, to: localePath(`/${category.slug}`) })),
])
const mobileMenuItems = computed(() => [...toolMenuItems.value, navigation.value,
  [{ label: `Language · ${currentLanguage.value.name}`, children: languageItems.value }],
])
const toolsActive = computed(() => unprefixedPath.value === '/' && route.hash !== '#about' || toolCategories.some(category =>
  unprefixedPath.value === `/${category.slug}` || unprefixedPath.value.startsWith(`/${category.slug}/`)))
</script>

<template>
  <header class="sticky top-0 w-full z-50 bg-surface-container-lowest border-b border-outline-variant/60">
    <div class="h-14 max-w-7xl mx-auto px-gutter-desktop flex items-center justify-between gap-3 max-[359px]:gap-1 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      <NuxtLink class="flex items-center gap-2 justify-self-start shrink-0" :to="localePath('/')" aria-label="Webify.tools home">
        <img src="/logo.png" srcset="/favicon.png 128w, /pwa-192x192.png 192w, /pwa-512x512.png 512w" sizes="32px" class="size-8 shrink-0 object-contain" width="32" height="32" alt="">
        <span class="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">Webify<span class="text-primary-container">.tools</span></span>
      </NuxtLink>
      <nav aria-label="Main navigation" class="hidden lg:flex items-center gap-space-xl h-full">
        <UDropdownMenu :items="toolMenuItems" :content="{ align: 'start' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
          <button type="button" class="inline-flex items-center gap-1 py-space-sm text-body-sm font-medium hover:text-primary" :class="toolsActive ? 'text-primary' : 'text-on-surface-variant'">
            Tools
            <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <NuxtLink v-for="item in navigation" :key="item.to" :to="item.to" class="text-body-sm font-medium py-space-sm hover:text-primary" :class="(item.to.includes('#') ? route.fullPath === item.to : route.path === item.to) ? 'text-primary' : 'text-on-surface-variant'">{{ item.label }}</NuxtLink>
      </nav>
      <div class="flex items-center gap-3 max-[359px]:gap-1 justify-self-end">
        <nav aria-label="Mobile navigation" class="lg:hidden">
          <UDropdownMenu :items="mobileMenuItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
            <button type="button" class="inline-flex items-center gap-1 py-space-sm text-body-sm font-medium text-on-surface-variant hover:text-primary">
              Tools
              <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
            </button>
          </UDropdownMenu>
        </nav>
        <UDropdownMenu :items="languageItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl border border-outline-variant/60 shadow-sm' }">
          <button type="button" class="hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2 py-space-sm text-body-sm text-on-surface-variant hover:bg-surface-container-low" :aria-label="`Language: ${currentLanguage.name}`">
            <UIcon name="i-lucide-globe" class="size-4" aria-hidden="true" />
            {{ currentLanguage.name }}
            <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <button type="button" class="shrink-0 text-body-sm font-medium text-on-surface-variant hover:text-primary border border-outline-variant rounded-lg px-3 py-space-sm" @click="open()">Sign in</button>
      </div>
    </div>
  </header>
</template>
