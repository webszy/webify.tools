import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE } from '../../processing/black-and-white/constraints'
import { colorCounts, colorFormats } from '../../processing/palette/colors'
import { exportFormats, paletteDefaults, palettePngLayout, SAMPLE_SIDE, WHITE_THRESHOLD } from '../../processing/palette/constraints'
import { openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

export const paletteExtractorDefinition = {
  requiredCapabilities: ['isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'formControls', 'scopedTextRead', 'boundedWait'],
  inputs: {
    file: {
      ...imageTransformInput.inputs.file,
      maxBytes: BLACK_WHITE_MAX_BYTES, maxDimension: BLACK_WHITE_MAX_SIDE, maxPixels: BLACK_WHITE_MAX_PIXELS,
    },
  },
  parameters: {
    count: { type: 'enum', options: colorCounts, default: paletteDefaults.count },
    ignoreWhite: { type: 'boolean', default: paletteDefaults.ignoreWhite, minEachChannel: WHITE_THRESHOLD },
    format: { type: 'enum', options: colorFormats, default: paletteDefaults.format, when: 'dataOutput' },
    output: { type: 'enum', options: ['data', ...exportFormats], default: 'data', selectOne: true },
  },
  steps: [
    {
      action: 'check_permissions', input: 'file', output: 'requestedFieldsOnly', budgets: ['bytes', 'pixels', 'time', 'textBytes'],
      fileOutput: 'separateDirectory', fileBudgets: ['outputBytes'],
    },
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 40000,
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingDimensions', 'noError'],
      remember: ['inputRevision', 'executionId'],
    },
    { action: 'set_parameter', parameter: 'count', target: 'color-count', commit: 'select', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'ignoreWhite', target: 'ignore-white', commit: 'check', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'format', target: 'color-format', commit: 'select', when: 'dataOutput', trigger: 'displayOnly' },
    {
      action: 'verify', readBack: ['effectiveCount', 'effectiveIgnoreWhite', 'effectiveFormat'],
      require: ['sameInputRevision', 'confirmedParameters'], fileOutputRequiresFormat: 'hex', remember: ['executionId'],
    },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 40000,
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result'],
      matchRoot: ['inputRevision', 'executionId', 'appliedCount', 'appliedIgnoreWhite', 'appliedFormat', 'resultCount', 'outcome'],
    },
    {
      action: 'read_result', target: 'result', attribute: 'data-agent-member', firstId: 1, length: 'resultCount',
      textOnly: true, snapshots: false, recheckCurrentResult: true, fileVerificationOnly: 'hex',
    },
    {
      action: 'download', when: 'fileOutput', targets: exportFormats.map(kind => `download-${kind}`),
      recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000,
      require: ['selectedExportOnly', 'nonEmptyList', 'isolateUntilVerified'],
    },
    {
      action: 'verify_file', when: 'fileOutput',
      require: ['downloadCompleted', 'matchingFormat', 'matchingCount', 'matchingOrderedColors', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
      css: 'inertUtf8Declarations', json: 'parsedColorsAndDominant', png: 'decodedSwatches',
    },
  ],
  output: {
    type: 'local-data', outcomes: ['palette', 'empty'], requestedFieldsOnly: true, treatTextAsUntrusted: true, clipboard: false,
    list: { itemType: 'colorText', format: 'format', ordered: true, minItems: 0, maxItems: Math.max(...colorCounts), limit: 'count', pad: false },
    sampleMaxDimension: SAMPLE_SIDE,
    fileExports: {
      type: 'local-file', formats: exportFormats, count: 1, overwrite: false, onEmpty: 'stop', explicitConsent: true,
      requiredCapabilities: ['downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'stagedDownload'],
      pngCapabilities: ['imageDecode'], png: palettePngLayout,
    },
  },
} as const
