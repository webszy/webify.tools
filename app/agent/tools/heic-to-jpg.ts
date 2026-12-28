import { canvasLimits, heifFormats, transformEncoderQuality } from '../../processing/image-transform/constraints'
import { imageTransformInput, selectImageSteps, transformImageSteps } from './image-transform'

const [permissions, ...select] = selectImageSteps
const [submit, wait, result, download, verifyFile] = transformImageSteps

export const heicToJpgDefinition = {
  requiredCapabilities: [
    ...imageTransformInput.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload',
    'heifDecodeVerification', 'sourcePixelComparison',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, mimeTypes: heifFormats.map(format => format.mimeType),
      containers: heifFormats, selection: 'firstDecoderImage', allImages: false,
      ...canvasLimits,
    },
  },
  parameters: {},
  steps: [
    {
      ...permissions, budgets: [...permissions.budgets, 'memory'],
      require: ['singleImageIntent', 'verifiedHeifSource', 'knownDecoderSelection', 'knownOrientation'],
    },
    ...select,
    {
      action: 'verify', targets: ['preview-source'], absent: ['quality', 'quality-slider', 'output-format'],
      readBack: ['effectiveFormat', 'effectiveWidth', 'effectiveHeight', 'effectiveQuality', 'previewFormat'],
      require: ['sameInputRevision', 'sameExecutionId', 'matchingOrientedDimensions', 'withinCanvasLimits', 'fixedOutput', 'noResult'],
    },
    submit, wait,
    { ...result, matchRoot: [...result.matchRoot, 'appliedQuality', 'outputBytes'] },
    download,
    {
      ...verifyFile, require: [
        ...verifyFile.require, 'matchingOutputBytes', 'matchingSelectedImage', 'matchingOrientedSourcePixels', 'matchingAlphaPolicy',
      ],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'converted',
    mimeType: 'image/jpeg', fixedEncoderQuality: transformEncoderQuality, alpha: 'whiteBackground',
    sameDimensions: true, previewOnly: 'image/png',
  },
} as const
