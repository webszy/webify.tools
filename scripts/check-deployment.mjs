import { readFileSync } from 'node:fs'
const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'))
const serverApiEnabled = process.env.NUXT_SERVER_API_ENABLED === 'true'
const warnings = []
const issues = []
if (!config.d1_databases?.find(db => db.binding === 'DB')?.database_id) {
  issues.push('Set the Webify D1 database_id for binding DB in wrangler.jsonc and run pnpm db:deploy before deploying Tool Opens.')
}
if (serverApiEnabled) {
  if (!config.d1_databases?.[0]?.database_id || config.d1_databases[0].database_id === '00000000-0000-0000-0000-000000000000') warnings.push('D1 database_id is not set in wrangler.jsonc. Billing and account APIs stay unavailable.')
  if (config.vars.APP_ENVIRONMENT !== 'production') warnings.push('APP_ENVIRONMENT is not production. Development uses the Creem test API.')
  if (!process.env.NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.NUXT_CLERK_SECRET_KEY) warnings.push('Clerk keys are not set in the build environment. Sign-in stays off until both keys are configured.')
}
try {
  const origin = new URL(config.vars.APP_URL)
  if (origin.protocol !== 'https:' || origin.origin !== config.vars.APP_URL || origin.hostname === 'example.com') throw new Error()
} catch { issues.push('Set APP_URL to your real HTTPS origin without a trailing slash or path.') }
if (config.vars.NUXT_PUBLIC_SITE_URL !== config.vars.APP_URL) issues.push('NUXT_PUBLIC_SITE_URL must match APP_URL.')
if (warnings.length) console.warn(warnings.join('\n'))
if (issues.length) { console.error(issues.join('\n')); process.exit(1) }
console.log(`Deployment configuration checked. Tool Opens APIs: enabled. Business APIs: ${serverApiEnabled ? 'enabled' : 'excluded'}.`)
