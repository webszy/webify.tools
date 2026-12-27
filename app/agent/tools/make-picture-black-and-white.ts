import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE, BLACK_WHITE_PREVIEW_SIDE, BLACK_WHITE_THRESHOLD } from '../../processing/black-and-white/constraints'
import { generateDownload, imagePermissions, openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

export const makePictureBlackAndWhiteDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload'],
  inputs: {
    file: {
      ...imageTransformInput.inputs.file,
      maxBytes: BLACK_WHITE_MAX_BYTES, maxDimension: BLACK_WHITE_MAX_SIDE, maxPixels: BLACK_WHITE_MAX_PIXELS,
    },
  },
  parameters: {
    mode: {
      type: 'enum', default: 'grayscale',
      options: [
        { value: 'grayscale', target: 'mode-grayscale', readBack: 'option-grayscale' },
        { value: 'binary', target: 'mode-binary', readBack: 'option-binary' },
      ],
    },
    threshold: { type: 'integer', when: 'binary', ...BLACK_WHITE_THRESHOLD },
    format: {
      type: 'enum', default: 'image/png',
      options: [
        { value: 'image/png', target: 'format-png', readBack: 'option-png', alpha: 'preserve' },
        { value: 'image/jpeg', target: 'format-jpeg', readBack: 'option-jpeg', alpha: 'whiteBackground' },
        { value: 'image/webp', target: 'format-webp', readBack: 'option-webp', alpha: 'preserve' },
      ],
    },
  },
  steps: [
    imagePermissions,
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'ready', whileState: 'reading', timeoutMs: 90000,
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingDimensions', 'noResult'],
      remember: ['inputRevision', 'inputType', 'inputWidth', 'inputHeight', 'executionId'],
    },
    { action: 'set_parameter', parameter: 'mode', commit: 'clickOption', trigger: 'onEffectiveChange', require: ['supportedOption', 'checkedOption'] },
    { action: 'set_parameter', parameter: 'threshold', when: 'binary', target: 'threshold', commit: 'rangeInput', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'format', commit: 'clickOption', trigger: 'onEffectiveChange', require: ['supportedOption', 'checkedOption'] },
    {
      action: 'verify', readBack: ['effectiveMode', 'effectiveFormat'], whenApplicable: ['threshold', 'effectiveThreshold'],
      require: ['sameInputRevision', 'confirmedParameters'],
    },
    {
      action: 'wait_for', state: 'ready', whileState: 'processing', timeoutMs: 90000,
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters', 'noResult'],
    },
    {
      action: 'verify', targets: ['preview', 'download'], readBack: ['effectiveMode', 'effectiveFormat', 'previewState', 'appliedMode', 'appliedFormat'],
      whenApplicable: ['threshold', 'effectiveThreshold', 'appliedThreshold'], remember: ['executionId'],
    },
    generateDownload,
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 90000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedMode', 'appliedFormat', 'appliedWidth', 'appliedHeight', 'outcome'],
      whenApplicable: ['appliedThreshold'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingSignature', 'matchingMime', 'decodedDimensions', 'fullResolution',
        'rec709LinearSrgb', 'inclusiveThresholdIfBinary', 'matchingAlphaPolicy', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'generated', sameDimensions: true,
    previewMaxDimension: BLACK_WHITE_PREVIEW_SIDE, alpha: 'asSelectedOption',
  },
} as const
