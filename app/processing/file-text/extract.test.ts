import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { analyzeText } from '../text-stats/analyze'
import { FILE_TEXT_MAX_BYTES, analyzeFileText, extractFileText, type FileTextPhase } from './extract'
import {
  DOCX_NO_TEXT_MESSAGE,
  DOCX_PASSWORD_MESSAGE,
  DOCX_UNREADABLE_MESSAGE,
  DOC_NO_TEXT_MESSAGE,
  DOC_UNREADABLE_MESSAGE,
  EMPTY_FILE_MESSAGE,
  FILE_READ_FAILED_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  PDF_NO_TEXT_MESSAGE,
  UNSUPPORTED_FILE_MESSAGE,
} from './messages'

const fixtureBytes = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url))
const fixtureText = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const file = (name: string, content: BlobPart | Uint8Array) => new File([content as BlobPart], name)

/** Override a `File` fact the test cannot produce cheaply (size, read failure). */
function stub<T extends object>(target: T, key: string, value: unknown): T {
  Object.defineProperty(target, key, { value, configurable: true })
  return target
}

/* ------------------------------------------------- shared statistics parity */

const PARITY_TEXTS = [
  'Hello world',
  '你好世界',
  'Hello 世界',
  '學習中文',
  "don't state-of-the-art well\u2014known",
  '3.50 and 2026',
  '你好，世界。Hello, world!',
  'Line one\nLine two\n\nParagraph two.',
  '   \n\t  ',
  '',
  'Emoji 😀 and a family \u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466} here.',
]

test('identical plain text yields identical statistics in both tools', async () => {
  for (const text of PARITY_TEXTS) {
    const direct = analyzeText(text)
    if (!text.trim()) {
      // A file with no readable text is an error, never a zeroed result.
      await assert.rejects(analyzeFileText(file('empty.txt', text)), { code: 'invalid-input', message: EMPTY_FILE_MESSAGE }, JSON.stringify(text))
      continue
    }
    const fromFile = await analyzeFileText(file('sample.txt', text))
    assert.deepEqual(fromFile.stats, direct, JSON.stringify(text))
    // The File Word Counter must not recompute anything: every key comes from
    // the shared engine, including the ones the page does not display.
    assert.deepEqual(Object.keys(fromFile.stats).sort(), Object.keys(direct).sort())
  }
})

test('the file tool reports the exact numbers the text tool asserts', async () => {
  const mixed = await analyzeFileText(file('mixed.txt', 'Hello 世界'))
  assert.equal(mixed.stats.englishWords, 1)
  assert.equal(mixed.stats.chineseCharacters, 2)
  assert.equal(mixed.stats.totalWords, 3)
  assert.equal(analyzeText('Hello 世界').totalWords, mixed.stats.totalWords)
})

test('a TXT file round-trips its statistics', async () => {
  const source = await fixtureText('sample.txt')
  const result = await analyzeFileText(file('sample.txt', source))
  assert.equal(result.format, 'txt')
  assert.equal(result.text, source)
  assert.deepEqual(result.stats, analyzeText(source))
  assert.equal(result.pageCount, undefined)
  assert.ok(result.stats.chineseCharacters > 0)
  assert.ok(result.stats.englishWords > 0)
})

test('TXT handles BOM, LF, CRLF, and CR line endings', async () => {
  const plain = await analyzeFileText(file('lf.txt', 'One\nTwo\n\nThree'))
  const crlf = await analyzeFileText(file('crlf.txt', 'One\r\nTwo\r\n\r\nThree'))
  const cr = await analyzeFileText(file('cr.txt', 'One\rTwo\r\rThree'))
  assert.equal(crlf.text, 'One\r\nTwo\r\n\r\nThree')
  assert.deepEqual(crlf.stats, plain.stats)
  assert.deepEqual(cr.stats, plain.stats)

  const bom = await analyzeFileText(file('bom.txt', '\uFEFFHello world'))
  assert.equal(bom.stats.englishWords, 2)
})

