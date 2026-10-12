<script setup lang="ts">
const { t } = useI18n()
usePageSeo({ title: () => `${t('legal.privacyTitle')} | Webify.tools`, description: () => t('legal.privacyDescription'), robots: 'noindex' })
</script>
<template><article class="card"><h1>{{ t('legal.privacyHeading') }}</h1><p>{{ t('legal.unpublished') }}</p></article></template>
