import { legacyDocumentRedirectRules } from './app/utils/legacy-document-redirects'

const clerkConfigured = Boolean(process.env.NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() && process.env.NUXT_CLERK_SECRET_KEY?.trim())
const creemPaymentEnabled = process.env.NUXT_CREEM_PAYMENT_ENABLED === 'true'
export default defineNuxtConfig({
  hooks: {
    'pages:extend'(pages) {
      // Reuse each public page component with a dynamic locale parameter.
      const publicPages = pages.filter(page => !/^\/(login|dashboard)(\/|$)/.test(page.path))
      for (const page of publicPages) {
        pages.push({
          ...page,
          name: `locale-${page.name}`,
          path: `/:locale${page.path === '/' ? '/' : page.path}`,
          meta: { ...page.meta, localeRoute: true },
        })
        page.meta = { ...page.meta, legacyLocaleRedirect: true }
      }
    },
  },
  compatibilityDate: '2026-07-24',
  devtools: { enabled: true },
  modules: ['@nuxt/eslint', '@nuxt/ui', ...(clerkConfigured ? ['@clerk/nuxt'] : [])],
  build: { transpile: ['@clerk/nuxt'] },
  // PNG's optimizer is dynamically imported inside the dedicated browser Worker.
  vite: { worker: { format: 'es' } },
  css: ['~/assets/css/main.css'],
  nitro: { preset: 'cloudflare-module' },
  routeRules: {
    '/dashboard/**': { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
    ...legacyDocumentRedirectRules(),
  },
  runtimeConfig: {
    creemPaymentEnabled,
    wrangler: { configPath: './wrangler.jsonc', persistDir: './.wrangler/state/v3' },
    clerk: { secretKey: '' },
    public: {
      siteName: 'SaaS Starter', siteUrl: 'http://localhost:3000', siteDescription: 'A simple starting point for your next product.',
      clerkConfigured, creemPaymentEnabled, gaMeasurementId: '',
      clerk: { publishableKey: '', signInUrl: '/login', signUpUrl: '/login', signInFallbackRedirectUrl: '/dashboard', signUpFallbackRedirectUrl: '/dashboard' },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      viewport: 'width=device-width, initial-scale=1',
      meta: [{ name: 'theme-color', content: '#4f46e5' }],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '128x128', href: '/favicon.png' },
        { rel: 'apple-touch-icon', sizes: '512x512', href: '/pwa-512x512.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  typescript: { strict: true, typeCheck: true },
  ui: { fonts: false, colorMode: false },
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: { globInclude: ['app/**/*.{vue,ts}'] } },
    fallbackToApi: false,
  },
})