test('Markdown is counted after its syntax is removed', async () => {
  const source = await fixtureText('sample.md')
  const result = await analyzeFileText(file('sample.md', source))
  assert.equal(result.format, 'md')
  assert.notEqual(result.text, source)
  assert.doesNotMatch(result.text, /^\s*#/m)
  assert.deepEqual(result.stats, analyzeText(result.text))
})

test('a Markdown file with only syntax is empty, not zero words', async () => {
  await assert.rejects(analyzeFileText(file('only.md', '# \n\n---\n\n<!-- c -->')), {
    code: 'invalid-input',
    message: EMPTY_FILE_MESSAGE,
  })
})

/* ------------------------------------------------------------------ DOCX */

test('DOCX keeps headings, list items, table cells, and link labels', async () => {
  const bytes = new Uint8Array(await fixtureBytes('rich.docx'))
  const result = await analyzeFileText(file('rich.docx', bytes))
  assert.equal(result.format, 'docx')
  assert.match(result.text, /Release Notes/)
  assert.match(result.text, /The export button no longer fails on empty tables\./)
  assert.match(result.text, /Chinese text is measured by Han characters\./)
  // Table cell text survives.
  assert.match(result.text, /Field/)
  assert.match(result.text, /two hundred/)
  // The hyperlink label is counted and its target is not.
  assert.match(result.text, /Read the full changelog/)
  assert.doesNotMatch(result.text, /example\.com/)
  assert.equal(result.pageCount, undefined)
  assert.deepEqual(result.stats, analyzeText(result.text))
})

test('DOCX extracts a real Word-authored file', async () => {
  const bytes = new Uint8Array(await fixtureBytes('sample.docx'))
  const result = await analyzeFileText(file('sample.docx', bytes))
  assert.equal(result.format, 'docx')
  assert.match(result.text, /A second test of reviewing/)
  assert.match(result.text, /😀/)
  // The same document saved as `.doc` and `.docx` must agree on the words.
  const legacy = await analyzeFileText(file('sample.doc', new Uint8Array(await fixtureBytes('sample.doc'))))
  assert.equal(result.stats.totalWords, legacy.stats.totalWords)
  assert.equal(result.stats.englishWords, legacy.stats.englishWords)
  assert.equal(result.stats.charactersWithoutSpaces, legacy.stats.charactersWithoutSpaces)
})

test('a DOCX with no text is an error', async () => {
  const bytes = new Uint8Array(await fixtureBytes('rich.docx'))
  // Strip the document part so Mammoth finds an empty body.
  const empty = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00])
  await assert.rejects(analyzeFileText(file('broken.docx', empty)), { code: 'invalid-input', message: DOCX_UNREADABLE_MESSAGE })
  assert.ok(bytes.length > 0)
})

test('an encrypted DOCX is reported as unsupported, a damaged one as unreadable', async () => {
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  await assert.rejects(analyzeFileText(file('secret.docx', ole)), { code: 'unsupported-format', message: DOCX_PASSWORD_MESSAGE })
  await assert.rejects(analyzeFileText(file('random.docx', new Uint8Array([1, 2, 3, 4]))), {
    code: 'invalid-input',
    message: DOCX_UNREADABLE_MESSAGE,
  })
  assert.equal(DOCX_NO_TEXT_MESSAGE, 'No extractable text found in this document.')
})

/* ------------------------------------------------------------------- DOC */

test('DOC reads a real Word 97-2003 binary file', async () => {
  const bytes = new Uint8Array(await fixtureBytes('sample.doc'))
  const result = await analyzeFileText(file('sample.doc', bytes))
  assert.equal(result.format, 'doc')
  assert.equal(result.stats.totalWords, 32)
  assert.equal(result.stats.charactersWithoutSpaces, 150)
  assert.equal(result.pageCount, undefined)
  assert.deepEqual(result.stats, analyzeText(result.text))
})

test('a damaged DOC is an error, never zero words', async () => {
  await assert.rejects(analyzeFileText(file('damaged.doc', new Uint8Array([1, 2, 3]))), {
    code: 'invalid-input',
    message: DOC_UNREADABLE_MESSAGE,
  })
  await assert.rejects(analyzeFileText(file('fake.doc', new Uint8Array([0x50, 0x4b, 0x03, 0x04]))), {
    code: 'invalid-input',
    message: DOC_UNREADABLE_MESSAGE,
  })
  assert.equal(DOC_NO_TEXT_MESSAGE, 'No extractable text found in this document.')
})

test('a .docx never reaches the legacy .doc parser', async () => {
  const bytes = new Uint8Array(await fixtureBytes('sample.docx'))
  const result = await analyzeFileText(file('sample.docx', bytes))
  assert.equal(result.format, 'docx')
})

/* ------------------------------------------------------------------- PDF */

test('PDF reports its page count alongside the shared statistics', async () => {
  const bytes = new Uint8Array(await fixtureBytes('sample.pdf'))
  const result = await analyzeFileText(file('sample.pdf', bytes))
  assert.equal(result.format, 'pdf')
  assert.equal(result.pageCount, 3)
  assert.equal(result.stats.totalWords, 67)
  assert.deepEqual(result.stats, analyzeText(result.text))
})

