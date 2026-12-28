import {
  defaultIconSettings, defaultManifest, FAVICON_MAX_BYTES, FAVICON_MAX_PIXELS, FAVICON_MAX_SIDE, FAVICON_MAX_SVG_BYTES,
  FAVICON_NAME_LIMITS, FAVICON_PADDING, FAVICON_SVG_LIMITS, ICO_SIZES, iconSizes,
} from '../../processing/favicon/model'
import { generateDownload, hexColor, imagePermissions, openAgentPage, selectSourceFile } from '../steps'
import { imageTransformInput } from './image-transform'

const text = {
  type: 'text', when: 'zip', encoding: 'utf-8', lengthUnit: 'utf16CodeUnits', singleLine: true,
  trim: true, empty: 'localizedPlaceholder', escape: 'jsonString', default: '',
} as const
const color = { ...hexColor, digits: [6], hash: 'required', normalized: '#rrggbb' } as const
const parameter = { action: 'set_parameter', trigger: 'onEffectiveChange' } as const
const option = { ...parameter, commit: 'clickOption', require: ['supportedOption', 'checkedOption'] } as const
const targets = ['download-zip', 'download-ico', 'download-html'] as const
const { action, generate, count, listenBeforeClick, timeoutMs, require: checks } = generateDownload

export const faviconGeneratorDefinition = {
  requiredCapabilities: [
    ...imageTransformInput.requiredCapabilities, 'boundedWait', 'cancelOperation', 'stagedDownload', 'pngStructure',
    'zipStructure', 'icoStructure', 'inertHtml', 'inertSvg', 'manifestReferences',
  ],
  inputs: {
    file: {
      ...imageTransformInput.inputs.file, mimeTypes: [...imageTransformInput.inputs.file.mimeTypes, 'image/svg+xml'],
      maxBytes: FAVICON_MAX_BYTES, maxDimension: FAVICON_MAX_SIDE, maxPixels: FAVICON_MAX_PIXELS,
      svg: { maxBytes: FAVICON_MAX_SVG_BYTES, ...FAVICON_SVG_LIMITS, encoding: 'utf-8', sanitization: 'staticFaviconProfile' },
    },
  },
  parameters: {
    output: { type: 'enum', options: ['zip', 'ico', 'html'], selectOne: true, default: 'zip' },
    fit: {
      type: 'enum', default: defaultIconSettings.fit,
      options: [
        { value: 'contain', target: 'fit-contain', readBack: 'option-contain' },
        { value: 'cover', target: 'fit-cover', readBack: 'option-cover' },
      ],
    },
    padding: { type: 'integer', unit: 'percent', ...FAVICON_PADDING },
    background: {
      type: 'enum', default: defaultIconSettings.background,
      options: [
        { value: 'transparent', target: 'background-transparent', readBack: 'option-transparent' },
        { value: 'solid', target: 'background-solid', readBack: 'option-solid' },
      ],
    },
    color: { ...color, when: 'solid', default: defaultIconSettings.color },
    name: { ...text, maxLength: FAVICON_NAME_LIMITS.name },
    shortName: { ...text, maxLength: FAVICON_NAME_LIMITS.shortName },
    themeColor: { ...color, when: 'zip', default: defaultManifest.themeColor },
    backgroundColor: { ...color, when: 'zip', default: defaultManifest.backgroundColor },
  },
  steps: [
    { ...imagePermissions, budgets: [...imagePermissions.budgets, 'expandedBytes'] },
    ...openAgentPage,
    { ...selectSourceFile, trigger: 'automatic' },
    {
      action: 'wait_for', state: 'ready', whileState: ['reading', 'processing'], timeoutMs: 90000, cancelTarget: 'cancel', cancelWhile: 'reading',
      require: ['nextInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingMime', 'matchingDimensions', 'noResult'],
      remember: ['inputRevision', 'inputType', 'inputWidth', 'inputHeight', 'executionId'],
    },
    { ...option, parameter: 'fit' },
    { ...parameter, parameter: 'padding', target: 'padding', commit: 'rangeInput' },
    { ...option, parameter: 'background' },
    { ...parameter, parameter: 'color', target: 'color', when: 'solid', commit: 'colorInput' },
    { ...parameter, parameter: 'name', target: 'name', when: 'zip', commit: 'blur' },
    { ...parameter, parameter: 'shortName', target: 'short-name', when: 'zip', commit: 'blur' },
    { ...parameter, parameter: 'themeColor', target: 'theme-color', when: 'zip', commit: 'colorInput' },
    { ...parameter, parameter: 'backgroundColor', target: 'background-color', when: 'zip', commit: 'colorInput' },
    {
      action: 'verify', readBack: ['effectiveFit', 'effectivePadding', 'effectiveBackground', 'effectiveManifestRevision'],
      whenApplicable: ['effectiveColor', 'name', 'short-name', 'effectiveThemeColor', 'effectiveBackgroundColor'],
      require: ['sameInputRevision', 'confirmedParameters'],
    },
    {
      action: 'wait_for', state: 'ready', whileState: 'processing', timeoutMs: 90000,
      require: ['sameInputRevision', 'latestExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters', 'noResult'],
    },
    {
      action: 'verify', targets: ['preview', ...targets], remember: ['executionId'],
      readBack: ['previewState', 'appliedFit', 'appliedPadding', 'appliedBackground', 'appliedManifestRevision'],
      require: ['selectedExportOnly', 'matchingAppliedParameters'],
    },
    { action, generate, targets, count, listenBeforeClick, timeoutMs, require: [...checks, 'selectedExportOnly'] },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', timeoutMs,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingAppliedParameters'],
    },
    {
      action: 'verify', targets: ['result', ...targets], require: ['selectedExportOnly'],
      matchRoot: ['inputRevision', 'executionId', 'appliedFit', 'appliedPadding', 'appliedBackground', 'appliedManifestRevision',
        'appliedThemeColor', 'appliedBackgroundColor', 'outputBytes', 'outcome'],
      whenApplicable: ['appliedColor'],
    },
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'matchingOutputBytes', 'selectedExportOnly', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
      zip: ['zipStructureAndCrc', 'exactMembers', 'boundedExpansion', 'manifestReferences', 'inertSvgIfVector', 'verifyIcoAndHtml', 'decodedPngPixels'],
      ico: ['icoDirectory', 'decodedDimensions', 'decodedPngPixels'],
      html: ['inertLinkTags', 'matchingReferences'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, clipboard: false, outcomes: ['zip', 'ico', 'html'],
    archive: {
      method: 'store', maxExpandedBytes: 8 * 1024 * 1024, maxCompressionRatio: 1, maxNestedArchives: 0,
      png: iconSizes, ico: ICO_SIZES, files: ['favicon.ico', 'site.webmanifest', 'favicon.html'],
      svgOnlyForVector: 'favicon.svg', flatUniqueRegularFiles: true, execute: false,
    },
  },
} as const
