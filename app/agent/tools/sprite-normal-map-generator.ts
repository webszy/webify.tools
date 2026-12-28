import { MAX_PADDED_PIXELS, MAX_SPRITE_BYTES, NORMAL_SLIDER_STEP, normalDefaults, normalSliders } from '../../processing/sprite-normal-map/settings'
import { imagePermissions, openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

function decimal({ min, max, initial }: typeof normalSliders[number]) {
  return { type: 'decimal', min, max, default: initial, step: NORMAL_SLIDER_STEP, precision: 2, unit: 'unitless', offStep: 'reject' } as const
}

const frame = { type: 'integer', min: 1, step: 1, unit: 'px', when: 'sheet', requiredWhenApplicable: true, mustDivideSource: true } as const
const members = [
  { kind: 'normal', target: 'download-normal', mimeType: 'image/png', check: 'normalRgba8' },
  { kind: 'color', target: 'download-color', mimeType: 'image/png', when: 'sheet', check: 'sourceRgba8' },
  { kind: 'frames', target: 'download-frames', mimeType: 'application/json', when: 'sheet', check: 'rowMajorAtlas' },
] as const

export const spriteNormalMapGeneratorDefinition = {
  requiredCapabilities: [...imageTransformInput.requiredCapabilities, 'boundedWait', 'stagedDownload', 'pngStructure', 'artifactGroup', 'spriteConsistency'],
  inputs: {
    file: {
      ...imageTransformInput.inputs.file, mimeTypes: ['image/png'], maxBytes: MAX_SPRITE_BYTES, checkCrc: true,
      maxPaddedPixels: MAX_PADDED_PIXELS, padding: 'spriteSmoothingF32',
    },
  },
  parameters: {
    strength: decimal(normalSliders[0]),
    detail: decimal(normalSliders[1]),
    smoothing: decimal(normalSliders[2]),
    volume: decimal(normalSliders[3]),
    directx: { type: 'boolean', default: normalDefaults.directx },
    sheet: { type: 'boolean', default: false },
    frameWidth: { ...frame, max: 'inputWidth' },
    frameHeight: { ...frame, max: 'inputHeight' },
    members: { type: 'list', allowed: members.map(member => member.kind), minItems: 1, maxItems: members.length, unique: true, explicitConsent: true },
  },
  steps: [
    { ...imagePermissions, require: ['requestedMembersOnly', 'totalOutputBudget', 'exactDecimalSteps', 'validSheetGrid', 'paddedPixelBudget'] },
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 90000,
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingDimensions', 'noError'],
      remember: ['inputRevision', 'executionId', 'inputWidth', 'inputHeight'],
    },
    ...normalSliders.map(({ key }) => ({ action: 'set_parameter', parameter: key, target: key, commit: 'rangeInput', trigger: 'onEffectiveChange' } as const)),
    { action: 'set_parameter', parameter: 'directx', target: 'directx', commit: 'select', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'sheet', target: 'sheet', commit: 'check', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'frameWidth', target: 'frame-width', commit: 'blur', when: 'sheet', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'frameHeight', target: 'frame-height', commit: 'blur', when: 'sheet', trigger: 'onEffectiveChange' },
    {
      action: 'verify', readBack: ['effectiveStrength', 'effectiveDetail', 'effectiveSmoothing', 'effectiveVolume', 'effectiveDirectx', 'effectiveSheet'],
      whenSheet: ['effectiveFrameWidth', 'effectiveFrameHeight', 'effectiveColumns', 'effectiveRows'],
      require: ['sameInputRevision', 'confirmedParameters', 'validSheetGrid', 'paddedPixelBudget'], remember: ['executionId'],
    },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 90000,
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result'], require: ['requestedMembersOnly', 'totalOutputBudget'],
      matchRoot: ['inputRevision', 'executionId', 'appliedStrength', 'appliedDetail', 'appliedSmoothing', 'appliedVolume',
        'appliedDirectx', 'appliedSheet', 'normalBytes', 'outcome'],
      whenApplicable: ['appliedFrameWidth', 'appliedFrameHeight', 'appliedColumns', 'appliedRows', 'colorBytes', 'framesBytes'],
    },
    {
      action: 'download', targets: members.map(member => member.target), recheckCurrentResult: true, listenBeforeClick: true,
      count: 1, per: 'requestedMember', timeoutMs: 30000,
      require: ['requestedMembersOnly', 'sameInputRevision', 'sameExecutionId', 'isolateUntilVerified'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'exactRequestedSet', 'totalOutputBudget', 'matchingOutputBytes', 'decodedDimensions',
        'pngStructureAndCrc', 'normalDirectionAndAlpha', 'isolatedFrameBoundaries', 'matchingColorPixels', 'parsedFrameGrid',
        'crossArtifactConsistency', 'sameExecutionId', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: {
    type: 'local-file', count: 'requestedMembers', members, overwrite: false, outcomes: ['normal_map', 'sprite_sheet'],
    maxTotalBytes: 64 * 1024 * 1024, sameDimensions: true, sameExecution: true, beforeSave: 'verifyEntireGroup', partialSave: 'reportAndStop',
  },
} as const