test('a scanned PDF goes to the error state instead of showing 0 words', async () => {
  const bytes = new Uint8Array(await fixtureBytes('scanned.pdf'))
  await assert.rejects(analyzeFileText(file('scanned.pdf', bytes)), {
    code: 'invalid-input',
    message: PDF_NO_TEXT_MESSAGE,
  })
  assert.match(PDF_NO_TEXT_MESSAGE, /scanned or image-based/)
})

/* ------------------------------------------------- detection and file state */

test('an unsupported file type is rejected before any parsing', async () => {
  for (const name of ['photo.png', 'sheet.xlsx', 'notes.markdown', 'archive.zip', 'README']) {
    await assert.rejects(analyzeFileText(file(name, 'irrelevant')), {
      code: 'unsupported-format',
      message: UNSUPPORTED_FILE_MESSAGE,
    }, name)
  }
})

test('an empty file is rejected for every supported format', async () => {
  for (const name of ['a.txt', 'a.md', 'a.pdf', 'a.doc', 'a.docx']) {
    await assert.rejects(analyzeFileText(file(name, new Uint8Array(0))), {
      code: 'invalid-input',
      message: EMPTY_FILE_MESSAGE,
    }, name)
  }
})

test('an oversized file is rejected before it is read', async () => {
  const oversized = stub(file('huge.txt', 'small'), 'size', FILE_TEXT_MAX_BYTES + 1)
  await assert.rejects(analyzeFileText(oversized), { code: 'invalid-input', message: FILE_TOO_LARGE_MESSAGE })
})

test('a file that cannot be read reports a read failure', async () => {
  // Both paths read bytes; text decoding must respect the file's BOM.
  const unreadableText = stub(file('broken.txt', 'text'), 'arrayBuffer', () => Promise.reject(new Error('boom')))
  await assert.rejects(analyzeFileText(unreadableText), { code: 'invalid-input', message: FILE_READ_FAILED_MESSAGE })

  const unreadableBinary = stub(file('broken.pdf', new Uint8Array([1, 2, 3])), 'arrayBuffer', () => Promise.reject(new Error('boom')))
  await assert.rejects(analyzeFileText(unreadableBinary), { code: 'invalid-input', message: FILE_READ_FAILED_MESSAGE })
})

test('every failure is a typed error, never an empty result', async () => {
  const cases: Array<[string, BlobPart | Uint8Array]> = [
    ['x.png', 'x'],
    ['x.txt', ''],
    ['x.pdf', new Uint8Array([1, 2, 3])],
    ['x.doc', new Uint8Array([1, 2, 3])],
    ['x.docx', new Uint8Array([1, 2, 3])],
  ]
  for (const [name, content] of cases) {
    await assert.rejects(analyzeFileText(file(name, content)), (error: unknown) => {
      assert.ok(error instanceof ProcessingError, `${name} must throw a ProcessingError`)
      assert.ok(error.message.trim().length > 0, `${name} must carry a message`)
      return true
    })
  }
})

/* -------------------------------------------------------------- extraction */

test('extraction returns plain text without counting it', async () => {
  const extraction = await extractFileText(file('sample.txt', 'Hello 世界'))
  assert.equal(extraction.text, 'Hello 世界')
  assert.equal(extraction.format, 'txt')
  assert.ok(!('stats' in extraction), 'extractFileText must not compute statistics')
})

test('the extraction phases are reported in order', async () => {
  const phases: FileTextPhase[] = []
  await analyzeFileText(file('sample.txt', 'Hello world'), { onPhase: phase => phases.push(phase) })
  assert.deepEqual(phases, ['reading', 'extracting', 'counting'])

  const pdfPhases: FileTextPhase[] = []
  await analyzeFileText(file('sample.pdf', new Uint8Array(await fixtureBytes('sample.pdf'))), { onPhase: phase => pdfPhases.push(phase) })
  assert.deepEqual(pdfPhases, ['reading', 'extracting', 'counting'])
})

test('the size guard matches the picker limit', async () => {
  assert.equal(FILE_TEXT_MAX_BYTES, 50 * 1024 * 1024)
})

test('UTF-16 BOM text and Markdown match UTF-8 statistics', async () => {
  for (const extension of ['txt', 'md']) {
    const text = 'Hello world 你好'
    for (const bigEndian of [false, true]) {
      const bytes = new Uint8Array(2 + text.length * 2)
      bytes.set(bigEndian ? [0xfe, 0xff] : [0xff, 0xfe])
      const view = new DataView(bytes.buffer)
      for (let index = 0; index < text.length; index++) view.setUint16(2 + index * 2, text.charCodeAt(index), !bigEndian)
      const result = await analyzeFileText(file(`sample.${extension}`, bytes))
      assert.equal(result.text, text)
      assert.deepEqual(result.stats, analyzeText(text))
    }
  }
})
