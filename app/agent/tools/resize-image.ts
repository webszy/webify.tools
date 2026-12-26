import { canvasLimits } from '../../processing/image-transform/constraints'
import { imageTransformInput, selectImageSteps, transformImageSteps } from './image-transform'

const dimension = { type: 'integer', unit: 'pixels', min: 1, max: canvasLimits.maxDimension, step: 1 } as const

export const resizeImageDefinition = {
  ...imageTransformInput,
  parameters: {
    lockRatio: { type: 'boolean', default: true },
    width: dimension,
    height: dimension,
    dimensions: {
      locked: { require: 'atLeastOne', ratio: 'input', primaryWhenBoth: 'width', derived: 'roundNearestMinOne', onConflict: 'stop' },
      unlocked: { require: 'both' },
    },
  },
  steps: [
    ...selectImageSteps,
    { action: 'set_parameter', parameter: 'lockRatio', target: 'lock-ratio', commit: 'check', readBack: ['lock-ratio'] },
    { action: 'set_parameter', parameter: 'width', target: 'width', when: 'widthProvided', commit: 'blur' },
    { action: 'set_parameter', parameter: 'height', target: 'height', when: 'unlockedOrHeightOnly', commit: 'blur' },
    { action: 'verify', readBack: ['lock-ratio', 'width', 'height', 'effectiveWidth', 'effectiveHeight', 'effectiveFormat'], require: ['requestedDimensions', 'withinCanvasLimits', 'sameFormat'] },
    ...transformImageSteps,
  ],
  output: { type: 'local-file', count: 1, overwrite: false, outcome: 'resized', sameFormat: true, ...canvasLimits },
} as const
