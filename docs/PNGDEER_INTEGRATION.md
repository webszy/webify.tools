# Compress Images with slimdeer

## Scope and provenance

- Canonical route: `/{locale}/image-tools/compress-images-with-slimdeer`. The previous category and root routes redirect to the matching language. The stable tool ID is `compress-image-with-pngdeer`.
- UI baseline explicitly selected by the user: `app/pages/image-tools/png-optimizer.vue`.
- Existing PNG Optimizer, image compression engines, global styles and Dock are unchanged.
- Upstream: https://github.com/heydeer/slimdeer (renamed in v0.3.0).
- Commit: `e7446d6e67d899fba2a0626338a9140ee33a436f` (package 0.2.1).
- Browser ABI: `web/wasm/src/lib.rs`, `compress(input, undefined, undefined)`.
  JPEG uses `compress_jpeg(input, undefined)`. Both PNG optional arguments are omitted to retain upstream automatic quality and default preview search.
- `web/build.sh` builds two variants. Only its first, single-thread variant is used.
  No `threads` feature, nightly, atomics, shared memory or COOP/COEP changes.
- The upstream browser package also contains WebP/JPEG exports. This page calls PNG/APNG compression and JPEG compression; WebP is output-only upstream and is not accepted as input.
  No other encoder is used by this page. `fast-png` is used only to create/decode test fixtures.

## Assets and repeatable update

Committed assets live in `public/vendor/pngdeer/e7446d6e/`:

| File | SHA-256 |
| --- | --- |
| pngdeer_wasm.js | 9e990aa28b18e2ea58dcaf31a4d091db8dd5ce4a2ba13c579c31a127dc4aa21f |
| pngdeer_wasm_bg.wasm | 8582585c20373c8eb8943c61645a991c0d1e86fa8717b61711cfe45966f20c76 |

WASM size: 1,973,072 bytes. The generated JS resolves its adjacent WASM asset using `import.meta.url`.
MIT copyright and full upstream dependency notices are retained in `LICENSE.txt` and
`THIRD_PARTY_LICENSES.txt` and linked from the page. These include upstream's IJG notice.

Prerequisites: Rust stable with `wasm32-unknown-unknown`, wasm-bindgen-cli **0.2.129**,
and clang/llvm-ar supporting wasm32. Run:

```sh
LLVM_BIN=/path/to/llvm/bin sh scripts/build-pngdeer.sh
```

The script fetches the pinned commit, builds with Cargo.lock, runs `wasm-bindgen --target web
--no-typescript`, and copies notices. No multi-thread artifact is built. No system packages are
installed by this script. Review upstream changes, lockfile, licenses and Worker ABI before updates;
change the commit, asset subdirectory and Worker URL together, then record new checksums.

For this initial build, Xcode clang supports wasm32, but Apple `ar` made incompatible BSD archives.
The successful build used Xcode clang and Rust's `llvm-tools` llvm-ar, with the same upstream Cargo
command. wasm-bindgen 0.2.129 was downloaded to a temporary directory. No application build is needed
to regenerate these vendor assets. Subsequent application builds use the checked-in assets.

## Integration and limits

`PngdeerProcessor` creates one module Worker per encode using the existing WorkerClient/protocol.
Only that Worker imports the locally hosted glue and initializes WASM. It validates static PNG
structure/CRCs, compresses, copies output from WASM and frees the Rust result. Worker termination
releases its heap after success, failure, cancel, reset, replace or unmount. A three-minute timeout
bounds hung work. UI shows stages, never synthetic percentage progress.

Selection checks the file-size budget before reading the file, then checks the PNG signature/IHDR
or JPEG SOF and pixel budgets before native pixel decoding. The strict PNG parser checks CRCs;
APNG validation also checks frame rectangles, sequences, operations and frame data. Limits: **10 MiB, 4,000,000 pixels,
8192 pixels on either side**. For APNG, canvas pixels multiplied by frame count must fit the pixel budget. Invalid PNG chunk CRCs and trailing data are rejected. JPEG SOF dimensions, precision and component counts are checked before decoding; CMYK JPEG is rejected with localized guidance. Compressed JPEGs retain only their EXIF orientation tag, and displayed dimensions account for rotation. Worker rechecks
input. Memory errors can still occur on constrained devices; limits are safeguards, not guarantees.

