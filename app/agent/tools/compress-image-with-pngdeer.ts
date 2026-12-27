import { PNGDEER_MAX_BYTES, PNGDEER_MAX_PIXELS, PNGDEER_MAX_SIDE, pngdeerJpeg } from '../../processing/pngdeer/constraints'
import { imageTransformInput, selectImageSteps, transformImageSteps } from './image-transform'

const [submit, waitForOutput, verify, download, verifyFile] = transformImageSteps

// APNG is identified by PNG structure. The browser's file.type or filename
// cannot distinguish still images from animations.
export const slimdeerDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'stagedDownload', 'cancelOperation'],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, mimeTypes: ['image/jpeg', 'image/png'],
      maxBytes: PNGDEER_MAX_BYTES, maxDimension: PNGDEER_MAX_SIDE, maxCanvasFramePixels: PNGDEER_MAX_PIXELS,
      pixelBudget: 'widthTimesHeightTimesFrameCount', jpeg: pngdeerJpeg, animatedPng: true,
    },
  },
  parameters: {},
  steps: [
    ...selectImageSteps,
    {
      action: 'verify', readBack: ['inputType', 'inputWidth', 'inputHeight', 'inputAnimated', 'inputBytes'],
      require: ['matchingAnimation', 'matchingSourceBytes', 'formatVerificationAvailable', 'automaticLossyAccepted'],
      capabilities: { jpeg: ['jpegVerification'], png: ['pngStructure'], apng: ['pngStructure', 'apngFrames'] },
    },
    submit,
    waitForOutput,
    { ...verify, matchRoot: [...verify.matchRoot, 'outputBytes', 'savedBytes'] },
    download,
    {
      ...verifyFile,
      require: [...verifyFile.require, 'sameFormat', 'matchingOutputBytes', 'smallerOrByteIdenticalFallback'],
      jpeg: ['supportedPrecisionAndComponents', 'matchingOrientation', 'matchingOrientedContent', 'matchingColorMode'],
      png: ['validPngStructure', 'staticOnly', 'decodedPixelsAndAlpha'],
      apng: ['validPngStructure', 'stillAnimated', 'matchingFrameCount', 'matchingDefaultImage', 'matchingLoopCount',
        'equivalentFrameDurations', 'matchingOrderedCompositedFramesAndAlpha'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcomes: ['compressed', 'unchanged'],
    sameFormat: true, sameDimensions: true, strategy: 'automaticLossy', unchanged: 'byteIdenticalOriginal',
  },
} as const
