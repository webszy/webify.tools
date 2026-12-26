<script setup lang="ts">
import { codexSetup, mcpCopy, mcpEndpoint, mcpEnvironments } from '~/i18n/mcp'

const { locale, localePath, messages, t } = useI18n()
const { localizedTools } = useLocalizedTools()
const hero = computed(() => messages.value.mcp)
const copy = computed(() => mcpCopy[locale.value])
const exampleTool = computed(() => localizedTools.value.find(tool => tool.id === 'compress-image' && tool.status === 'ready' && tool.indexable))
const paths = computed(() => [
  { title: copy.value.efficiency.traditional, steps: copy.value.efficiency.manual },
  { title: 'Webify MCP', steps: copy.value.efficiency.guided },
])
const principleIcons = ['i-lucide-monitor', 'i-lucide-cloud-off', 'i-lucide-key-round', 'i-lucide-list-checks']

usePageSeo({
  title: () => hero.value.seoTitle,
  description: () => hero.value.seoDescription,
})
</script>

<template>
  <article class="mcp-page">
    <header class="mcp-hero">
      <div>
        <div class="intro-label">
          <span class="kicker">Webify MCP</span>
          <UBadge class="status" color="neutral" variant="subtle">{{ hero.status }}</UBadge>
        </div>
        <h1>{{ hero.title }}</h1>
        <p class="tagline">{{ hero.tagline }}</p>
        <p class="lead">{{ hero.lead }}</p>
        <div class="hero-links">
          <UButton to="#how-it-works" external size="xl" trailing-icon="i-lucide-arrow-down">{{ hero.how }}</UButton>
          <UButton :to="localePath('/')" color="neutral" variant="outline" size="xl" trailing-icon="i-lucide-arrow-right">{{ hero.explore }}</UButton>
        </div>
      </div>
      <div class="illustration" aria-hidden="true">
        <svg viewBox="0 0 560 360" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M54 82H88Q108 82 108 102V118Q108 138 128 138H154M70 282H94Q114 282 114 262V242Q114 222 134 222H154M490 76H466Q446 76 446 96V114Q446 134 426 134H406M506 278H472Q452 278 452 258V238Q452 218 432 218H406" stroke-dasharray="4 6" stroke-linecap="round" />
          <g fill="var(--color-primary)" stroke="white">
            <circle cx="108" cy="112" r="5" /><circle cx="114" cy="250" r="5" />
            <circle cx="446" cy="107" r="5" /><circle cx="452" cy="247" r="5" />
          </g>
        </svg>
        <div class="browser-window">
          <div class="browser-bar">
            <i /><i /><i />
            <span><UIcon name="i-lucide-lock-keyhole" />webify.tools</span>
          </div>
          <img src="/pwa-192x192.png" alt="" width="192" height="192">
          <UIcon class="pointer" name="i-lucide-mouse-pointer-2" mode="svg" />
        </div>
        <span class="node bot"><UIcon name="i-lucide-bot" /></span>
        <span class="node recipe"><UIcon name="i-lucide-file-code-2" /></span>
        <span class="node image"><UIcon name="i-lucide-image" /></span>
        <span class="node shield"><UIcon name="i-lucide-shield-check" /></span>
      </div>
    </header>

    <ContentPageCard size="wide">
      <section class="interfaces">
        <h2>{{ copy.interfaces.title }}</h2>
        <div class="entrances">
          <div>
            <span class="tool-icon"><UIcon name="i-lucide-user-round" aria-hidden="true" /></span>
            <h3>{{ copy.interfaces.human }}</h3>
            <p>{{ copy.interfaces.humanBody }}</p>
          </div>
          <div>
            <span class="tool-icon"><UIcon name="i-lucide-bot" aria-hidden="true" /></span>
            <h3>{{ copy.interfaces.agent }}</h3>
            <p>{{ copy.interfaces.agentBody }}</p>
          </div>
        </div>
        <div class="join" aria-hidden="true" />
        <ol class="shared-path">
          <li><UIcon name="i-lucide-panels-top-left" aria-hidden="true" />{{ copy.interfaces.shared }}</li>
          <li><UIcon name="i-lucide-cpu" aria-hidden="true" />{{ copy.interfaces.processing }}</li>
          <li><UIcon name="i-lucide-file-check-2" aria-hidden="true" />{{ copy.interfaces.result }}</li>
        </ol>
      </section>

      <section id="how-it-works" class="workflow" tabindex="-1">
        <h2>{{ copy.workflow.title }}</h2>
        <p>{{ copy.workflow.plan }}</p>
        <div class="mcp-setup">
          <p>Streamable HTTP · <code>{{ mcpEndpoint }}</code></p>
          <pre><code>{{ codexSetup.join('\n') }}</code></pre>
        </div>
        <p>{{ copy.workflow.setup }}</p>
        <ol class="steps">
          <li v-for="(step, index) in copy.workflow.steps" :key="step.title">
            <span aria-hidden="true">0{{ index + 1 }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.body }}</p>
          </li>
        </ol>
      </section>

      <section class="split">
        <div>
          <p class="kicker">{{ copy.efficiency.kicker }}</p>
          <h2>{{ copy.efficiency.title }}</h2>
          <p>{{ copy.efficiency.body }}</p>
        </div>
        <div class="comparison">
          <div v-for="path in paths" :key="path.title">
            <h3>{{ path.title }}</h3>
            <ol>
              <li v-for="step in path.steps" :key="step">{{ step }}</li>
            </ol>
          </div>
        </div>
      </section>

      <section class="split privacy">
        <div>
          <p class="kicker">{{ copy.privacy.kicker }}</p>
          <h2>{{ copy.privacy.title }}</h2>
          <p>{{ copy.privacy.body }}</p>
        </div>
        <ul>
          <li v-for="(principle, index) in copy.privacy.principles" :key="principle">
            <UIcon :name="principleIcons[index]" aria-hidden="true" />
            {{ principle }}
          </li>
        </ul>
      </section>

      <section class="split security">
        <div>
          <h2>{{ copy.security.title }}</h2>
          <NuxtLink class="text-link" :to="localePath('/privacy')">
            {{ t('nav.privacyPolicy') }} <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
          </NuxtLink>
        </div>
        <ul>
          <li v-for="boundary in copy.security.boundaries" :key="boundary">{{ boundary }}</li>
        </ul>
      </section>

      <section class="split example">
        <div>
          <h2>{{ copy.example.title }}</h2>
          <blockquote>{{ copy.example.prompt }}</blockquote>
          <p>{{ copy.example.note }}</p>
          <NuxtLink v-if="exampleTool" class="text-link" :to="localePath(exampleTool.url)">
            {{ exampleTool.name }} <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
          </NuxtLink>
        </div>
        <ol>
          <li v-for="step in copy.example.steps" :key="step">{{ step }}</li>
        </ol>
      </section>

      <section class="split compatibility">
        <div>
          <h2>{{ copy.compatibility.title }}</h2>
          <p>{{ copy.compatibility.body }}</p>
        </div>
        <ul>
          <li v-for="project in mcpEnvironments" :key="project.url">
            <a :href="project.url" target="_blank" rel="noopener noreferrer">
              <span>{{ project.name }}<span class="sr-only"> {{ t('legal.newTab') }}</span></span>
              <span class="pending">{{ project.testedWithHost ? copy.compatibility.tested : copy.compatibility.pending }}</span>
              <UIcon name="i-lucide-arrow-up-right" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </section>

      <section class="split faq">
        <h2>{{ copy.faqTitle }}</h2>
        <div>
          <details v-for="item in copy.faq" :key="item.question">
            <summary>{{ item.question }}<UIcon name="i-lucide-chevron-down" aria-hidden="true" /></summary>
            <p>{{ item.answer }}</p>
          </details>
        </div>
      </section>
    </ContentPageCard>

    <section class="closing">
      <h2>{{ copy.closing.title }}</h2>
      <p>{{ copy.closing.body }}</p>
      <UButton :to="localePath('/')" size="xl" trailing-icon="i-lucide-arrow-right">{{ hero.explore }}</UButton>
    </section>
  </article>
