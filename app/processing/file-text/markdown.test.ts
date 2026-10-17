import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { markdownToPlainText } from './markdown'

const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

test('strips heading marks and keeps the heading text', () => {
  assert.equal(markdownToPlainText('# Hello World'), 'Hello World')
  assert.equal(markdownToPlainText('## Second Level'), 'Second Level')
  assert.equal(markdownToPlainText('###### Deep'), 'Deep')
  assert.equal(markdownToPlainText('# Title #'), 'Title')
  // A `#` with no following space is not a heading, it is part of the word.
  assert.equal(markdownToPlainText('#hashtag'), '#hashtag')
})

test('drops setext underlines and thematic breaks', () => {
  assert.equal(markdownToPlainText('Heading\n==='), 'Heading')
  assert.equal(markdownToPlainText('Heading\n---'), 'Heading')
  assert.equal(markdownToPlainText('Above\n\n---\n\nBelow'), 'Above\n\nBelow')
})

test('removes emphasis, strong, and strikethrough markers', () => {
  assert.equal(markdownToPlainText('This is **important**.'), 'This is important.')
  assert.equal(markdownToPlainText('This is *also* fine.'), 'This is also fine.')
  assert.equal(markdownToPlainText('This is __bold__.'), 'This is bold.')
  assert.equal(markdownToPlainText('This is ~~gone~~.'), 'This is gone.')
  assert.equal(markdownToPlainText('Nested ***very*** strong.'), 'Nested very strong.')
  // Emphasis markers inside a word are not emphasis.
  assert.equal(markdownToPlainText('snake_case_name'), 'snake_case_name')
})

test('removes list markers, task markers, and blockquote markers', () => {
  assert.equal(markdownToPlainText('- One\n- Two'), 'One\nTwo')
  assert.equal(markdownToPlainText('* One\n+ Two'), 'One\nTwo')
  assert.equal(markdownToPlainText('1. One\n2. Two'), 'One\nTwo')
  assert.equal(markdownToPlainText('- [x] Done\n- [ ] Todo'), 'Done\nTodo')
  assert.equal(markdownToPlainText('> Quoted text'), 'Quoted text')
  assert.equal(markdownToPlainText('> Nested\n>> Deeper'), 'Nested\nDeeper')
})

test('keeps link and image labels but drops their targets', () => {
  assert.equal(markdownToPlainText('[Webify](https://example.com)'), 'Webify')
  assert.equal(markdownToPlainText('![Logo](https://example.com/logo.png)'), 'Logo')
  assert.equal(markdownToPlainText('[Webify][ref]'), 'Webify')
  assert.equal(markdownToPlainText('<https://example.com>'), 'https://example.com')
  assert.equal(markdownToPlainText('<me@example.com>'), 'me@example.com')
})

test('drops reference definitions and HTML comments', () => {
  assert.equal(markdownToPlainText('[ref]: https://example.com\nText'), 'Text')
  assert.equal(markdownToPlainText('Before<!-- hidden -->After'), 'BeforeAfter')
  assert.equal(markdownToPlainText('<div>Inner</div>'), 'Inner')
  // A bare comparison is text, not a tag.
  assert.equal(markdownToPlainText('a < b and c > d'), 'a < b and c > d')
})

test('keeps code fence contents but drops the fence markers', () => {
  assert.equal(markdownToPlainText('```js\nconst a = 1\n```'), 'const a = 1')
  assert.equal(markdownToPlainText('~~~\nplain\n~~~'), 'plain')
  // Markdown-looking text inside a fence is text.
  assert.equal(markdownToPlainText('```\n# not a heading\n**not bold**\n```'), '# not a heading\n**not bold**')
})

test('unwraps table rows and drops the delimiter row', () => {
  assert.equal(markdownToPlainText('| A | B |\n| --- | --- |\n| 1 | 2 |'), 'A B\n1 2')
})

