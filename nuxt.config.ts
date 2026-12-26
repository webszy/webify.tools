import { fileURLToPath } from 'node:url'
import { legacyPublicRedirectRules } from './app/utils/legacy-document-redirects'
import { directEnglishPaths } from './app/config/locales'
import { tools } from './app/data/tools'

const serverApiEnabled = process.env.NUXT_SERVER_API_ENABLED === 'true'
const clerkConfigured = serverApiEnabled && Boolean(process.env.NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() && process.env.NUXT_CLERK_SECRET_KEY?.trim())
const creemPaymentEnabled = serverApiEnabled && process.env.NUXT_CREEM_PAYMENT_ENABLED === 'true'
export default defineNuxtConfig({
  hooks: {
    'nitro:build:before'(nitro) {
      if (nitro.options.dev || nitro.options.preset !== 'cloudflare-module') return
      // Intercept the MCP stream before Nitro buffers request.arrayBuffer().
      nitro.options.alias['#webify-cloudflare'] = nitro.options.entry
      nitro.options.entry = fileURLToPath(new URL('./server/worker.mjs', import.meta.url))
    },
    'pages:extend'(pages) {
      // Reuse each public page component with a dynamic locale parameter.
      const publicPages = [...pages]
      for (const page of publicPages) {
        const tool = tools.find(item => item.status === 'ready' && item.url === page.path)
        if (tool && !page.meta?.key) page.meta = { ...page.meta, key: tool.id }
        pages.push({
          ...page,
          name: `locale-${page.name}`,
          path: `/:locale${page.path === '/' ? '/' : page.path}`,
          meta: { ...page.meta, localeRoute: true },
        })
        page.meta = { ...page.meta, ...(directEnglishPaths.includes(page.path) ? { localeRoute: true } : { legacyLocaleRedirect: true }) }
      }
    },
  },
  compatibilityDate: '2026-07-24',
  devtools: { enabled: true },
  modules: ['@nuxt/eslint', '@nuxt/ui', ...(clerkConfigured ? ['@clerk/nuxt'] : [])],
  build: { transpile: ['@clerk/nuxt'] },
  // PNG's optimizer is dynamically imported inside the dedicated browser Worker.
  // FFmpeg's own worker must stay an ES module. The packages are excluded from
  // dependency pre-bundling so Vite can see that worker, and from the server
  // bundle so SSR never loads the browser core. No COOP/COEP headers: Video Mute
  // uses the single-thread core.
  vite: {
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core'] },
    ssr: { external: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core'] },
  },
  css: ['~/assets/css/main.css'],
  // Include global and shared CSS in SSR HTML to avoid blocking first paint on stylesheet requests.
  features: { inlineStyles: true },
  nitro: {
    preset: 'cloudflare-module',
    // Public counters and the separately gated MCP route do not need business APIs.
    ignore: serverApiEnabled ? [] : ['api/billing/**', 'api/webhooks/**', 'api/me.get.ts'],
  },
  routeRules: {
    ...legacyPublicRedirectRules(),
    '/ffmpeg/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/wasm/mediapipe/0.10.21/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/models/face-detector/1/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
  },
  runtimeConfig: {
    mcpEnabled: false,
    mcpMaxBodyBytes: 16384,
    mcpTimeoutMs: 5000,
    creemPaymentEnabled,
    wrangler: { configPath: './wrangler.jsonc', persistDir: './.wrangler/state/v3' },
    clerk: { secretKey: '' },
    public: {
      siteName: 'Webify', siteUrl: 'http://localhost:3000', siteDescription: 'Browser tools for images, video, documents and text.',
      clerkConfigured, creemPaymentEnabled, gaMeasurementId: 'G-01SV8MRTCG',
      clerk: { publishableKey: '', signInUrl: '/', signUpUrl: '/', signInFallbackRedirectUrl: '/', signUpFallbackRedirectUrl: '/' },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      viewport: 'width=device-width, initial-scale=1',
      meta: [{ name: 'theme-color', content: '#4f46e5' }],
      link: [
        { rel: 'icon', type: 'image/webp', sizes: '56x56', href: '/favicon.webp' },
        { rel: 'apple-touch-icon', sizes: '512x512', href: '/pwa-512x512.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  typescript: { strict: true, typeCheck: true },
  ui: { fonts: false, colorMode: false },
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: { globInclude: ['app/**/*.{vue,ts,js}'] } },
    fallbackToApi: false,
  },
})
