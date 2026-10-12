<script setup lang="ts">
const { t } = useI18n()
usePageSeo({ title: () => `${t('legal.termsTitle')} | Webify.tools`, description: () => t('legal.termsDescription'), robots: 'noindex' })
</script>
<template><article class="card"><h1>{{ t('legal.termsHeading') }}</h1><p>{{ t('legal.unpublished') }}</p></article></template>
