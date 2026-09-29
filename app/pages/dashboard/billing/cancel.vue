<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
useSeoMeta({ title: 'Checkout canceled' })
</script>
<template><section class="card"><h1>Checkout closed.</h1><p>If you completed a payment, check your billing history for its status.</p><UButton to="/dashboard/billing">Back to billing</UButton></section></template>
