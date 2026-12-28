<script setup lang="ts">
import { supportedLocales, type Locale } from '~/config/locales'
import { toolCategories } from '~/data/tool-categories'
import { localeCookieName, localeCookieOptions } from '~/utils/locale-cookie'

const route = useRoute()
const { t } = useI18n()
const { currentLanguage, locale, localePath, unprefixedPath, switchLanguagePath } = useLocaleRoute()
const { localizedCategories } = useLocalizedCategories()
const localeCookie = useCookie<string | null>(localeCookieName, localeCookieOptions)
function rememberLocale(code: Locale) { localeCookie.value = code }
const languageItems = computed(() => [
  [{ label: t('nav.language'), type: 'label' as const }],
  supportedLocales.map(item => ({
    label: item.name,
    icon: item.code === locale.value ? 'i-lucide-check' : undefined,
    to: switchLanguagePath(item.code),
    onSelect: () => rememberLocale(item.code),
  })),
])
const navigation = computed(() => [
  { label: t('nav.about'), to: localePath('/about') },
  { label: t('nav.faq'), to: localePath('/faq') },
  { label: t('nav.privacy'), to: localePath('/privacy') },
  { label: t('nav.terms'), to: localePath('/terms') },
])
const toolMenuItems = computed(() => [
  [{ label: t('nav.allTools'), to: localePath('/'), exact: true }],
  localizedCategories.value.map(category => ({ label: category.name, to: localePath(`/${category.slug}`) })),
])
const mobileMenuItems = computed(() => [...toolMenuItems.value, navigation.value,
  [{ label: `${t('nav.language')} · ${currentLanguage.value.name}`, children: languageItems.value }],
])
const toolsActive = computed(() => unprefixedPath.value === '/' && route.hash !== '#about' || toolCategories.some(category =>
  unprefixedPath.value === `/${category.slug}` || unprefixedPath.value.startsWith(`/${category.slug}/`)))
</script>

<template>
  <header class="sticky top-0 w-full z-50 bg-surface-container-lowest border-b border-outline-variant/60">
    <div class="h-14 max-w-7xl mx-auto px-gutter max-[359px]:px-3 sm:px-gutter-desktop flex min-w-0 items-center justify-between gap-2 sm:gap-3 max-[359px]:gap-1 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      <NuxtLink class="flex min-w-0 items-center gap-2 justify-self-start" :to="localePath('/')" :aria-label="t('nav.homeAria')">
        <img src="/favicon.webp" class="size-8 shrink-0 object-contain" width="32" height="32" alt="">
        <span class="min-w-0 truncate font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">Webify<span class="text-primary-container">.tools</span></span>
      </NuxtLink>
      <nav :aria-label="t('nav.mainNav')" class="ml-auto flex items-center gap-1 sm:gap-3 lg:ml-0 lg:gap-space-lg xl:gap-space-xl h-full">
        <UDropdownMenu :items="toolMenuItems" :content="{ align: 'start' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg', item: 'items-center' }">
          <button type="button" class="hidden lg:inline-flex items-center gap-1 min-h-11 py-space-sm text-body-sm font-medium rounded-lg px-2 hover:bg-surface-container-low hover:text-primary" :class="toolsActive ? 'text-primary' : 'text-on-surface-variant'">
            {{ t('nav.tools') }}
            <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <UDropdownMenu :items="mobileMenuItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg', item: 'items-center' }">
          <button type="button" class="inline-flex lg:hidden items-center justify-center gap-1 min-w-11 min-h-11 py-space-sm text-body-sm font-medium text-on-surface-variant rounded-lg px-2 hover:bg-surface-container-low hover:text-primary">
            <UIcon name="i-lucide-menu" class="size-5 min-[420px]:hidden" aria-hidden="true" />
            <span class="sr-only min-[420px]:hidden">{{ t('nav.mobileNav') }}</span>
            <span class="max-[420px]:hidden">{{ t('nav.tools') }}</span>
            <UIcon name="i-lucide-chevron-down" class="size-4 max-[420px]:hidden" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <NuxtLink
          :to="localePath('/mcp')"
          class="inline-flex items-center text-body-sm font-medium min-h-11 py-space-sm rounded-lg px-2 hover:bg-surface-container-low hover:text-primary"
          :class="unprefixedPath === '/mcp' ? 'text-primary' : 'text-on-surface-variant'"
          :aria-current="unprefixedPath === '/mcp' ? 'page' : undefined"
        >MCP</NuxtLink>
        <NuxtLink v-for="item in navigation" :key="item.to" :to="item.to" class="hidden lg:inline-flex items-center text-body-sm font-medium min-h-11 py-space-sm rounded-lg px-2 hover:bg-surface-container-low hover:text-primary" :class="(item.to.includes('#') ? route.fullPath === item.to : route.path === item.to) ? 'text-primary' : 'text-on-surface-variant'">{{ item.label }}</NuxtLink>
      </nav>
      <div class="flex items-center justify-self-end">
        <UDropdownMenu :items="languageItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl border border-outline-variant/60 shadow-sm' }">
          <button type="button" class="inline-flex min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 min-h-11 py-space-sm text-body-sm text-on-surface-variant hover:bg-surface-container-low" :aria-label="t('nav.languageCurrent', { name: currentLanguage.name })">
            <UIcon name="i-lucide-globe" class="size-4 shrink-0" aria-hidden="true" />
            <span class="hidden sm:inline truncate">{{ currentLanguage.name }}</span>
            <UIcon name="i-lucide-chevron-down" class="hidden size-4 sm:inline" aria-hidden="true" />
          </button>
        </UDropdownMenu>
      </div>
    </div>
  </header>
</template>
