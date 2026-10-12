<script setup lang="ts">
import { resolveSafeReturnTo } from '~/utils/safe-return-to'
const route = useRoute()
const destination = computed(() => resolveSafeReturnTo(route.query.returnTo))
const { t } = useI18n()
usePageSeo({ title: () => `${t('nav.signIn')} | Webify.tools`, description: () => t('auth.loginDescription'), robots: 'noindex, nofollow' })
</script>
<template><section class="auth-page"><h1>{{ t('auth.welcome') }}</h1><p>{{ t('auth.intro') }}</p><AuthLoginPanel :destination="destination" /></section></template>
