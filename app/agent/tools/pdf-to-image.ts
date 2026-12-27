import { MAX_RASTER_PIXELS, MAX_RASTER_SIDE, OUTPUT_BYTES, PDF_BYTES, PDF_DPI, PDF_PAGES } from '../../processing/pdf-image/limits'
import { downloadCurrent, imagePermissions, openAgentPage, selectSourceFile, submitParameters } from '../steps'
import { imageTransformInput, transformImageSteps } from './image-transform'

export const pdfToImageDefinition = {
  requiredCapabilities: [
    ...imageTransformInput.requiredCapabilities, 'pdfParse', 'pdfPageGeometry', 'boundedWait', 'cancelOperation',
    'stagedDownload', 'pngStructure', 'jpegVerification', 'sourcePixelComparison', 'zipStructure',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, maxBytes: PDF_BYTES, mimeTypes: ['application/pdf'],
      minPages: 1, maxPages: PDF_PAGES, encrypted: false, restrictedPermissions: false,
    },
  },
  parameters: {
    scope: { type: 'enum', options: ['all', 'selected'], default: 'all' },
    pages: {
      type: 'pageList', when: 'selected', min: 1, max: 'pageCount', minCount: 1, maxCount: PDF_PAGES,
      order: 'ascending', duplicates: 'deduplicate',
    },
    format: { type: 'enum', options: ['png', 'jpg'], default: 'png' },
    quality: { type: 'integer', when: 'jpg', unit: 'percent', min: 1, max: 100, step: 1, default: 90 },
    resolution: { type: 'enum', options: Object.keys(PDF_DPI), default: 'standard', dpi: PDF_DPI },
  },
  steps: [
    { ...imagePermissions, budgets: [...imagePermissions.budgets, 'pages', 'expandedBytes'] },
    ...openAgentPage,
    selectSourceFile,
    {
      action: 'wait_for', state: 'ready', whileState: 'reading', cancelTarget: 'reset', timeoutMs: 90000,
      require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'allPreviewsReady', 'matchingPageCount', 'noResult'],
      remember: ['inputBytes', 'pageCount', 'previewCount'],
    },
    { action: 'set_parameter', parameter: 'scope', target: 'scope', commit: 'select' },
    {
      action: 'set_parameter', parameter: 'pages', when: 'selected', commit: 'checkPages', targetPrefix: 'page-',
      previousTarget: 'previous', nextTarget: 'next', timeoutMs: 30000,
    },
    { action: 'set_parameter', parameter: 'format', target: 'format', commit: 'select' },
    { action: 'set_parameter', parameter: 'quality', target: 'quality', when: 'jpg', commit: 'rangeInput' },
    { action: 'set_parameter', parameter: 'resolution', target: 'resolution', commit: 'select' },
    {
      action: 'verify', readBack: ['effectiveScope', 'effectivePages', 'effectiveFormat', 'effectiveDpi'],
      whenApplicable: ['effectiveQuality'], require: ['requestedPages', 'confirmedParameters', 'authorizedRasterSize'],
    },
    submitParameters,
    { ...transformImageSteps[1], timeoutMs: 180000 },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedScope', 'appliedPages', 'appliedFormat', 'appliedDpi', 'reducedCount', 'outputBytes', 'outcome'],
      whenApplicable: ['appliedQuality'], require: ['authorizedRasterSize'],
    },
    downloadCurrent,
    {
      action: 'verify_file',
      require: [...transformImageSteps[4].require, 'matchingOutputBytes', 'sourcePagePixels', 'requestedAndEffectiveDpi',
        'zipStructureIfMultiple', 'exactPageMembersInOrder'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcomes: ['png', 'jpg', 'zip'], singlePage: 'image', multiplePages: 'zip',
    maxTotalImageBytes: OUTPUT_BYTES, pageUnit: 'pt', pixelRounding: 'floorMinOne',
    maxDimension: MAX_RASTER_SIDE, maxPixels: MAX_RASTER_PIXELS, reduced: 'stopUnlessAuthorized',
    archive: { compression: 'store', maxExpandedBytes: OUTPUT_BYTES, maxMembers: PDF_PAGES, pageDigits: 3, nested: false },
  },
} as const
