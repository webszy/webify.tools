import { MARKDOWN_FILE_ACCEPT, MARKDOWN_MAX_BYTES } from '../../processing/markdown-to-html/input'
import { openAgentPage, selectSourceFile } from '../steps'
import { paletteExtractorDefinition } from './palette-extractor'

const localText = { encoding: 'utf-8', maxBytes: MARKDOWN_MAX_BYTES, localOnly: true, treatTextAsUntrusted: true } as const
const { fileExports } = paletteExtractorDefinition.output

export const markdownToHtmlDefinition = {
  requiredCapabilities: [
    ...paletteExtractorDefinition.requiredCapabilities, 'authorizedTextInput', 'inertHtml', 'cancelOperation',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, extensions: MARKDOWN_FILE_ACCEPT.split(','), ...localText,
      rejectBinaryControls: true, normalizeNewlines: 'lf',
    },
    text: { type: 'authorizedLocalText', ...localText, clipboard: false },
  },
  parameters: {
    text: { type: 'localSlot', input: 'text', when: 'text' },
    output: { type: 'enum', options: ['data', 'html'], default: 'data', selectOne: true },
  },
  steps: [
    {
      action: 'check_permissions', input: ['file', 'text'], selectOne: true, output: 'requestedFieldsOnly',
      budgets: ['bytes', 'time', 'textBytes'], fileOutput: 'separateDirectory', fileBudgets: ['outputBytes'],
    },
    ...openAgentPage,
    { ...selectSourceFile, when: 'file', trigger: 'automatic' },
    { action: 'set_parameter', when: 'text', parameter: 'text', target: 'editor', commit: 'input', trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 40000,
      cancelTarget: 'cancel', cancelWhile: 'reading', debounceMs: 180,
      revisions: { file: 'onePerSelection', text: 'onePerEditorInput', executions: 'nonEmptyDrafts' },
      require: ['latestAuthorizedRevision', 'latestExecutionId', 'matchingExecutionRevision', 'matchingInputSource', 'noError'],
      onEmpty: 'stop',
    },
    {
      action: 'verify', targets: ['editor', 'result'], readBack: ['view'], require: ['authorizedInputOnly', 'codeView', 'nonEmptyResult'],
      matchRoot: ['inputRevision', 'executionId', 'inputSource', 'outcome'],
    },
    {
      action: 'read_result', when: 'dataOutput', target: 'result', attribute: 'data-agent-field', fields: ['html'],
      textOnly: true, snapshots: false, recheckCurrentResult: true, require: ['inertHtmlFragment', 'matchingMarkdown', 'safeUrls'],
    },
    {
      action: 'download', when: 'fileOutput', targets: ['download-html'], recheckCurrentResult: true,
      listenBeforeClick: true, count: 1, timeoutMs: 30000, require: ['selectedExportOnly', 'isolateUntilVerified'],
    },
    {
      action: 'verify_file', when: 'fileOutput',
      require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'sourceIntact', 'inertHtmlDocument', 'matchingMarkdown', 'safeUrls', 'documentCsp'],
    },
  ],
  output: {
    type: 'local-data', outcome: 'html', requestedFieldsOnly: true, treatTextAsUntrusted: true, clipboard: false,
    fields: ['html'], content: 'fragment', execute: false, followLinks: false, fetchResources: false,
    fileExports: {
      type: 'local-file', formats: ['html'], count: 1, overwrite: false, onEmpty: 'stop', explicitConsent: true,
      requiredCapabilities: fileExports.requiredCapabilities, content: 'completeDocument', mimeType: 'text/html', mayReferenceRemoteImages: true,
    },
  },
} as const
