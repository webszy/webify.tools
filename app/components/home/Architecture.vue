<script setup lang="ts">
const { localePath } = useLocaleRoute()
</script>
<template>
  <section id="about" class="w-full max-w-7xl mx-auto px-gutter-desktop mb-14">
    <div class="p-8 md:p-10 rounded-3xl bg-surface-container-lowest shadow-sm">
      <div class="max-w-2xl mb-10">
        <span class="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-primary mb-2 block">Architecture First</span>
        <h2 class="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">Your files stay yours.</h2>
        <p class="font-body-lg text-body-lg text-secondary mt-2">Every conversion, redaction, and compression routine runs strictly on your machine's hardware using modern browser standards.</p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-cpu"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">Local Processing</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">
            Files are processed directly inside your browser via WebAssembly, WebCodecs, and OffscreenCanvas. No uploads to external cloud servers, ever.
          </p>
        </div>
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-key-round"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">No Account Required</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">
            Open any tool and start immediately. No login walls, no passwords, no email collection, and no onboarding questionnaires.
          </p>
        </div>
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-gauge"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">Fast by Design</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">
            Zero network latency, no upload queues, and no payload caps. Operations execute at the full speed of your local device CPU.
          </p>
        </div>
      </div>
      <div class="mt-10 pt-6 flex flex-wrap items-center justify-between gap-4 text-secondary font-label-sm text-label-sm">
        <div class="flex flex-wrap items-center gap-6">
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-emerald-600" name="i-lucide-code-xml"/>
            <span>Open Source Core</span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-primary" name="i-lucide-box"/>
            <span>WebAssembly (Wasm)</span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-emerald-600" name="i-lucide-badge-check"/>
            <span>Privacy Audited</span>
          </div>
        </div>
        <NuxtLink class="inline-flex items-center gap-1 text-on-surface hover:text-primary font-body-sm text-body-sm font-medium transition-colors" :to="localePath('/privacy')">
          Read Privacy Architecture <UIcon class="shrink-0 text-[16px]" name="i-lucide-arrow-right"/>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