The new composable owns input-independent output state, cancellation, generation checks, download
URLs and preview URLs. No modification was made to shared transformation behavior. Results that
are not smaller use the original bytes for preview/download and explicitly say so. Savings derive
from actual Blob sizes. Lossy color/alpha changes are possible; metadata retention is not promised.
Files, names and metadata are not sent to an API, analytics or persistence. The page/Worker/glue/WASM
still load as ordinary site assets. Existing site-level analytics policy is unchanged.

Registry and locale catalogs feed existing listing, search, category, canonical/hreflang,
OG/Twitter, breadcrumb, structured data and sitemap mechanisms. The new page includes related links
to PNG Optimizer and Compress Image. No protected existing tool page was edited to add backlinks.
FAQ and engine prose feed llms through the existing generator; never edit generated public text.

## Verification performed (2026-10-30)

- Upstream single-thread Cargo release build and wasm-bindgen generation succeeded after replacing
  incompatible Apple ar. The first failed build is not a successful validation.
- Real WASM smoke: upstream sample 189,856 → 59,333 bytes; this is one fixture, not a general claim.
- `node --experimental-transform-types --import ./scripts/alias-register.mjs --test
  app/processing/pngdeer/validation.test.ts app/i18n/catalog.test.ts`: 8 passed.
- Processing, PNG, catalog, sitemap and structured-data regression: 33 passed.
- llms generated and freshness checked: 175 canonical URLs / 35 per language; llms tests: 8 passed.
- Full ESLint and Nuxt typecheck passed (exit 0), invoked directly with Node because the pnpm/nvmd launcher stalled.
- `scripts/pngdeer-wasm.test.mjs` tests actual RGB/RGBA, small/larger/recompressed inputs, decode/CRC,
  malformed input and ordinary unshared WASM memory. Final run: 5 passed, including transparent and opaque pixel assertions.

These were the original static-only checks. The Chrome audit below supersedes the earlier
browser verification gap; no deployment or push was performed.

## Retest steps

