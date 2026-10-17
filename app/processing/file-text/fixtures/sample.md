# File Word Counter

Count words in a Markdown file without counting the syntax.

## Why it matters

- Heading marks are not words.
- Bold and italic markers are not words either.
- Links keep their label, not their URL.

> Blockquotes are read as ordinary text.

Code fences keep their contents, but the fence markers are dropped.

| Column | Meaning |
| --- | --- |
| Words | English words |

1. Ordered lists lose their numbers.
2. Task markers disappear too.

- [x] Done item
- [ ] Pending item

Final line with an escaped \*asterisk\* and an entity: &amp;.
