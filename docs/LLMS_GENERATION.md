# Local AI documentation

`public/llms.txt` is the concise English index; `public/llms-full.txt` contains
the complete localized public inventory and authored content. Both are generated
artifacts: commit them with their source changes and do not edit them manually.

```sh
pnpm generate:llms
pnpm check:llms
pnpm test:llms
```

Use the project's supported Node version and existing pnpm dependencies. The
generator needs no `.env`, Nuxt server, credentials or network connection. It
uses the existing Node TypeScript loader, Markdown parser, XML parser (jsdom),
and TypeScript JSONC parser. No dependency or lockfile changes are needed.
`--check` compares both files byte for byte and fails if they are missing or stale.

`pnpm check:geo` first runs `generate:llms` to validate the local source data and
update both generated files, then runs the existing rendered-page GEO audit.
Generation failures stop the workflow before the GEO audit. Existing GEO URL
and report arguments still apply only to the audit, for example:

```sh
pnpm check:geo http://localhost:3001 http://localhost:3000 /tmp/webify-geo-audit.json
```

The generation step stays local even when the GEO audit targets another URL.
The rendered-page audit still requires the target server to be running. Directly
invoking `node ... scripts/check-geo.mjs` bypasses this package-script pre-step;
use `pnpm check:geo` for the combined workflow.

## Source map and maintenance

| Change | Source to update |
| --- | --- |
| Add a tool, change its route/category/status | `app/data/tools.ts`; add the real page under `app/pages/` |
| Add a URL category | `app/data/tool-categories.ts` and its page component |
| Change homepage utility ideas, display order or badges | `app/data/home-upcoming.js`; localized names in `app/i18n/*.ts`: `home.upcoming` |
| Change a tool's name, purpose, SEO, accepted/output formats, instructions or limitations | `app/i18n/*.ts`: `tools[id]`, including `facts.input`, `facts.output`, `facts.how`, `facts.limitations` |
| Change a shared guide's explanation, FAQ or suggested next tool | `app/i18n/tool-guides/`. The pages and the llms generator use the same localized copy and ready, indexable tool links. |
| Change general page titles/descriptions or FAQ | `app/i18n/*.ts`: `home`, `about`, `faq`, `legal`, `categories` |
| Change the Webify MCP introduction | `app/i18n/*.ts` for metadata and hero copy, `app/i18n/mcp.ts` for the setup prompt, permissions, workflow and features. The localized directory uses production Discovery from `listTools(locale, false)` and links to ordinary tool pages. |
| Change sensitive redactor rules, formats, export policy or limits | `app/i18n/sensitive-redactor.ts`, `app/i18n/redaction-runtime.ts`; verify against `app/processing/redaction/` |
| Change detailed word-counter/file-counter instructions or FAQ | `app/data/word-counter-content.ts`, `app/data/file-text-count-content.ts` |
| Change Document Viewer instructions or security measures | `app/data/document-viewer-content.ts`; verify against `app/processing/document-viewer/` |
| Change policy wording/date | `app/i18n/*.ts` and `app/config/legal.ts` |
| Add a locale | `app/config/locales.ts`, its i18n catalog, and existing localized content modules |
| Add an indexable general page | `app/utils/public-paths.ts`, page metadata/content, and the general-page adapter in `scripts/lib/llms.mjs` |
| Change production origin or asset deployment | `wrangler.jsonc`; review `siteOrigin` and delivery validation in `scripts/lib/llms.mjs` |

After any change, run the three commands above and review both generated diffs.
Adding a tool without authored facts or adding a general page without metadata
fails generation. New ready/indexable tool URLs and locale coverage are derived
automatically; there is no fixed sitemap count. Coming Soon entries use registry
status and publish no working links. Homepage ideas and their display order come
from `app/data/home-upcoming.js`, with names from `home.upcoming` in the catalogs.
Coming tools may set `uiPreview: true` to expose a labeled, non-indexable interface
through site navigation. They remain Coming Soon in these documents, outside the
canonical inventory, and publish no operational links until processing is ready.
Other homepage ideas are listed separately and are not classified as operational
or experimental.
The registry currently defines no experimental status; an unknown status fails.

