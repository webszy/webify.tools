# Local sensitive redaction

The engine is independent of Vue, Nuxt and browser globals. Offsets use UTF-16
code units so they align with JavaScript strings and textarea selection ranges.
All test values are fictional.

## Engine

`detectSensitiveData(text, options, context)` returns stable, masked matches.
`applyRedactions(text, matches, options)` applies decisions against the original
offsets. `validateRedactedText` checks the expected transformation and rescans
the output. Explicit Keep spans remain visible in the result.

Overlapping candidates are unioned; adjacent candidates stay separate. The
display type follows manual > token > email > card > phone > IPv4 priority.
Manual ranges use the same conflict handling. A change to the input invalidates
old offsets and decisions. Partial masking intentionally retains some data.

Detection covers common email, international/North American/mainland Chinese
phone patterns, IPv4, Luhn-valid card candidates, and contextual/prefixed
credentials. It is heuristic and does not cover every identifier or credential
provider. Review locations mask recognizable credentials in keys and sheet names.

## File contract

Adapters implement `FileDocument`: processable text `segments`, locations,
warnings, an optional confirmation gate, `write(updates)`, and `verify(bytes,
updates)`. The worker retains one parsed file. Scan and export are separate jobs;
review decisions are keyed by stable match ID. Export validates all edited
segments and reparses the actual output before exposing download bytes.

- Plain text preserves supported encoding, BOM and newlines.
- JSON edits scalar AST ranges without rewriting untouched source.
- CSV parses and writes cells, escaping values and neutralizing formula prefixes.
- DOCX is a fresh allowlisted package of reviewed text, basic runs and tables.
  Headers/footers/notes become body paragraphs; unsupported objects are removed.
- DOC extracts the supported body and creates a new DOCX, after confirmation.
- XLS/XLSX rebuild only supported scalar cells and sheet positions, including
  hidden sheets. Formula cached values replace formulas; other objects are removed.

Office rebuilding and JSON non-string changes require explicit confirmation.
Never preserve the source Office container in an export: it can contain private
data outside the displayed text. Never label a converted DOCX as DOC.

## Execution and privacy

`validation.ts` owns resource limits and fixed error identifiers. Files and long
text run in a dedicated Worker with a hard timeout. Cancel/reset/replacement and
unmount terminate workers; stale jobs cannot publish output. Office dependencies
are dynamic imports and are not part of the text page's initial processing code.

Input, file metadata and output stay in memory. No API, logging, persistent
document storage or automatic download is used. Analytics and tool-open pixels
are disabled on these two routes. Explicit offline preparation caches code and
empty public pages only; it never caches document data.

## Verification

Run `pnpm test:sensitive-redaction` for engine, adapter, hostile-input and review
tests. `fixtures/README.md` documents genuine binary DOC/BIFF8 fixtures and
encrypted Office rejection fixtures. Browser tests are in
`scripts/sensitive-redactors.e2e.mjs` and
`scripts/sensitive-redactor-offline.e2e.mjs`.

See `docs/audits/sensitive-redactors-phase2-2026-10-30/README.md` for the complete
format matrix, executed checks, screenshots and remaining limitations.
