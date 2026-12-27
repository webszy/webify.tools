import { compressionMimeTypes } from '../../processing/image-compression/constraints'
import {
  MAX_DIMENSION, MAX_PIXELS, MAX_TARGET_BYTES, MIN_EDGE, MIN_TARGET_BYTES,
  RESIZE_SCALES, TARGET_KILOBYTE, TARGET_MEGABYTE,
} from '../../processing/target-size/constants'
import { TARGET_FRACTION_DIGITS } from '../../processing/target-size/units'
import { downloadCurrent, hexColor, submitParameters } from '../steps'
import { imageTransformInput, selectImageSteps } from './image-transform'

export const compressImageToTargetSizeDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload'],
  inputs: { file: { ...imageTransformInput.inputs.file, maxDimension: MAX_DIMENSION, maxPixels: MAX_PIXELS } },
  parameters: {
    target: {
      type: 'fileSize', required: true, minBytes: MIN_TARGET_BYTES, maxBytes: MAX_TARGET_BYTES,
      bytesPerUnit: { kb: TARGET_KILOBYTE, mb: TARGET_MEGABYTE }, maxFractionDigits: TARGET_FRACTION_DIGITS,
      normalize: 'roundNearestByte',
    },
    format: { type: 'enum', options: ['keep', ...compressionMimeTypes], default: 'keep' },
    allowResize: { type: 'boolean', default: false, scales: RESIZE_SCALES, minEdge: MIN_EDGE },
    background: { ...hexColor, digits: [6], when: 'jpegWithPossibleTransparency', explicitConsent: true },
  },
  steps: [
    ...selectImageSteps,
    { action: 'set_parameter', parameter: 'target.amount', target: 'target-amount', commit: 'fill' },
    { action: 'set_parameter', parameter: 'target.unit', target: 'target-unit', commit: 'select' },
    { action: 'set_parameter', parameter: 'format', target: 'output-format', commit: 'select' },
    { action: 'set_parameter', parameter: 'allowResize', target: 'allow-resize', commit: 'check' },
    { action: 'set_parameter', parameter: 'background', target: 'background', when: 'jpegWithPossibleTransparency', commit: 'fill' },
    {
      action: 'verify',
      readBack: ['target-amount', 'target-unit', 'output-format', 'allow-resize', 'effectiveTargetBytes', 'effectiveFormat', 'effectiveAllowResize', 'mayBeTransparent'],
      whenApplicable: ['background', 'effectiveBackground'],
      require: ['requestedTargetBytes', 'authorizedFormat', 'authorizedResize', 'authorizedBackground'],
    },
    submitParameters,
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 90000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedTargetBytes', 'appliedFormat', 'appliedAllowResize', 'appliedWidth', 'appliedHeight', 'outputBytes', 'resized', 'preservedOriginalBytes', 'outcome'],
      whenApplicable: ['appliedBackground'],
      stopIfMissed: ['outputBytes', 'failureReason'],
    },
    downloadCurrent,
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingSignature', 'matchingMime', 'decodedDimensions', 'authorizedResize', 'authorizedBackground',
        'matchingOutputBytes', 'atMostTargetBytes', 'byteIdenticalIfPreserved', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'achieved', missed: 'stop',
    preservedOriginalBytes: 'unchangedOnly', furtherCompressionRequired: 'stopIfNotSmaller',
  },
} as const
