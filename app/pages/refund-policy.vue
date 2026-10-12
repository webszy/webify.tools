<script setup lang="ts">
const { t } = useI18n()
usePageSeo({ title: () => `${t('legal.refundTitle')} | Webify.tools`, description: () => t('legal.refundDescription'), robots: 'noindex' })
</script>
<template><article class="card"><h1>{{ t('legal.refundHeading') }}</h1><p>{{ t('legal.unpublished') }}</p></article></template>
