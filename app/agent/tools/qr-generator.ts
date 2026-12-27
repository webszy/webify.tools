import { QR_ERROR_CORRECTION, QR_MAX_UTF16, QR_PNG_SIZE, QR_TEXT_FILE_MAX_BYTES, QR_DEBOUNCE_MS } from '../../processing/qr-generator/limits'
import { openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

const formats = ['png', 'svg'] as const
const payload = {
  localOnly: true, treatTextAsUntrusted: true, maxUtf16: QR_MAX_UTF16, prefilterOnly: true,
  trim: false, unicodeNormalization: 'none', requireEncoderSuccess: true,
} as const
const downloads = ['download-png', 'download-svg'] as const

export const qrGeneratorDefinition = {
  requiredCapabilities: [
    ...imageTransformInput.requiredCapabilities, 'authorizedTextInput', 'boundedWait', 'stagedDownload',
    'pngStructure', 'inertSvg', 'offlineQrDecode',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, extensions: ['.txt'], maxBytes: QR_TEXT_FILE_MAX_BYTES,
      encoding: 'utf-8', fatal: true, stripLeadingBom: true, rejectBinaryControls: true, rejectPdfHeader: true,
      normalizeNewlines: 'preserve', ...payload,
    },
    text: { type: 'authorizedLocalText', clipboard: false, normalizeNewlines: 'lf', ...payload },
  },
  parameters: {
    text: { type: 'localSlot', input: 'text', when: 'text' },
    output: { type: 'enum', options: formats, required: true, selectOne: true },
  },
  steps: [
    {
      action: 'check_permissions', input: ['file', 'text'], selectOne: true, output: 'separateDirectory',
      budgets: ['bytes', 'time', 'textBytes', 'outputBytes', 'pixels'],
    },
    ...openAgentPage,
    { ...selectSourceFile, when: 'file', trigger: 'automatic' },
    { action: 'set_parameter', when: 'text', parameter: 'text', target: 'editor', commit: 'input', trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 40000,
      debounceMs: QR_DEBOUNCE_MS, onEmpty: 'stop',
      revisions: { file: 'onePerSelection', text: 'onePerEditorInput', executions: 'nonEmptyDrafts' },
      require: ['latestAuthorizedRevision', 'latestExecutionId', 'matchingExecutionRevision', 'matchingInputSource', 'noError'],
    },
    {
      action: 'verify', targets: ['result', ...downloads], matchRoot: ['inputRevision', 'executionId', 'inputSource', 'outcome'],
    },
    {
      action: 'download', targets: downloads, recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000,
      require: ['selectedExportOnly', 'isolateUntilVerified'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingFormat', 'decodedDimensions', 'offlineQrDecode', 'matchingPayloadBytes', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
      png: 'pngStructure', svg: 'inertSvg', followLinks: false, execute: false, logPayload: false,
    },
  ],
  output: {
    type: 'local-file', formats, count: 1, outcome: 'qr', overwrite: false, width: QR_PNG_SIZE, height: QR_PNG_SIZE,
    errorCorrection: QR_ERROR_CORRECTION, encoding: 'utf-8', encrypted: false,
  },
} as const
