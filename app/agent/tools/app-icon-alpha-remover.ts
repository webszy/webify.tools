import { iconBackgrounds, PNG_MAX_BYTES, PNG_MAX_DIMENSION, PNG_MAX_PIXELS } from '../../processing/png/limits'
import { downloadCurrent, hexColor, imagePermissions, openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

export const appIconAlphaRemoverDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'stagedDownload', 'pngStructure'],
  inputs: {
    file: {
      ...imageTransformInput.inputs.file, mimeTypes: ['image/png'], maxBytes: PNG_MAX_BYTES,
      maxDimension: PNG_MAX_DIMENSION, maxPixels: PNG_MAX_PIXELS, checkCrc: true,
    },
  },
  parameters: {
    background: {
      type: 'enum', required: true,
      options: [
        { value: 'white', target: 'background-white', readBack: 'option-white', color: iconBackgrounds.white },
        { value: 'black', target: 'background-black', readBack: 'option-black', color: iconBackgrounds.black },
        { value: 'custom', target: 'background-custom', readBack: 'option-custom' },
      ],
    },
    hex: { ...hexColor, digits: [3, 6], hash: 'optional', when: 'customBackground', requiredWhenApplicable: true },
  },
  steps: [
    imagePermissions,
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 40000,
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingDimensions', 'noError'],
      remember: ['inputWidth', 'inputHeight', 'alphaStatus', 'effectiveColor'],
    },
    { action: 'set_parameter', parameter: 'background', commit: 'clickOption', trigger: 'onEffectiveChange', require: ['supportedOption', 'checkedOption'] },
    { action: 'set_parameter', parameter: 'hex', when: 'customBackground', target: 'background-hex', commit: 'blur', trigger: 'onEffectiveChange' },
    { action: 'verify', readBack: ['effectiveBackground', 'effectiveColor'], require: ['sameInputRevision', 'confirmedParameters'], remember: ['executionId'] },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 40000,
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedColor', 'appliedWidth', 'appliedHeight', 'appliedFormat', 'outputBytes', 'outcome'],
    },
    downloadCurrent,
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingSignature', 'matchingMime', 'matchingOutputBytes', 'decodedDimensions',
        'pngStructureAndCrc', 'opaqueRgb8', 'compositePixels', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'rgb_png', mimeType: 'image/png',
    sameDimensions: true, bitDepth: 8, colorType: 2, transparencyChunk: false,
  },
} as const
