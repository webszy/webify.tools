# Sensitive Redactor fixtures

All authored data is fictional. `source.txt` is the readable source for the
text and legacy Word tests; `sample.doc` is genuine OLE Word output produced by
macOS `/usr/bin/textutil`, not a renamed DOCX. DOC export is a newly built DOCX
and requires confirmation. The existing File Word Counter real Word corpus is
also exercised to check an independent producer.

`sample.docx` is real OOXML containing split runs, a table, headers, footers,
footnotes, endnotes, comments, properties, and a relationship with synthetic
private values. It is rebuilt from the supported reviewed text. Tests inspect
all exported parts and independently reopen the result with Mammoth.

`sample.xlsx` and `sample.xls` are written by SheetJS CE 0.20.3. XLS uses actual
BIFF8 inside OLE. Both contain two sheets (including a hidden sheet), formulas,
comments, hyperlinks, metadata, strings, numbers and booleans. Tests verify
rebuilt data, actual cell addresses, hidden status and removed extras.

Regenerate authored fixtures:

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs app/processing/redaction/fixtures/generate.mjs
```

On macOS this also regenerates the DOC using textutil. Other platforms retain
the checked-in binary. `manifest.json` records byte counts and SHA-256 values.

The four `encrypted.*` inputs are unchanged upstream `nolze/msoffcrypto-tool`
MIT test files: `rc4cryptoapi_password.doc`, `example_password.docx`,
`rc4cryptoapi_password.xls`, and `example_password.xlsx`. Their origin is
https://github.com/nolze/msoffcrypto-tool/tree/master/tests/inputs and the
copyright/license is preserved in `MSOFFCRYPTO_LICENSE.txt`. These inputs are
used exclusively to verify rejection. They are never decrypted.
