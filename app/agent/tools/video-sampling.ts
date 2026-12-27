import {
  CONTACT_SHEET_COLUMN_COUNTS, CONTACT_SHEET_DEFAULT_SPACING, CONTACT_SHEET_FRAME_COUNTS,
  CONTACT_SHEET_MAX_CANVAS_EDGE, CONTACT_SHEET_MAX_CANVAS_PIXELS, CONTACT_SHEET_MAX_FRAME_EDGE,
  CONTACT_SHEET_MAX_SPACING, CONTACT_SHEET_MIN_SPACING,
} from '../../processing/video-contact-sheet/layout'
import { MAX_FRAMES, MIN_INTERVAL } from '../../processing/video-frame-extractor/timestamps'
import { downloadCurrent, imagePermissions, openVideoPage, selectSourceFile, submitParameters } from '../steps'
import { imageTransformInput, transformImageSteps } from './image-transform'

const samplingCapabilities = [
  ...imageTransformInput.requiredCapabilities, 'videoDecode', 'boundedWait', 'cancelOperation',
  'stagedDownload', 'sourcePixelComparison', 'jpegVerification',
] as const
const video = {
  type: 'authorizedLocalFile', count: 1, minBytes: 1, browserDecodable: true, duration: 'finitePositiveSeconds',
} as const
const permissions = { ...imagePermissions, budgets: [...imagePermissions.budgets, 'durationMs', 'sampleCount'] } as const
const source = ['inputWidth', 'inputHeight', 'durationSeconds'] as const
const completed = { ...transformImageSteps[1], timeoutMs: 180000 } as const
const result = ['inputRevision', 'executionId', 'outputCount', 'outputBytes', 'outcome'] as const
const checks = [...transformImageSteps[4].require, 'matchingOutputBytes', 'matchingSampleTimes', 'matchingSourcePixels'] as const

function options(prefix: string, values: readonly (string | number)[]) {
  return values.map(value => ({ value, target: `${prefix}-${value}`, readBack: `option-${prefix}-${value}` }))
}

export const videoContactSheetDefinition = {
  requiredCapabilities: [...samplingCapabilities, 'pngStructure'],
  inputs: { file: { ...video, mimeTypes: ['video/mp4', 'video/webm'], requireContainerSignature: true } },
  parameters: {
    frames: { type: 'enum', options: options('frames', CONTACT_SHEET_FRAME_COUNTS), default: 9 },
    columns: { type: 'enum', options: options('columns', CONTACT_SHEET_COLUMN_COUNTS), default: 3 },
    spacing: {
      type: 'integer', min: CONTACT_SHEET_MIN_SPACING, max: CONTACT_SHEET_MAX_SPACING,
      step: 1, default: CONTACT_SHEET_DEFAULT_SPACING, unit: 'px',
    },
    timestamps: { type: 'boolean', default: true },
    numbers: { type: 'boolean', default: false },
    background: { type: 'enum', options: options('background', ['black', 'white']), default: 'black' },
    format: { type: 'enum', options: options('format', ['png', 'jpg']), default: 'png' },
    quality: { type: 'integer', min: 40, max: 100, step: 1, default: 90, unit: 'percent', when: 'jpg' },
  },
  steps: [
    permissions, ...openVideoPage, selectSourceFile,
    {
      action: 'wait_for', state: 'ready', whileState: 'reading', timeoutMs: 30000, remember: [...source, 'inputType'],
      require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'matchingDimensions', 'matchingDuration', 'noResult'],
    },
    { action: 'set_parameter', parameter: 'frames', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'columns', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'spacing', target: 'spacing', commit: 'rangeInput' },
    { action: 'set_parameter', parameter: 'timestamps', target: 'timestamps', readBack: ['option-timestamps'], commit: 'toggleIfDifferent' },
    { action: 'set_parameter', parameter: 'numbers', target: 'numbers', readBack: ['option-numbers'], commit: 'toggleIfDifferent' },
    { action: 'set_parameter', parameter: 'background', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'format', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'quality', target: 'quality', when: 'jpg', commit: 'rangeInput' },
    {
      action: 'verify', readBack: ['effectiveFrames', 'effectiveColumns', 'effectiveSpacing', 'effectiveTimestamps',
        'effectiveNumbers', 'effectiveBackground', 'effectiveFormat'], whenApplicable: ['effectiveQuality'],
      require: ['confirmedParameters', 'validLayout', 'sameInputRevision'],
    },
    submitParameters, completed,
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: [...result, 'appliedFrames', 'appliedColumns', 'appliedSpacing', 'appliedTimestamps', 'appliedNumbers',
        'appliedBackground', 'appliedFormat', 'outputWidth', 'outputHeight'], whenApplicable: ['appliedQuality'],
    },
    downloadCurrent,
    { action: 'verify_file', require: [...checks, 'rowMajorGrid', 'spacingAndBackground', 'numbersAndTimestamps'] },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'contact_sheet', formats: { png: 'image/png', jpg: 'image/jpeg' },
    sampling: 'equalSliceMidpoints', frameAccurate: false, timestamp: 'HH:MM:SS-floored', numberBase: 1,
    maxFrameEdge: CONTACT_SHEET_MAX_FRAME_EDGE, upscale: false, maxDimension: CONTACT_SHEET_MAX_CANVAS_EDGE,
    maxPixels: CONTACT_SHEET_MAX_CANVAS_PIXELS,
  },
} as const

