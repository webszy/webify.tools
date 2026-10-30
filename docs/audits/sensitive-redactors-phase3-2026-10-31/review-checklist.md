# Phase 3 review checklist

Started 2026-10-31. Prior phase reports are historical context, not acceptance evidence.
Preserve the existing worktree, UI, Dock and unrelated tools. No deployment.

## Source review before fixes

- [x] Read both pages, composables and shared controls/review/notice/content.
- [x] Read all five detectors, original-offset conflict resolution, replacements and validation.
- [x] Read all nine-format adapters, encoding, ZIP/XML/CFB boundaries and output verification.
- [x] Read worker protocol/client, timeouts, abort/stale-result handling and download lifecycle.
- [x] Read analytics, storage, service worker/offline paths and local dependency packaging.
- [x] Read registry, all five locale catalogs, SEO, facts, FAQ and related navigation.
- [x] Reproduce suspected defects with meaningful regressions before fixing them.

## Engine and file acceptance

- [x] Repeated values, overlaps, Keep, disabled rules, Unicode/emoji, CR/LF, manual ranges.
- [x] Conservative detection boundaries, full credential spans and adversarial regex performance.
- [x] Type-specific partial masks, literal custom replacement and safe structured output.
- [x] Text/file parity under identical rules and plain-text content.
- [x] TXT/MD/LOG: UTF-8/BOM/UTF-16, LF/CRLF, source syntax and no code execution.
- [x] JSON: nested/duplicate fields, escaped Unicode, exact untouched spelling and large numbers.
- [x] CSV: quotes/commas/newlines/BOM, row/column integrity and formula injection.
- [x] DOCX: cross-run/body/table/stories and fresh package excluding original hidden carriers.
- [x] XLSX: visible/hidden/very-hidden sheets, shared strings, formulas and all removed objects.
- [x] Genuine binary DOC/XLS, truthful output format and explicit rebuild/conversion confirmation.
- [x] All nine: actual export/reopen/rescan, selected-value residual checks and explicit Keep counts.
- [x] Corrupt/encrypted/disguised/oversized input, unsafe XML/ZIP, resource limits and recovery.

## Integration and release evidence

- [x] Static review, relevant unit/regression tests, lint, typecheck and production build.
- [x] Dependency advisories assessed for actual route exposure; no unsupported safety claim.
- [x] Real Chrome functional, network/storage/log/XSS and lifecycle checks.
- [x] Five locales at 1440/1366/768/390/320px; key actions remain operable around Dock.
- [x] Large text/CSV/multi-sheet/complex DOCX, repeated files/scans/exports and cancellation.
- [x] Production offline reload, worker dependencies and no document caching.
- [x] Actual SSR SEO/OG/canonical/hreflang/FAQ/facts and registry readiness match capability.
- [x] Live Sitemap/robots/llms endpoints; generated files synchronized by existing workflow.
- [x] Root SENSITIVE_REDACTOR_RELEASE_REVIEW.md includes format statuses and PASS/WARNING/BLOCKER.

Suspected issues to reproduce during review: bounded regex truncation of long credentials,
email-domain continuation, structured-file preview completeness, complete resource-limit
disclosure, and Office output/validation edge cases. These are hypotheses until tested.

## Outcome

All checklist areas were reviewed. Functional gates passed after fixes; completion of review does not turn the 61 dependency advisories or unverified production hosting configuration into a pass. See the root release report for those blockers and the Office Partial matrix.