test('honours backslash escapes instead of treating them as emphasis', () => {
  assert.equal(markdownToPlainText('\\*not bold\\*'), '*not bold*')
  assert.equal(markdownToPlainText('\\_not italic\\_'), '_not italic_')
  assert.equal(markdownToPlainText('\\# not a heading'), '# not a heading')
  assert.equal(markdownToPlainText('a \\| b'), 'a | b')
})

test('decodes HTML entities, including numeric ones', () => {
  assert.equal(markdownToPlainText('Tom &amp; Jerry'), 'Tom & Jerry')
  assert.equal(markdownToPlainText('A &lt; B'), 'A < B')
  assert.equal(markdownToPlainText('&hellip; &mdash;'), '… —')
  assert.equal(markdownToPlainText('&#65;&#x42;'), 'AB')
  // An escaped ampersand stays an entity rather than being decoded twice.
  assert.equal(markdownToPlainText('\\&amp;'), '&amp;')
})

test('collapses runs of blank lines and trims the result', () => {
  assert.equal(markdownToPlainText('One\n\n\n\nTwo'), 'One\n\nTwo')
  assert.equal(markdownToPlainText('\n\n  Text  \n\n'), 'Text')
})

test('returns an empty string for empty, whitespace-only, or syntax-only input', () => {
  assert.equal(markdownToPlainText(''), '')
  assert.equal(markdownToPlainText('   \n\t\n'), '')
  assert.equal(markdownToPlainText('---'), '')
  assert.equal(markdownToPlainText('#'), '')
  assert.equal(markdownToPlainText('<!-- only a comment -->'), '')
})

test('normalizes Windows and old macOS line endings', () => {
  assert.equal(markdownToPlainText('# Title\r\n\r\nBody'), 'Title\n\nBody')
  assert.equal(markdownToPlainText('# Title\rBody'), 'Title\nBody')
})

test('the fixture reduces to prose with no Markdown punctuation left', () => {
  return fixture('sample.md').then((source) => {
    const text = markdownToPlainText(source)
    assert.doesNotMatch(text, /^\s*#/m, 'no ATX heading marks')
    assert.doesNotMatch(text, /\*\*|~~/, 'no emphasis markers')
    assert.doesNotMatch(text, /^\s*[-*+]\s/m, 'no list bullets')
    assert.doesNotMatch(text, /^\s*\d+\.\s/m, 'no ordered list numbers')
    assert.doesNotMatch(text, /^\s*>/m, 'no blockquote markers')
    assert.doesNotMatch(text, /\|/, 'no table pipes')
    assert.doesNotMatch(text, /```|~~~/, 'no fence markers')
    assert.doesNotMatch(text, /https?:\/\/example\.com\/?[)\s]*$/m, 'no link targets')
    assert.doesNotMatch(text, /&(?:amp|lt|gt|hellip|mdash);/, 'no undecoded entities')
  })
})

test('the fixture counts the same as its plain text equivalent', () => {
  const plain = [
    'File Word Counter',
    '',
    'Count words in a Markdown file without counting the syntax.',
    '',
    'Why it matters',
    '',
    'Heading marks are not words.',
    'Bold and italic markers are not words either.',
    'Links keep their label, not their URL.',
    '',
    'Blockquotes are read as ordinary text.',
    '',
    'Code fences keep their contents, but the fence markers are dropped.',
    '',
    'Column Meaning',
    'Words English words',
    '',
    'Ordered lists lose their numbers.',
    'Task markers disappear too.',
    '',
    'Done item',
    'Pending item',
    '',
    'Final line with an escaped *asterisk* and an entity: &.',
  ].join('\n')
  return fixture('sample.md').then((source) => {
    assert.equal(markdownToPlainText(source), plain)
  })
})

test('invalid numeric entities do not abort extraction', () => {
  for (const entity of ['&#99999999;', '&#x110000;', '&#0;', '&#xD800;', '&#999999999999999999999999999;']) {
    assert.equal(markdownToPlainText(`Hello ${entity} world`), 'Hello \uFFFD world')
  }
  assert.equal(markdownToPlainText('&#65; &#x1F600;'), 'A 😀')
})