## Audit and delivery

The audited project uses Nuxt 4.5.2, pnpm 11.24.0 and `app/`, `server/`, `public/`
with Node's built-in test runner. No route refactor was necessary:

- `server/routes/sitemap.xml.ts` already shares `getIndexablePublicPaths` with
  canonical/locale eligibility through `server/utils/sitemap.ts`.
- The generator calls the same sitemap path helper and compares the complete
  inventory against the locally rendered sitemap XML, not the deployed site.
- Canonical URLs use `absoluteLocaleUrl`: English home is `/`, other English
  pages use `/en/...`, and the other language homes keep their trailing slash.
- The five existing catalogs contain authored SEO and `ToolFacts` content.
  Their locale-specific values are used directly. Detailed content accessors
  retain their existing English fallback for unknown locales; no translations
  are generated. Missing required catalog fields fail rather than invent copy.
- `robots.txt` allows public access and advertises the dynamic sitemap. It is
  unchanged. Refund policy and planned tool pages are explicitly `noindex`.
- Nuxt's public files are copied to `.output/public`; the existing Wrangler
  `ASSETS` binding serves that directory on `webify.tools`. Thus the committed
  files are delivered at `/llms.txt` and `/llms-full.txt` after a normal build and
  deployment. No Worker routes, headers or deployment settings were changed.

There is deliberately no automatic build hook. Generation runs when explicitly
requested or as the first step of `pnpm check:geo`. `check:llms` can be used as a
read-only CI freshness gate before the normal build.

## Content boundaries

No Vue source scraping or second tool-content registry is used. Formats,
capabilities, usage and limitations already have structured sources. General
page content is selected from those sources by a small presentation adapter.
Transient controls, navigation/footer, and the About page's external project
promotions are omitted. Legal external link labels are preserved as text;
internal policy links use the correct localized canonical URL. The legal pages
remain the authoritative policies; these artifacts create no new policy.

Document Viewer contributes its localized instructions, preview behavior,
security measures and FAQ from the same source used by the page. The sections
and next steps rendered by `ToolsGuide` come from `app/i18n/tool-guides`. Use
those catalogs to update the page and the generated text together. The existing
adapters in `pageContent` and `longToolContent` cover tools with specialized
content structures.

The slimdeer Tool Story credits its upstream project in each language. The full
document includes the verified GitHub source link alongside the attribution.
The sitemap comparison still covers only Webify's canonical page entries.

No sitemap entries are excluded. Outside the inventory are planned/noindex
tools, unpublished `/refund-policy`, legacy `/pdf-tools/**` and tool aliases,
unprefixed redirect variants, the short English URLs `/save-your-paper`,
`/chinese-homework-printer` and `/mcp` (their `/en/` URLs are canonical), `/en/`, APIs, account/billing endpoints, assets,
invalid locales and unknown routes. These follow existing eligibility/routing;
they are not additional sitemap exclusions. Planned paths may appear as plain
code in the exclusions explanation, never as working canonical links.

## Verification and retest

Generation validates UTF-8 Markdown, expected HTTPS origin, clean canonical
paths, unique inventory records, current page components, all supported locales,
required tool facts and statuses, sitemap equality, internal links, placeholders,
and repeat-render determinism. Tests include future registry/status changes,
invalid URLs, omitted content, stale links and a complete CLI run with fetch,
HTTP(S), sockets and DNS disabled. They also verify checked-in artifact freshness.

To retest delivery when building is appropriate:

1. Run `pnpm generate:llms`, `pnpm check:llms`, `pnpm test:llms`.
2. Run `pnpm build` using the project's normal environment.
3. Confirm `.output/public/llms.txt` and `.output/public/llms-full.txt` match
   their `public/` sources byte for byte.
4. Use the normal local Worker preview to inspect `/llms.txt` and
   `/llms-full.txt`; verify UTF-8 text, the first/last lines and representative
   localized entries. Do not deploy as part of this check.