const members = { kind: 'frame-{position}', target: 'download-{position}', minCount: 1, maxCount: MAX_FRAMES, mimeType: 'image/jpeg' } as const
const maxTotalBytes = 64 * 1024 * 1024 // Host budget, not a page limit.
const initial = { mode: 'count', frameCount: 10 } as const
export const videoFrameExtractorDefinition = {
  requiredCapabilities: [...samplingCapabilities, 'artifactGroup', 'zipStructure'],
  inputs: { file: { ...video, mimeTypes: ['video/*'], automaticExtraction: initial } },
  parameters: {
    mode: { type: 'enum', options: options('mode', ['count', 'interval']), default: initial.mode },
    frameCount: { type: 'integer', min: 1, max: MAX_FRAMES, step: 1, default: initial.frameCount, when: 'count' },
    intervalSeconds: { type: 'decimal', min: MIN_INTERVAL, step: MIN_INTERVAL, precision: 1, default: 1, unit: 'seconds', when: 'interval' },
    output: { type: 'enum', options: ['frames', 'zip'], required: true },
    positions: { type: 'list', when: 'frames', min: 1, max: 'plannedCount', minCount: 1, maxCount: MAX_FRAMES, unique: true, order: 'requested' },
  },
  steps: [
    { ...permissions, require: ['authorizeAutomaticExtraction', 'selectOutput', 'authorizeRequestedMembers'], budgets: [...permissions.budgets, 'expandedBytes'] },
    ...openVideoPage, selectSourceFile,
    {
      ...completed, whileState: ['reading', 'processing'], cancelWhile: 'processing', remember: [...source, 'executionId'],
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingDimensions', 'matchingDuration', 'automaticDefaults'],
    },
    { action: 'set_parameter', parameter: 'mode', commit: 'clickOption' },
    { action: 'set_parameter', parameter: 'frameCount', target: 'count', when: 'count', commit: 'fill' },
    { action: 'set_parameter', parameter: 'intervalSeconds', target: 'interval', when: 'interval', commit: 'fill' },
    {
      action: 'verify', readBack: ['effectiveMode', 'plannedCount'], whenApplicable: ['effectiveFrameCount', 'effectiveIntervalSeconds'],
      require: ['confirmedParameters', 'sameInputRevision', 'authorizedSamplePlan'], identicalDefaults: 'reuseAutomaticResult',
    },
    { ...submitParameters, when: 'changedSelection' },
    { ...completed, when: 'changedSelection' },
    {
      action: 'verify', targets: ['result'], matchRoot: [...result, 'appliedMode', 'appliedTrigger'],
      whenApplicable: ['appliedFrameCount', 'appliedIntervalSeconds'],
      require: ['matchingAppliedParameters', 'matchingSampleTimes', 'matchingPlannedCount', 'requestedMembersOnly'],
      memberReadBack: ['position', 'timestampSeconds', 'memberBytes'],
    },
    { ...downloadCurrent, target: members.target, when: 'frames', per: 'requestedMember' },
    { ...downloadCurrent, target: 'download-zip', when: 'zip', require: ['allFramesAuthorized'] },
    {
      action: 'verify_file', require: [...checks, 'exactRequestedSet', 'sameExecutionId', 'crossArtifactConsistency',
        'totalOutputBudget', 'zipStructureIfArchive', 'matchingFrameNamesAndOrderIfArchive'],
    },
  ],
  output: {
    type: 'local-file', count: 'requestedMembersOrOneZip', members, overwrite: false, outcome: 'frames', maxTotalBytes,
    sameExecution: true, beforeSave: 'verifyEntireGroup', partialSave: 'reportAndStop',
    frameAccurate: false, sourceDimensions: true, quality: 0.92, maxFrames: MAX_FRAMES,
    sampling: {
      count: 'evenlySpacedZeroThroughLast', one: 'midpoint', interval: 'multiplesFromZeroThroughLast',
      last: 'durationMinusSmallerOfOneMillisecondOrOneThousandthDuration',
    },
    archive: {
      compression: 'store', maxExpandedBytes: maxTotalBytes, maxMembers: MAX_FRAMES, nested: false,
      order: 'ascendingPosition', filenames: 'frame-NNN-[HHh]MMmSSsmmm.jpg', timestampRounding: 'nearestMillisecond',
    },
  },
} as const
