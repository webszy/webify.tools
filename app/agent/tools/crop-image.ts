import { cropFormats, cropQuality, cropRatios, MAX_CROP_DIMENSION, MAX_CROP_PIXELS, MIN_CROP_EDGE } from '../../processing/image-crop/constraints'
import { generateDownload } from '../steps'
import { imageTransformInput, selectImageSteps } from './image-transform'

export const cropImageDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'stagedDownload', 'sourcePixelComparison'],
  inputs: {
    file: { ...imageTransformInput.inputs.file, maxDimension: MAX_CROP_DIMENSION, maxPixels: MAX_CROP_PIXELS },
  },
  parameters: {
    ratio: {
      type: 'enum', default: 'free',
      options: cropRatios.map(({ id, aspect }) => ({ value: id, aspect, target: 'ratio-' + id, readBack: 'ratio-option-' + id })),
    },
    rectangle: {
      type: 'sourcePixelRectangle', required: true, explicitRegion: true, source: 'decodedOrientedImage',
      origin: 'topLeft', axes: 'rightDown', unit: 'pixels', fields: ['x', 'y', 'width', 'height'],
      integerOnly: true, minOffset: 0, minEdge: MIN_CROP_EDGE, limitMinEdgeToSource: true,
      bounds: 'exclusiveRightBottom', validateAfter: 'allFields', onConflict: 'stop', requireExactAspect: true,
    },
    format: {
      type: 'enum', required: true,
      options: cropFormats.map(({ id, mimeType }) => ({
        value: id, mimeType, target: 'format-' + id, readBack: 'format-option-' + id,
        alpha: mimeType === 'image/jpeg' ? 'whiteBackground' : 'preserve',
      })),
    },
    quality: { type: 'integer', ...cropQuality, whenMime: cropFormats.filter(item => item.id !== 'png').map(item => item.mimeType) },
  },
  steps: [
    ...selectImageSteps,
    { action: 'verify', require: ['explicitSourceRectangle', 'withinSourceBounds', 'matchingAspect', 'noRoundingOrClamping'] },
    { action: 'set_parameter', parameter: 'ratio', commit: 'clickOption', require: ['supportedOption', 'checkedOption'] },
    { action: 'set_parameter', parameter: 'rectangle.width', target: 'crop-width', commit: 'fill' },
    { action: 'set_parameter', parameter: 'rectangle.height', target: 'crop-height', commit: 'fill' },
    { action: 'set_parameter', parameter: 'rectangle.x', target: 'crop-x', commit: 'fill' },
    { action: 'set_parameter', parameter: 'rectangle.y', target: 'crop-y', commit: 'fill' },
    { action: 'set_parameter', parameter: 'format', commit: 'clickOption', require: ['supportedOption', 'checkedOption'] },
    { action: 'set_parameter', parameter: 'quality', when: 'lossyOutput', target: 'quality', commit: 'rangeInput', ifOmitted: 'verifyDefault' },
    {
      action: 'verify', targets: ['preview', 'crop-region', 'download'],
      readBack: ['effectiveX', 'effectiveY', 'effectiveWidth', 'effectiveHeight', 'effectiveRatio', 'effectiveFormat'],
      whenApplicable: ['quality', 'effectiveQuality'], remember: ['executionId'],
      require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters', 'exactSourceRectangle', 'noResult'],
    },
    generateDownload,
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: generateDownload.timeoutMs,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedX', 'appliedY', 'appliedWidth', 'appliedHeight', 'appliedRatio', 'appliedFormat', 'outputBytes', 'outcome'],
      whenApplicable: ['appliedQuality'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingSignature', 'matchingMime', 'matchingOutputBytes', 'decodedDimensions',
        'matchingOrientedSourcePixels', 'matchingAlphaPolicy', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: { type: 'local-file', count: 1, overwrite: false, outcome: 'cropped', alpha: 'asSelectedOption' },
} as const
