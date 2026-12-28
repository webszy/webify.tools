import { imageTransformInput, selectImageSteps, transformImageSteps } from './image-transform'

const [submit, wait, result, download, verify] = transformImageSteps

export const removeMetadataDefinition = {
  ...imageTransformInput,
  requiredCapabilities: [
    ...imageTransformInput.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload',
    'metadataVerification', 'sourcePixelComparison',
  ],
  parameters: {},
  steps: [
    ...selectImageSteps,
    { ...submit, require: [...submit.require, 'sameFormat', 'sameDimensions', 'fixedPolicy'] },
    wait, result,
    { ...download, previewTarget: 'preview-download', selectOne: true },
    {
      ...verify,
      require: [...verify.require, 'preserveEncodedImage', 'matchingOrientedDimensions',
        'matchingDecodedPixels', 'minimalOrientationOnly', 'metadataAllowlist', 'preserveColorData'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'cleaned', sameFormat: true, sameDimensions: true,
    anonymous: false, reencode: false, exif: { only: 'orientation', min: 2, max: 8 },
    jpeg: { keepApplicationData: ['APP2:ICC_PROFILE', 'APP14:Adobe'], keepComments: false },
    png: { keepChunks: ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'sRGB', 'iCCP', 'sBIT', 'bKGD'] },
    webp: { keepChunks: ['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ICCP'], updateFlags: true },
  },
} as const
