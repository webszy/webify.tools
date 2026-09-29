<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-16">
    <div class="flex flex-col sm:flex-row items-start sm:items-baseline justify-between gap-2 mb-6">
      <div>
        <h2 class="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">Explore more utilities</h2>
        <p class="font-body-sm text-body-sm text-secondary mt-0.5">Upcoming and experimental client-side tools built for everyday productivity.</p>
      </div>
      <span class="font-label-sm text-label-sm text-outline">Coming next</span>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-braces"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">JSON Formatter</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Wip</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-hash"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">Base64 Encoder</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Wip</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-palette"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">Palette Extractor</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-qr-code"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">QR Generator</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-file-code"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">Markdown to HTML</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-app-window"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">Favicon Generator</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-file-code-2"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">CSS Minifier</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
      <div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between">
        <div class="flex items-center gap-2.5 truncate">
          <UIcon class="shrink-0 text-[18px] text-secondary" name="i-lucide-fingerprint"/>
          <span class="font-body-sm text-body-sm text-on-surface font-medium truncate">UUID Generator</span>
        </div>
        <span class="px-1.5 py-0.5 rounded font-label-sm text-[10px] bg-surface-container text-secondary">Soon</span>
      </div>
    </div>
  </section>
</template>
