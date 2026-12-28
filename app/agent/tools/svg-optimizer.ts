import { SVG_MAX_BYTES, defaultSvgOptimizeOptions as defaults, svgPrecisionOptions } from '../../processing/svg/measure'
import { downloadCurrent, openAgentPage, selectSourceFile } from '../steps'

export const svgOptimizerDefinition = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'formControls', 'boundedWait',
    'cancelOperation', 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'stagedDownload', 'inertSvg',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, maxBytes: SVG_MAX_BYTES, mimeTypes: ['image/svg+xml'],
      encoding: 'utf-8', rejectDtdAndEntities: true, requireSvgNamespace: true, sanitizedMaxBytes: SVG_MAX_BYTES,
    },
  },
  parameters: {
    precision: {
      type: 'enum', default: defaults.precision,
      options: svgPrecisionOptions.map(value => ({ value, target: `precision-${value}`, readBack: `option-${value}` })),
    },
    multipass: { type: 'boolean', default: defaults.multipass },
    removeMetadata: { type: 'boolean', default: defaults.removeMetadata },
    removeComments: { type: 'boolean', default: defaults.removeComments, preserveLicenseComments: true },
  },
  steps: [
    {
      action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'time', 'outputBytes', 'xmlNodes', 'cssBytes'],
      stopIfStrictVisualEquivalenceRequired: true,
    },
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'completed', whileState: ['reading', 'processing'], timeoutMs: 90000, cancelTarget: 'cancel', cancelWhile: 'processing',
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingInputBytes', 'noError'],
      remember: ['inputRevision', 'executionId', 'inputBytes', 'warning'],
    },
    {
      action: 'set_parameter', parameter: 'precision', commit: 'clickOption', trigger: 'onEffectiveChange',
      require: ['supportedOption', 'checkedOption'],
    },
    { action: 'set_parameter', parameter: 'multipass', target: 'multipass', commit: 'check', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'removeMetadata', target: 'remove-metadata', commit: 'check', trigger: 'onEffectiveChange' },
    { action: 'set_parameter', parameter: 'removeComments', target: 'remove-comments', commit: 'check', trigger: 'onEffectiveChange' },
    {
      action: 'verify', readBack: ['effectivePrecision', 'effectiveMultipass', 'effectiveRemoveMetadata', 'effectiveRemoveComments'],
      require: ['sameInputRevision', 'confirmedParameters'], remember: ['executionId'],
    },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs: 90000, cancelTarget: 'cancel',
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedPrecision', 'appliedMultipass', 'appliedRemoveMetadata', 'appliedRemoveComments',
        'inputBytes', 'outputBytes', 'savedBytes', 'outcome'],
    },
    downloadCurrent,
    {
      action: 'verify_file',
      require: [
        'downloadCompleted', 'inertSvg', 'svgNamespace', 'matchingDimensionsAndViewBox', 'matchingGeometryPrecision',
        'metadataAndCommentPolicy', 'noActiveContent', 'noNewExternalReferences', 'matchingOutputBytes', 'signedByteSavings',
        'sourceIntact', 'exclusiveSave', 'diskReadBack',
      ],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, mimeType: 'image/svg+xml', outcomes: ['smaller', 'same_size', 'larger'],
    warning: 'input_markup_changed', externalAnchorProtocols: ['http:', 'https:', 'mailto:'], followLinks: false,
    clipboard: false, visualEquivalenceGuaranteed: false,
  },
} as const
