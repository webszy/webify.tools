import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE } from '../../processing/black-and-white/constraints'
import { compressionMimeTypes } from '../../processing/image-compression/constraints'
import { IMAGE_BATCH_BYTES, IMAGE_BATCH_PIXELS, IMAGE_COUNT, OUTPUT_BYTES } from '../../processing/pdf-image/limits'
import { downloadCurrent, submitParameters } from '../steps'
import { mergePdfDefinition } from './merge-pdf'

const [permissions, navigate, idle, select, ready, order] = mergePdfDefinition.steps
export const orderedImageSteps = [
  { ...permissions, budgets: [...permissions.budgets, 'pixels'] },
  navigate, idle, select,
  {
    ...ready, whileState: 'reading', timeoutMs: 90000,
    require: [...ready.require, 'allInputsAccepted', 'matchingDimensions', 'noIssues'],
  },
  {
    ...order, removePrefix: 'remove-', readBack: ['fileCount', 'order', 'issueCount'],
    rowReadBack: ['position', 'inputType', 'inputWidth', 'inputHeight'],
    require: ['authorizedFilesOnly', 'unambiguousIdentity', 'requestedOrder', 'noIssues'],
  },
] as const
export const orderedImages = {
  type: 'authorizedLocalFileList', ordered: true, minCount: 1, maxCount: IMAGE_COUNT, minBytes: 1,
  mimeTypes: compressionMimeTypes, staticOnly: true, expandDirectories: false, skipInvalid: false,
} as const
export const imagePdfCapabilities = [
  ...mergePdfDefinition.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload', 'pdfPageGeometry',
] as const
export const imagePdfChecks = [
  'downloadCompleted', 'exclusiveSave', 'diskReadBack', 'parsedPdf', 'sumOfPages', 'everyPageInRequestedOrder',
  'matchingOutputBytes', 'pageGeometry', 'imagePlacement', 'sourcePixelsAndOrientation', 'noClipping', 'sourcesIntact',
] as const

export const imageToPdfDefinition = {
  requiredCapabilities: imagePdfCapabilities,
  inputs: {
    files: {
      ...orderedImages, maxBytes: BLACK_WHITE_MAX_BYTES, maxDimension: BLACK_WHITE_MAX_SIDE, maxPixels: BLACK_WHITE_MAX_PIXELS,
      maxTotalBytes: IMAGE_BATCH_BYTES, maxTotalPixels: IMAGE_BATCH_PIXELS,
    },
  },
  parameters: {
    paper: { type: 'enum', options: ['a4', 'letter', 'fit'], default: 'a4' },
    margin: { type: 'enum', options: [0, 10], default: 0, unit: 'mm' },
  },
  steps: [
    ...orderedImageSteps,
    { action: 'set_parameter', parameter: 'paper', target: 'paper', commit: 'select' },
    { action: 'set_parameter', parameter: 'margin', target: 'margin', commit: 'select' },
    {
      action: 'verify', readBack: ['effectivePaper', 'effectiveMargin', 'order', 'fileCount', 'issueCount'],
      require: ['allInputsAccepted', 'requestedOrder', 'confirmedParameters'], remember: ['inputRevision', 'executionId'],
    },
    { ...submitParameters, require: [...submitParameters.require, 'requestedOrder'] },
    {
      ...mergePdfDefinition.steps[7],
      require: [...mergePdfDefinition.steps[7].require, 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedOrder', 'appliedPaper', 'appliedMargin', 'pageCount', 'outputBytes', 'outcome'],
    },
    downloadCurrent,
    { action: 'verify_file', require: [...imagePdfChecks, 'oneImagePerPage', 'matchingMargins'] },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'pdf', mimeType: 'application/pdf',
    maxBytes: OUTPUT_BYTES, maxIntermediateBytes: OUTPUT_BYTES, pageUnit: 'pt', orientation: 'perImage', fitPixelsPerInch: 96,
  },
} as const
