import { FILE_TEXT_FORMATS, FILE_TEXT_MAX_BYTES } from '../../processing/file-text/types'
import { EMPTY_TEXT_STATS, LARGE_THROTTLE_THRESHOLD, THROTTLE_THRESHOLD, type TextStats } from '../../processing/text-stats/types'
import { openAgentPage, selectSourceFile } from '../steps'
import { exifViewerDefinition } from './exif-viewer'

const units = {
  totalWords: 'words', chineseCharacters: 'Han', englishWords: 'words', numericTokens: 'tokens',
  characters: 'graphemes', charactersWithoutSpaces: 'graphemes', sentences: 'sentences',
  paragraphs: 'paragraphs', lines: 'lines', readingSeconds: 'seconds',
} as const satisfies Record<keyof TextStats, string>
const metrics = Object.keys(EMPTY_TEXT_STATS) as (keyof TextStats)[]
const fileMetrics = [...metrics, 'pageCount'] as const
const fields = { ...exifViewerDefinition.parameters.fields, allowed: metrics }
const verify = { action: 'verify', targets: ['result'], matchRoot: ['inputRevision', 'executionId', 'outcome'] } as const
const read = {
  action: 'read_result', target: 'result', fields: metrics, selection: 'fields', attribute: 'data-agent-field',
  valueAttribute: 'data-agent-value', numeric: 'nonNegativeSafeInteger', decimal: ['readingSeconds'], recheckCurrentResult: true, snapshots: false,
} as const
const output = {
  type: 'local-data', outcome: 'stats', requestedFieldsOnly: true, units, clipboard: false,
  missing: 'stop', readingTime: 'estimate',
} as const

export const wordCounterDefinition = {
  requiredCapabilities: ['isolatedLocalBrowser', 'restrictedNetwork', 'authorizedTextInput', 'domAttributes', 'boundedWait', 'numericFields'],
  inputs: {
    text: {
      type: 'authorizedLocalText', localOnly: true, clipboard: false, treatTextAsUntrusted: true,
      normalizeNewlines: 'lf', allowEmpty: true, trim: false,
    },
  },
  parameters: { text: { type: 'localSlot', input: 'text' }, fields },
  steps: [
    { action: 'check_permissions', input: 'text', output: 'requestedFieldsOnly', budgets: ['time', 'textBytes'] },
    ...openAgentPage,
    { action: 'set_parameter', parameter: 'text', target: 'editor', commit: 'input', trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 40000,
      revisions: 'editorSnapshot', scheduling: {
        default: 'synchronous', unit: 'utf16', throttleFrom: THROTTLE_THRESHOLD, longThrottleFrom: LARGE_THROTTLE_THRESHOLD,
      },
      require: ['latestAuthorizedRevision', 'latestExecutionId', 'matchingExecutionRevision', 'noError'],
    },
    verify, read,
  ],
  output,
} as const

export const fileTextCountDefinition = {
  requiredCapabilities: ['isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'boundedWait', 'numericFields'],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, maxBytes: FILE_TEXT_MAX_BYTES,
      formats: FILE_TEXT_FORMATS, extensions: FILE_TEXT_FORMATS.map(format => '.' + format),
    },
  },
  parameters: { fields: { ...fields, allowed: fileMetrics } },
  steps: [
    { action: 'check_permissions', input: 'file', output: 'requestedFieldsOnly', budgets: ['bytes', 'time', 'textBytes'] },
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 90000,
      phases: ['reading', 'extracting', 'counting'], onError: 'stop', reasonAttribute: 'data-agent-reason',
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingFormat', 'noError'],
    },
    verify,
    { ...read, fields: fileMetrics, whenFormat: { pageCount: 'pdf' }, notApplicable: 'absent' },
  ],
  output: {
    ...output, units: { ...units, pageCount: 'pages' }, returnExtractedText: false, ocr: false,
    stopWithoutCounts: ['empty', 'no_text', 'unreadable', 'encrypted', 'too_large', 'unsupported', 'read_failed', 'invalid_input'],
  },
} as const