</template>

<style scoped>
.mcp-page {
  --section-gap: clamp(3.25rem, 6.2vw, 5.25rem);
  --rule: 1px solid var(--color-outline-variant);
  width: min(100%, var(--content-page-wide, 73.75rem));
  margin-inline: auto;
  font-size: 1rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
h1, h2, h3 { line-height: 1.18; font-weight: 650; text-wrap: balance; }
h1 { font-size: clamp(2.35rem, 4.7vw, 4.125rem); letter-spacing: -.035em; font-weight: 700; }
h1:is(:lang(zh), :lang(ja)) { font-size: clamp(2.1rem, 4vw, 3.5rem); word-break: keep-all; text-wrap: wrap; }
h2 { font-size: clamp(1.65rem, 2.6vw, 2.25rem); letter-spacing: -.025em; }
h3 { font-size: 1.18rem; letter-spacing: -.02em; }
p, .security ul, .example ol { color: var(--color-secondary); }
h2 + p { margin-top: 1rem; }
h3 + p { margin-top: .6rem; font-size: .96rem; }
.mcp-page :is(ol, ul) { padding: 0; }
.mcp-page :is(section, header) > * { min-width: 0; }
.kicker { color: var(--color-primary); font-size: .94rem; font-weight: 650; }
.kicker + h2 { margin-top: .6rem; }
.mcp-hero, .split { display: grid; align-items: center; gap: 2rem; }
.mcp-hero {
  grid-template-columns: 1.1fr 1fr;
  padding: 2rem clamp(0rem, 2vw, 2rem) var(--section-gap);
}
.intro-label, .hero-links { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
.intro-label { margin-bottom: 1rem; }
.intro-label .kicker { font-size: 1.0625rem; letter-spacing: -.02em; }
.status { background: var(--color-surface-container-lowest); color: var(--color-secondary); gap: .42rem; padding: .2rem .65rem; border-radius: 999px; }
.status::before { content: ''; width: .45rem; height: .45rem; background: #e99919; border-radius: 50%; }
.tagline { margin-top: .5rem; font-size: clamp(1.25rem, 2vw, 1.72rem); color: var(--color-primary); line-height: 1.32; font-weight: 550; letter-spacing: -.028em; text-wrap: balance; }
.lead { margin-top: 1.3rem; max-width: 34rem; font-size: 1.0625rem; text-wrap: pretty; }
.lead:is(:lang(zh), :lang(ja)) { text-wrap: balance; }
.hero-links { margin-top: 1.8rem; }
.hero-links a, .closing a { max-width: 100%; padding-inline: 1.3rem; white-space: normal; text-align: center; }

.illustration {
  position: relative;
  container-type: inline-size;
  isolation: isolate;
  width: 100%;
  aspect-ratio: 14 / 9;
  background: radial-gradient(ellipse, var(--color-primary-fixed) 15%, transparent 71%);
}
.illustration::before {
  content: '';
  position: absolute;
  inset: -12% -4%;
  background: radial-gradient(var(--color-primary-fixed-dim) 1px, transparent 1.2px) center / 3.5cqw 3.5cqw;
  mask-image: radial-gradient(ellipse, black 25%, transparent 73%);
}
.illustration > svg { width: 100%; color: #ae9aec; }
.browser-window, .node {
  position: absolute;
  display: grid;
  place-items: center;
  background: var(--color-surface-container-lowest);
  border: 1px solid color-mix(in srgb, var(--color-primary) 15%, white);
  box-shadow: 0 .5cqw 1cqw #3514800a, 0 2.5cqw 5cqw -1cqw #35148024;
}
.browser-window {
  inset: 20% 24%;
  grid-template-rows: 20% 1fr;
  border-radius: 3.5cqw;
  box-shadow: 0 0 0 1cqw #ffffff94, 0 0 0 1.2cqw #5d2de617, 0 4cqw 8cqw -2cqw #35148033;
}
.browser-bar {
  display: flex;
  align-items: center;
  gap: 1cqw;
  align-self: stretch;
  width: 100%;
  padding-inline: 2.4cqw;
  border-bottom: var(--rule);
}
.browser-bar i { background: var(--color-secondary-fixed-dim); width: 1.35cqw; height: 1.35cqw; border-radius: 50%; }
.browser-bar > span { width: 58%; margin-left: 6%; padding: .5cqw; display: flex; align-items: center; justify-content: center; gap: .8cqw; color: var(--color-secondary); background: var(--color-surface-container-low); border-radius: 1cqw; font-size: 2cqw; font-weight: 500; }
.browser-window img { width: 21cqw; }
.pointer { position: absolute; bottom: 5%; right: 20%; font-size: 9cqw; color: white; filter: drop-shadow(0 .6cqw .7cqw #35148040); }
.pointer :deep(path) { fill: var(--color-primary); stroke-width: 1.5; }
.node { width: 13%; aspect-ratio: 1; border-radius: 3.5cqw; font-size: 6.5cqw; }
.bot { top: 11%; left: 2%; color: var(--color-primary); transform: rotate(-8deg); width: 15%; font-size: 8.5cqw; }
.recipe { left: 5%; bottom: 10%; color: #386ce4; transform: rotate(6deg); }
.image { top: 10%; right: 5%; color: #8451dd; transform: rotate(9deg); }
.shield { right: 2%; bottom: 12%; color: #078866; transform: rotate(-6deg); }

.interfaces, .workflow, .closing { text-align: center; }
.entrances, .steps { display: grid; margin-top: 2.25rem; }
.entrances { grid-template-columns: 1fr 1fr; }
.entrances > div { padding-inline: 1.25rem; }
.entrances p { max-width: 24rem; margin-inline: auto; text-wrap: pretty; }
.tool-icon { margin: 0 auto .9rem; width: 2.75rem; height: 2.75rem; border-radius: .85rem; font-size: 1.45rem; }
.entrances > :first-child .tool-icon { background: #eaf3ff; color: #356bce; }
.join { width: 50%; height: 2rem; margin: 1rem auto 1.5rem; border: 2px solid var(--color-primary-fixed-dim); border-top: 0; border-radius: 0 0 1rem 1rem; }
.join::after { content: ''; display: block; width: 2px; height: 1.5rem; margin-inline: auto; position: relative; top: 100%; background: var(--color-primary-fixed-dim); }
.shared-path, .shared-path li, .privacy li, .text-link, summary { display: flex; align-items: center; gap: .75rem; }
.mcp-page .shared-path {
  width: fit-content;
  margin-inline: auto;
  border-radius: 1rem;
  background: var(--color-surface-container-low);
  padding: 1rem clamp(1rem, 3vw, 2rem);
  font-size: .95rem;
  font-weight: 550;
}
.shared-path span, .privacy li span { color: var(--color-primary); font-size: 1.3rem; flex-shrink: 0; }
.shared-path li + li::before, .comparison li + li::before {
  content: '';
  flex-shrink: 0;
  width: .45rem;
  height: .45rem;
  border: solid var(--color-outline);
  border-width: 1.5px 1.5px 0 0;
  transform: rotate(45deg);
  margin-inline: .5rem;
}
section + section { margin-top: var(--section-gap); padding-top: var(--section-gap); border-top: var(--rule); }
.workflow { scroll-margin-top: 1rem; }
.workflow:focus { outline: none; }
.mcp-setup { overflow-wrap: anywhere; max-width: 42rem; margin: 1.25rem auto; padding: 1rem 1.25rem; text-align: left; background: var(--color-surface-container-low); border-radius: 1rem; font-size: .9rem; }
.mcp-setup pre { margin-top: .6rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.workflow > p { max-width: 42rem; margin-inline: auto; text-wrap: balance; }
.steps { grid-template-columns: repeat(4, 1fr); gap: 2rem; text-align: left; }
.steps span { display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem; color: var(--color-primary); font: 550 1rem/1.5 ui-monospace, monospace; }
.steps li:not(:last-child) span::after { content: ''; height: 1px; flex: 1; background: var(--color-primary-fixed-dim); }
.split { grid-template-columns: 2fr 3fr; column-gap: clamp(2rem, 6vw, 6rem); }
.comparison > div { padding: 1.35rem; border: var(--rule); border-radius: 1rem; }
.comparison > :last-child { margin-top: .8rem; border-color: var(--color-primary-fixed-dim); background: color-mix(in srgb, var(--color-primary-fixed) 55%, white); }
.comparison > :last-child h3 { color: var(--color-primary); }
.comparison h3 { font-size: 1rem; }
.comparison ol, .comparison li { display: flex; align-items: center; }
.comparison ol { margin-top: .85rem; font-size: .875rem; color: var(--color-secondary); line-height: 1.4; }
.comparison li + li::before { margin-inline: .85rem; }
.privacy { grid-template-columns: 1.2fr 1fr; }
.privacy li { padding-block: .65rem; font-weight: 550; }
.security, .example, .faq { align-items: start; }
.text-link { width: fit-content; color: var(--color-primary); min-height: 44px; margin-top: .8rem; font-weight: 550; }
.text-link:hover { text-decoration: underline; text-underline-offset: .2em; }
.security li, .example li { padding-left: 1.6rem; position: relative; }
.security li::before { content: ''; position: absolute; left: .4rem; top: .64rem; width: .4rem; height: .4rem; border-radius: 50%; background: var(--color-primary-fixed-dim); }
.security li + li, .example li + li { margin-top: 1rem; }
blockquote { margin-block: 1.5rem 1rem; padding: 1.25rem; border-radius: 1.25rem 1.25rem 1.25rem .25rem; background: var(--color-primary-fixed); color: var(--color-on-primary-fixed); font-size: 1.18rem; font-weight: 550; line-height: 1.5; }
.example p { font-size: .91rem; }
.example li { padding-left: 2.6rem; }
.example li::before { content: counter(list-item); position: absolute; left: 0; width: 1.7rem; background: var(--color-surface-container); color: var(--color-on-surface); border-radius: 50%; text-align: center; font-size: .82rem; font-weight: 600; line-height: 1.7rem; }
.compatibility li, details { border-bottom: var(--rule); }
.compatibility li:first-child, details:first-child { border-top: var(--rule); }
.compatibility a { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; align-items: center; gap: .75rem; }
.pending { color: var(--color-secondary); font-size: .82rem; font-weight: 450; }
.compatibility a, summary { padding-block: 1.2rem; font-weight: 550; line-height: 1.45; cursor: pointer; }
.compatibility a:hover, summary:hover, details[open] summary { color: var(--color-primary); }
summary { justify-content: space-between; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary span { flex-shrink: 0; }
details[open] summary span { transform: rotate(180deg); }
details p { padding-bottom: 1.25rem; }
.closing { margin: var(--section-gap) auto 0; max-width: 48rem; }
.closing a { margin-top: 1.5rem; }

@media (max-width: 959px) {
  .mcp-hero { padding-inline: .75rem; gap: 1rem; }
  .lead { font-size: 1rem; }
  .hero-links a { padding-inline: 1rem; }
  .steps { grid-template-columns: 1fr 1fr; }
  .split { grid-template-columns: 1fr; gap: 1.5rem; }
  .privacy ul { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem 1rem; }
  .shared-path li { flex-direction: column; flex: 1; }
  .mcp-page .shared-path { width: 100%; }
  .shared-path li + li::before { display: none; }
}
@media (max-width: 799px) {
  .mcp-hero { grid-template-columns: 1fr; text-align: center; padding-top: 0; padding-bottom: 2rem; }
  .intro-label, .hero-links { justify-content: center; }
  .lead, .illustration { margin-inline: auto; }
  .illustration { max-width: 25rem; }
}
@media (max-width: 639px) {
  .mcp-setup { padding-inline: .75rem; font-size: clamp(.75rem, 3.75vw, .9rem); }
  .mcp-page { font-size: .96rem; }
  .mcp-hero { margin-top: -1.5rem; padding-inline: 0; }
  .intro-label { margin-bottom: .8rem; }
  h1, h1:is(:lang(zh), :lang(ja)) { font-size: clamp(1.9rem, 9.5vw, 2.35rem); }
  .tagline { font-size: clamp(1.08rem, 5vw, 1.25rem); }
  .lead { margin-top: 1rem; font-size: .96rem; line-height: 1.55; }
  .hero-links { margin-top: 1.25rem; gap: .625rem; }
  .hero-links a, .closing a { font-size: .875rem; padding-inline: .75rem; }
  .hero-links a { flex: 1 1 auto; }
  .illustration { max-width: 20rem; }
  .steps, .privacy ul { grid-template-columns: 1fr; }
  .entrances { margin-inline: -.75rem; }
  .entrances > div { padding-inline: .45rem; }
  .entrances h3 { font-size: 1rem; }
  .entrances p { font-size: .84rem; line-height: 1.5; }
  .shared-path, .shared-path li { flex-direction: column; gap: .45rem; }
  .shared-path li + li::before { display: block; transform: rotate(135deg); margin-bottom: .5rem; }
  .shared-path span { display: none; }
  .steps { gap: 0; }
  .steps li { position: relative; padding-left: 2.6rem; }
  .steps span { position: absolute; left: 0; top: 0; }
  .steps li:not(:last-child) { padding-bottom: 1.4rem; }
  .steps li:not(:last-child)::before { content: ''; position: absolute; left: .55rem; inset-block: 2rem .55rem; width: 1px; background: var(--color-primary-fixed-dim); }
  .comparison ol { flex-direction: column; gap: .55rem; align-items: start; }
  .comparison li + li::before { transform: rotate(135deg); margin-inline: 0 .7rem; }
  .compatibility a { grid-template-columns: 1fr auto; row-gap: .3rem; }
  .pending { grid-row: 2; }
}
@media (max-width: 639px) and (max-height: 700px) {
  .mcp-hero { margin-top: -2rem; }
  .lead { font-size: .91rem; }
}
</style>
