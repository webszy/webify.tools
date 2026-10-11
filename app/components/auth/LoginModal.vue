<script setup lang="ts">
const { isOpen, returnTo } = useLoginModal()
const { t } = useI18n()
</script>
<template><UModal v-model:open="isOpen" :title="t('auth.welcomeTitle')" :description="t('auth.continue')"><template #body><AuthLoginPanel :destination="returnTo" /></template></UModal></template>
