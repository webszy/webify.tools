import { ProcessingError } from '../errors'
import { extractLegacyDocText } from '../file-text/doc'
import { DOC_UNREADABLE_MESSAGE, VIEWER_NO_CONTENT_MESSAGE } from './messages'
import type { DocTextBlock } from './types'

/**
 * Legacy `.doc` → safe text blocks.
 *
 * `.doc` is the highest-risk format the viewer accepts: a Word 97–2003 file is an
 * OLE2 compound container that can carry VBA macros, OLE objects, embedded
 * executables, external links and field codes. None of it is reachable here, and
 * the reason is structural rather than a filter:
 *
 *   the parser opens exactly two streams — `WordDocument` for the body bytes and
 *   `0Table`/`1Table` for the piece table — and nothing else. Macros live in the
 *   `Macros`/`VBA` storage, OLE objects in `ObjectPool`, embedded packages in
 *   their own streams. Those bytes are never read, so "do not execute" is enforced
 *   by never looking, not by recognising a pattern and refusing it.
 *
 * Field codes are handled by keeping the field's *result* text and discarding the
 * code that produced it: `{ HYPERLINK "http://…" }` contributes whatever it
 * displays and nothing that could act on it. Encrypted documents fail closed.
 *
 * The parser itself lives in `../file-text/doc` and is shared with the File Word
 * Counter rather than copied, so there is one implementation of the piece-table
 * walk and one place for a bug to be fixed. This module adds only the step that
 * turns its text into blocks.
 */

/** OLE2 compound file signature: `D0 CF 11 E0 A1 B1 1A E1`. */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

function hasOleSignature(bytes: Uint8Array): boolean {
  return bytes.length >= OLE_SIGNATURE.length && OLE_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

/**
 * Split cleaned body text into blocks.
 *
 * Word marks both paragraph ends and in-line breaks in ways the cleaner reduces to
 * a newline, so each line becomes its own block. That is the honest granularity
 * for this format: character-level formatting would need the `CHPX`/`PAPX` property
 * runs, and guessing at structure from spacing would be inventing layout the file
 * does not state.
 */
export function toTextBlocks(text: string): DocTextBlock[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map(line => ({ type: 'paragraph' as const, text: line }))
}

export async function parseLegacyDoc(bytes: Uint8Array): Promise<DocTextBlock[]> {
  if (!bytes.length) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
  if (!hasOleSignature(bytes)) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  const text = await extractLegacyDocText(bytes)
  const blocks = toTextBlocks(text)
  if (!blocks.length) throw new ProcessingError('invalid-input', VIEWER_NO_CONTENT_MESSAGE)
  return blocks
}
