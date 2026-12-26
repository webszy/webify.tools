<script setup lang="ts">
import { isSupportedLocale, supportedLocales } from '~/config/locales'

const { t, locale, switchLanguagePath } = useI18n()
const route = useRoute()
function changeLanguage(event: Event) {
  const select = event.currentTarget
  if (select instanceof HTMLSelectElement && isSupportedLocale(select.value)) {
    window.location.assign(switchLanguagePath(select.value))
  }
}
</script>

<template>
  <div class="agent-bar">
    <strong>{{ t('pages.compress.agentMode') }}</strong>
    <select :aria-label="t('nav.language')" @change="changeLanguage">
      <option v-for="language in supportedLocales" :key="language.code" :value="language.code" :lang="language.htmlLang" :selected="locale === language.code">
        {{ language.name }}
      </option>
    </select>
    <a :href="route.path">{{ t('pages.compress.normalMode') }}</a>
  </div>
</template>

<style scoped>
.agent-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; font-size: 14px; }
strong { margin-inline-end: auto; color: var(--color-primary); }
select, a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 10px; }
select { border: 1px solid var(--color-outline-variant); border-radius: 10px; }
</style>
