import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE } from '../../processing/black-and-white/constraints'
import { maxPrintImages, printDefaults, printMarginUpperBound, printModes, printOrientations } from '../../processing/smart-print/constraints'
import { generateDownload } from '../steps'
import { imagePdfCapabilities, imagePdfChecks, orderedImages, orderedImageSteps } from './image-to-pdf'

const [permissions, navigate, idle, select, ready, order] = orderedImageSteps
function option(value: string | number, prefix: string) {
  return { value, target: `${prefix}-${value}`, readBack: `option-${value}` }
}
const measure = { type: 'decimal', unit: 'mm', min: 0, step: 'any', finite: true, requireExactReadBack: true } as const
export const smartPrintDefinition = {
  requiredCapabilities: [...imagePdfCapabilities, 'perImageRotation', 'printLayout'],
  inputs: {
    files: {
      ...orderedImages, maxCount: maxPrintImages, maxBytes: BLACK_WHITE_MAX_BYTES, maxDimension: BLACK_WHITE_MAX_SIDE,
      maxPixels: BLACK_WHITE_MAX_PIXELS,
    },
  },
  parameters: {
    orientation: { type: 'enum', default: printDefaults.orientation, options: printOrientations.map(v => option(v, 'orientation')) },
    mode: { type: 'enum', default: printDefaults.mode, options: printModes.map(v => option(v, 'mode')) },
    margin: { ...measure, default: printDefaults.margin, exclusiveMax: printMarginUpperBound },
    gap: { ...measure, default: printDefaults.gap },
    rotations: {
      type: 'list', key: 'serial', unique: true, maxItems: maxPrintImages, default: [],
      degrees: [0, 90, 180, 270], direction: 'clockwise', relativeTo: 'orientedSource',
    },
    acceptWarnings: { type: 'boolean', default: false, explicitConsent: true },
  },
  steps: [
    { ...permissions, printerAccess: false },
    navigate, idle, select,
    { ...ready, cancelTarget: 'cancel-reading' },
    { ...order, rowReadBack: [...order.rowReadBack, 'rotation', 'quality'] },
    { action: 'set_parameter', parameter: 'orientation', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'mode', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'margin', target: 'margin', commit: 'input' },
    { action: 'set_parameter', parameter: 'gap', target: 'gap', commit: 'input' },
    { action: 'set_parameter', parameter: 'rotations', targetPrefix: 'rotate-', commit: 'quarterTurn', maxClicksPerImage: 3 },
    {
      action: 'verify', targets: ['preview', 'download'],
      readBack: ['effectiveOrientation', 'effectiveMode', 'effectiveMargin', 'effectiveGap', 'effectiveRotations', 'pageCount', 'veryLowCount', 'smallMargin'],
      require: ['sameInputRevision', 'confirmedParameters', 'requestedOrder', 'noIssues', 'validLayout', 'warningsAcceptedIfPresent'],
      remember: ['inputRevision', 'executionId', 'layoutId'],
    },
    { ...generateDownload, require: [...generateDownload.require, 'sameLayoutId'] },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 90000, cancelTarget: 'cancel',
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'sameLayoutId', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'layoutId', 'appliedOrder', 'appliedMode', 'appliedOrientation', 'appliedMargin',
        'appliedGap', 'appliedRotations', 'pageCount', 'outputBytes', 'outcome'],
    },
    { action: 'verify_file', require: [...imagePdfChecks, 'matchingMargins', 'matchingGaps', 'matchingRotations', 'noBlankPages'] },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'pdf', mimeType: 'application/pdf',
    paper: 'A4', pageUnit: 'pt', layoutUnit: 'mm', printerAccess: false,
  },
} as const
