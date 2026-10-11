<script setup lang="ts">
import { useAuth } from '@clerk/nuxt/composables'
import { UserButton } from '@clerk/nuxt/components'
const { isLoaded, isSignedIn } = useAuth()
const { open } = useLoginModal()
const { t } = useI18n()
</script>
<template><template v-if="isLoaded && isSignedIn"><NuxtLink to="/dashboard">{{ t('auth.dashboard') }}</NuxtLink><UserButton /></template><UButton v-else :disabled="!isLoaded" @click="open()">{{ t('nav.signIn') }}</UButton></template>