1. `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, then:
   ```sh
   node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/processing/pngdeer/validation.test.ts
   node --test scripts/pngdeer-wasm.test.mjs
   pnpm check:llms
   pnpm test:llms
   ```
2. `pnpm dev` (normally port 3001). In real Google Chrome, open each supported language route
   (`/en`, `/zh-cn`, `/zh-tw`, `/ja`, `/es` prefixes). Confirm initial, reading,
   compressing, successful, retained-original and failure copy is localized; preview/download
   results, filenames, sizes and savings are correct. Check 1440, 768, 390 and 320 px widths,
   long names, keyboard/ESC, zoom modal, Dock overlap and no horizontal overflow.
3. Try RGB, RGBA with fully/partly transparent pixels, grayscale/indexed PNG, small and near-limit
   images, and a previously optimized PNG. Download/open each PNG independently. For a result no
   smaller than input, compare downloaded bytes with the original. Try a renamed non-PNG, empty,
   truncated/CRC-invalid PNG, APNG, oversized IHDR and over-10-MiB file; recover by selecting valid PNG.
4. During a large encode cancel, replace, reselect the same file, reset and navigate away. Confirm
   old results never reappear, the Worker terminates and a new attempt succeeds. In DevTools block
   `/vendor/pngdeer/**` before starting: initialization must fail gracefully; unblock and retry.
   Test disabled Worker/WebAssembly support and a constrained-memory device.
5. Record Console and Network during selection/compression/download. Only expected site resources
   may load; no image bytes, filename or metadata may leave the browser. Verify only one encoding
   Worker, no thread pool, no SharedArrayBuffer use, and normal operation without cross-origin isolation.
6. Keep dev running and run `pnpm check:seo`, `pnpm check:geo`, `pnpm check:llms`, `pnpm test:llms`.
   Request sitemap.xml, robots.txt, llms.txt and llms-full.txt; check status, canonical inventory,
   encodings and SSR facts/FAQ/JSON-LD. Pass explicit script base URL flags if using another port.
7. `pnpm build`; then use the normal local production preview. Confirm the module Worker loads,
   both versioned vendor files return 200 with usable content types, and compression works there.
   Retain screenshots, console/network evidence and test logs before release. Do not deploy implicitly.

## Files in the original integration (2026-10-30)

- `app/composables/usePngdeerOutput.ts`
- `app/i18n/pngdeer.ts`
- `../app/pages/image-tools/compress-image-with-pngdeer.vue`
- `app/processing/pngdeer/pngdeer.worker.ts`
- `app/processing/pngdeer/processor.ts`
- `app/processing/pngdeer/validation.test.ts`
- `app/processing/pngdeer/validation.ts`
- `docs/PNGDEER_INTEGRATION.md`
- `public/vendor/pngdeer/LICENSE.txt`
- `public/vendor/pngdeer/THIRD_PARTY_LICENSES.txt`
- `public/vendor/pngdeer/e7446d6e/pngdeer_wasm.js`
- `public/vendor/pngdeer/e7446d6e/pngdeer_wasm_bg.wasm`
- `public/vendor/pngdeer/provenance.json`
- `scripts/build-pngdeer.sh`
- `scripts/pngdeer-wasm.test.mjs`
- `app/data/tools.ts`
- `app/i18n/en.ts`
- `app/i18n/es.ts`
- `app/i18n/ja.ts`
- `app/i18n/zh-cn.ts`
- `app/i18n/zh-tw.ts`
- `public/llms-full.txt`
- `public/llms.txt`
- `scripts/lib/llms.mjs`
- `docs/PNGDEER_COMPLETION.json` — completion evidence and remaining verification.

## Format expansion (2026-10-30)

Route and tool ID renamed to `/compress-image-with-pngdeer`. The previous unshipped route is removed.
Inputs: PNG, APNG, JPG/JPEG. Outputs retain the source format; APNG remains animated.
WebP is only an output export in the fixed upstream browser API, not a supported compression input.
No new output-format selector was added. The same WASM bytes and commit remain in use.

Earlier checks above refer to the PNG-only implementation. After this expansion, rerun the new
validation tests and catalog tests, typecheck, and the full browser/production checklist. Include
baseline/progressive JPEG, EXIF orientation, grayscale/CMYK decoding compatibility, valid multi-frame
APNG timing/transparency, oversized frame counts, and invalid JPEG segments. Confirm JPEG output MIME
and .jpg extension, APNG animation preservation, and rejection of GIF/WebP/HEIC inputs. No application
build or runtime test was performed for this expansion.

Expansion verification: scoped ESLint and Nuxt typecheck passed; validation/catalog tests passed 10/10 (including APNG frame budget and JPEG SOF checks); regenerated llms freshness and git diff whitespace checks passed. These are not JPEG/APNG runtime compression tests.


## Chrome audit and fixes (2026-10-30)

See [audit evidence](audits/pngdeer-2026-10-30/README.md) for commands, outputs, screenshots and limits.
At the time of this audit, the canonical route moved to
`/{locale}/image-tools/compress-image-with-pngdeer`. Registry links and generated llms files were
synchronized. The same pre-existing migration affected the two volume tools; only their registry
URLs and hardcoded test routes were synchronized to permit the required sitewide audits.

Real Google Chrome 156 verified PNG and actual JPEG compression (baseline, progressive, grayscale),
EXIF-rotated JPEG downloads, APNG frame decoding/timing/transparency, retained-original output,
selection/drop/paste, same-file reselection, initialization failure/retry, cancellation, replacement,
resource cleanup, previews, language switches and discovery links. Five languages were checked in
idle, invalid, unsupported JPEG, processing and success states at 1440/768/390/320 px.

Fixed EXIF orientation loss when JPEG output actually shrinks, early rejection of unsupported CMYK
and non-8-bit JPEGs, APNG frame validation, locale grammar/spacing, narrow-screen action layout and
preview toolbar download overlap. No encoder, dependency or shared component was changed.

The dev `/api/tool-stats` endpoint returns 503 because the local stats database is unavailable;
compression continues to work. The test records this environment limitation. Google Analytics script
requests are intercepted in automation; third-party analytics execution is outside this audit.
Production bundling is checked with `pnpm build`; a production Worker preview and constrained-memory
or physical mobile-device checks are not claimed by this dev Chrome audit.
