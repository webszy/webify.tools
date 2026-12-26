import { canvasLimits, transformEncoderQuality } from '../../processing/image-transform/constraints'
import { imageTransformInput, selectImageSteps, transformImageSteps } from './image-transform'

// Only format is editable. Alpha handling and encoder hints are fixed by the processor.
export const convertImageDefinition = {
  ...imageTransformInput,
  parameters: {
    format: {
      type: 'enum', required: true,
      options: [
        { value: 'jpeg', target: 'format-jpeg', readBack: 'option-jpeg', mimeType: 'image/jpeg', alpha: 'whiteBackground', fixedEncoderQuality: transformEncoderQuality },
        { value: 'png', target: 'format-png', readBack: 'option-png', mimeType: 'image/png', alpha: 'preserve' },
        { value: 'webp', target: 'format-webp', readBack: 'option-webp', mimeType: 'image/webp', alpha: 'preserve', fixedEncoderQuality: transformEncoderQuality },
      ],
    },
  },
  steps: [
    ...selectImageSteps,
    { action: 'set_parameter', parameter: 'format', commit: 'clickOption', require: ['supportedOption', 'checkedOption'] },
    { action: 'verify', readBack: ['effectiveFormat', 'effectiveWidth', 'effectiveHeight'], absent: ['quality', 'quality-slider'], require: ['requestedFormat', 'withinCanvasLimits', 'sameDimensions'] },
    ...transformImageSteps,
  ],
  output: { type: 'local-file', count: 1, overwrite: false, outcome: 'converted', sameDimensions: true, alpha: 'asSelectedOption', ...canvasLimits },
} as const
