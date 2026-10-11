<script setup lang="ts">
import { supportedLocales, type Locale } from '~/config/locales'
import { toolCategories } from '~/data/tool-categories'
import { localeCookieName, localeCookieOptions } from '~/utils/locale-cookie'

const route = useRoute()
const { open } = useLoginModal()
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
  { label: t('nav.terms'), to: localePath('/terms') },
  { label: t('nav.privacyPolicy'), to: localePath('/privacy') },
  { label: t('nav.aboutUs'), to: localePath('/#about') },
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
    <div class="h-14 max-w-7xl mx-auto px-gutter-desktop flex min-w-0 items-center justify-between gap-2 sm:gap-3 max-[359px]:gap-1 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      <NuxtLink class="flex min-w-0 items-center gap-2 justify-self-start" :to="localePath('/')" :aria-label="t('nav.homeAria')">
        <img src="/logo.png" srcset="/favicon.png 128w, /pwa-192x192.png 192w, /pwa-512x512.png 512w" sizes="32px" class="size-8 shrink-0 object-contain" width="32" height="32" alt="">
        <span class="min-w-0 truncate font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">Webify<span class="text-primary-container">.tools</span></span>
      </NuxtLink>
      <nav :aria-label="t('nav.mainNav')" class="hidden lg:flex items-center gap-space-xl h-full">
        <UDropdownMenu :items="toolMenuItems" :content="{ align: 'start' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
          <button type="button" class="inline-flex items-center gap-1 py-space-sm text-body-sm font-medium hover:text-primary" :class="toolsActive ? 'text-primary' : 'text-on-surface-variant'">
            {{ t('nav.tools') }}
            <UIcon name="i-lucide-chevron-down" class="size-4" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <NuxtLink v-for="item in navigation" :key="item.to" :to="item.to" class="text-body-sm font-medium py-space-sm hover:text-primary" :class="(item.to.includes('#') ? route.fullPath === item.to : route.path === item.to) ? 'text-primary' : 'text-on-surface-variant'">{{ item.label }}</NuxtLink>
      </nav>
      <div class="flex min-w-0 items-center gap-2 sm:gap-3 max-[359px]:gap-1 justify-self-end">
        <nav :aria-label="t('nav.mobileNav')" class="min-w-0 lg:hidden">
          <UDropdownMenu :items="mobileMenuItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl shadow-lg' }">
            <button type="button" class="inline-flex min-w-0 items-center gap-1 py-space-sm text-body-sm font-medium text-on-surface-variant hover:text-primary">
              <span class="truncate">{{ t('nav.tools') }}</span>
              <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0" aria-hidden="true" />
            </button>
          </UDropdownMenu>
        </nav>
        <UDropdownMenu :items="languageItems" :content="{ align: 'end' }" :modal="false" :ui="{ content: 'w-52 bg-white rounded-xl border border-outline-variant/60 shadow-sm' }">
          <button type="button" class="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-space-sm text-body-sm text-on-surface-variant hover:bg-surface-container-low" :aria-label="t('nav.languageCurrent', { name: currentLanguage.name })">
            <UIcon name="i-lucide-globe" class="size-4 shrink-0" aria-hidden="true" />
            <span class="hidden sm:inline truncate">{{ currentLanguage.name }}</span>
            <UIcon name="i-lucide-chevron-down" class="hidden size-4 sm:inline" aria-hidden="true" />
          </button>
        </UDropdownMenu>
        <button type="button" class="min-w-0 shrink truncate text-body-sm font-medium text-on-surface-variant hover:text-primary border border-outline-variant rounded-lg px-3 py-space-sm" @click="open()">{{ t('nav.signIn') }}</button>
      </div>
    </div>
  </header>
</template>
