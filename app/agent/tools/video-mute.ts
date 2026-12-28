import { DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT } from '../../processing/video-mute/byte-limits'
import { DURATION_TOLERANCE_FLOOR_SECONDS, DURATION_TOLERANCE_RATIO } from '../../processing/video-mute/validateVideoOutput'
import { downloadCurrent, openVideoPage, selectSourceFile, submitParameters } from '../steps'

export const videoCopyInput = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes',
    'formControls', 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'videoDecode', 'boundedWait',
    'cancelOperation', 'stagedDownload', 'videoProbe', 'streamCopyVerification',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1,
      maxBytes: DESKTOP_VIDEO_BYTE_LIMIT, conservativeMaxBytes: MOBILE_VIDEO_BYTE_LIMIT, readLimit: 'byteLimit',
      mimeTypes: ['video/mp4', 'video/webm'],
    },
  },
} as const

export const videoPermissions = {
  action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'durationMs', 'time', 'outputBytes'],
} as const

export const videoMuteDefinition = {
  ...videoCopyInput,
  parameters: {},
  steps: [
    videoPermissions, ...openVideoPage, selectSourceFile,
    {
      action: 'wait_for', state: 'ready', cancelTarget: 'cancel-read', timeoutMs: 90000,
      require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'],
    },
    {
      action: 'verify', require: ['matchingLocalProbe', 'audioPresent', 'authorizedTrackRemoval'],
      readBack: ['durationMs', 'inputWidth', 'inputHeight', 'videoCount', 'audioCount', 'subtitleCount', 'dataCount', 'videoStreamIndex'],
    },
    submitParameters,
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 240000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'matchingVideoStreamIndex'],
    },
    {
      action: 'verify', targets: ['result', 'download'],
      matchRoot: ['inputRevision', 'executionId', 'appliedVideoStreamIndex', 'outputDurationMs', 'outputBytes', 'outcome'],
    },
    downloadCurrent,
    {
      action: 'verify_file',
      require: ['downloadCompleted', 'sameContainer', 'singleVideoOnly', 'matchingVideoPackets', 'matchingDimensions',
        'decodedVideo', 'matchingDuration', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
    },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'muted', sameContainer: true,
    video: 'copyFirstValidNonAttachedVideo', maxVideoStreamIndex: 31, audio: 'removeAll',
    drop: ['additionalVideo', 'subtitles', 'data', 'attachments'],
    extraTracks: 'stopUnlessExplicitlyAuthorizedByIndex',
    durationTolerance: { floorSeconds: DURATION_TOLERANCE_FLOOR_SECONDS, ratio: DURATION_TOLERANCE_RATIO, use: 'maximum' },
  },
} as const
