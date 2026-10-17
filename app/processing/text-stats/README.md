# Text statistics

Pure TypeScript text analysis shared by text tools. No Vue, no registry, no
browser state, no network, no storage: `analyzeText(text)` is synchronous and
returns the same result for the same input.

```ts
import { analyzeText } from '~/processing/text-stats/analyze'

const stats = analyzeText(textarea.value)
stats.totalWords // Chinese characters + English words + numeric tokens
```

## Counting rules

| Metric | Rule |
| --- | --- |
| `chineseCharacters` | One `\p{Script=Han}` character each, simplified or traditional. Chinese punctuation is not counted. |
| `englishWords` | Latin-script words. Internal apostrophes (`don't`, `don’t`) and hyphens (`state-of-the-art`) stay one word. Dashes separate. |
| `numericTokens` | `2026`, `3.50`, `1,234`. Numbers are not English words. |
| `totalWords` | `chineseCharacters + englishWords + numericTokens`, so nothing is counted twice. |
| `characters` | Unicode grapheme clusters via `Intl.Segmenter`; CRLF is one cluster, so `\n` and `\r\n` agree. Emoji sequences and combining marks are one character. |
| `charactersWithoutSpaces` | The same clusters with every `\p{White_Space}` cluster removed. |
| `sentences` | Runs of `. ! ? … 。 ！ ？ ．` count once, a decimal point is not a break, and trailing text without punctuation still counts. |
| `paragraphs` | Non-empty blocks separated by a blank line. |
| `lines` | Physical lines after normalizing `\r\n` and `\r`; empty lines are included, empty input is `0`. |
| `readingSeconds` | English words at 200 wpm plus Han characters at 300 cpm. |

Long text stays responsive because the `Intl.Segmenter` instance is created once
and reused. Callers with very large inputs may still throttle UI updates.

`analyzeText(text, { segmenter })` accepts an injected `GraphemeSegmenter` for
tests; `null` selects the code-point fallback used when `Intl.Segmenter` is
unavailable.

Run `pnpm test:text-stats` for the actual behaviour, including emoji clusters,
mixed Chinese/English input, both line-ending styles and a long-input timing
check.
