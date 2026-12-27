export interface TokenUsage {
  input: number
  output: number
  cached: number | null
}

export interface TokenRecord {
  id: string
  entryIds: readonly string[]
  agent: string
  model?: string
  reasoningEffort?: string
  source: string
  tokens: TokenUsage | null
  incomplete?: boolean
}

export const tokenRecords: readonly TokenRecord[] = [
  {
    id: 'codex-mcp-phase93-production-release-20261227',
    entryIds: ['webify-mcp-landing-page', 'webify-mcp-ready-badge'],
    agent: 'Codex',
    model: 'gpt-6.3-astra',
    reasoningEffort: 'ultra',
    source: 'Codex token_usage_record (main session and 3 subagents)',
    tokens: { input: 21_894_649, output: 40_046, cached: 21_661_763 },
  },
  {
    id: 'codex-mcp-phase91-landing-page-20261227',
    entryIds: ['webify-mcp-landing-page'],
    agent: 'Codex',
    model: 'gpt-6.3-astra',
    reasoningEffort: 'ultra',
    source: 'Codex token_usage_record (main session and 3 subagents)',
    tokens: { input: 18_496_691, output: 42_907, cached: 18_174_026 },
  },
  {
    id: 'codex-mcp-phase92-tool-badge-20261227',
    entryIds: ['webify-mcp-ready-badge'],
    agent: 'Codex',
    model: 'gpt-6.3-astra',
    reasoningEffort: 'ultra',
    source: 'Codex token_usage_record (main session and 2 subagents)',
    tokens: { input: 12_319_587, output: 24_071, cached: 12_178_309 },
  },
  {
    id: 'codex-mcp-phase-6-production-agent-20261226',
    entryIds: ['webify-mcp-compress-image-preview'],
    agent: 'Codex',
    model: 'gpt-6.3-astra',
    reasoningEffort: 'ultra',
    source: 'Codex token_count + CLI turn.completed.usage',
    tokens: { input: 49_851_382, output: 114_678, cached: 49_124_600 },
    incomplete: true,
  },
  {
    id: 'codex-recovery-04-release-20261226',
    entryIds: ['image-download-document-and-offline-fixes'],
    agent: 'Codex',
    source: 'Codex task telemetry at Recovery 04 release verification',
    tokens: { input: 10615254, output: 33957, cached: 10459040 },
  },
  {
    id: 'codex-video-frame-extractor-story-20261212',
    entryIds: ['video-frame-extractor-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 4766094, output: 28124, cached: 4487296 },
  },
  {
    id: 'codex-favicon-generator-story-20261212',
    entryIds: ['favicon-generator-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 4677327, output: 20381, cached: 4416640 },
  },
  {
    id: 'codex-android-tv-debloat-story-20261212',
    entryIds: ['android-tv-debloat-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 5260017, output: 21434, cached: 5138304 },
  },
  {
    id: 'codex-slimdeer-rename-story-20261212',
    entryIds: ['slimdeer-rename-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 11955882, output: 42549, cached: 11779328 },
  },
  {
    id: 'codex-local-llm-hardware-calculator-story-20261212',
    entryIds: ['local-llm-hardware-calculator-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 5529472, output: 25868, cached: 5390336 },
  },
  {
    id: 'codex-sensitive-file-redactor-story-20261211',
    entryIds: ['sensitive-file-redactor-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 3584771, output: 6215, cached: 3567360 },
  },
  {
    id: 'codex-sensitive-text-redactor-story-20261211',
    entryIds: ['sensitive-text-redactor-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 3301826, output: 8343, cached: 3179008 },
  },
  {
    id: 'codex-heic-to-jpg-story-20261210',
    entryIds: ['heic-to-jpg-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 2938892, output: 8952, cached: 2797952 },
  },
  {
    id: 'codex-app-icon-alpha-remover-story-20261209',
    entryIds: ['app-icon-alpha-remover-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 3138305, output: 13510, cached: 3034880 },
  },
  {
    id: 'codex-save-your-paper-story-20261206',
    entryIds: ['save-your-paper-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 5374600, output: 15771, cached: 5310976 },
  },
  {
    id: 'codex-target-size-tool-story-20261206',
    entryIds: ['target-size-one-tool-one-story'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 6114230, output: 11547, cached: 5927680 },
  },
  {
    id: 'codex-target-size-review-fixes-20261206',
    entryIds: ['compress-image-to-target-size-review-fixes'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 5924604, output: 14252, cached: 5806464 },
  },
  {
    id: 'grok-compress-image-to-target-size-v0-1',
    entryIds: ['compress-image-to-target-size-v0-1'],
    agent: 'Grok',
    source: 'Unavailable',
    tokens: null,
  },
  {
    id: 'codex-document-field-extractor-v0-1',
    entryIds: ['document-field-extractor-v0-1'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 41023539, output: 139239, cached: 40263296 },
  },
  {
    id: 'codex-markdown-to-html-v0-1',
    entryIds: ['markdown-to-html-v0-1'],
    agent: 'Codex',
    source: 'Unavailable',
    tokens: null,
  },
  {
    id: 'codex-favicon-generator-v0-1',
    entryIds: ['favicon-generator'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 17510437, output: 102549, cached: 17215232 },
  },
  {
    id: 'codex-svg-animation-presets-v0-1',
    entryIds: ['svg-animation-presets-v0-1'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 16502137, output: 106704, cached: 16200192 },
  },
  {
    id: 'codex-qr-generator-v0-1',
    entryIds: ['qr-generator-v0-1'],
    agent: 'Codex',
    source: 'Codex CLI token telemetry at verification checkpoint',
    tokens: { input: 24568990, output: 86250, cached: 24277376 },
  },
  {
    id: 'codex-local-llm-hardware-calculator-v0-2',
    entryIds: ['local-llm-hardware-calculator-v0-2'],
    agent: 'Codex',
    source: 'Codex task telemetry at verification checkpoint',
    tokens: { input: 12968053, output: 94766, cached: 12673280 },
  },
  {
    id: 'codex-android-tv-debloat-v0-1',
    entryIds: ['android-tv-debloat-v0-1'],
    agent: 'Codex',
    source: 'Codex CLI token telemetry at verification checkpoint',
    tokens: { input: 15637163, output: 101279, cached: 15236992 },
  },
  {
    id: 'codex-face-blur-launch',
    entryIds: ['face-blur-launch'],
    agent: 'Codex',
    source: 'Unavailable',
    tokens: null,
  },
  {
    id: 'codex-sprite-normal-map-generator-launch',
    entryIds: ['sprite-normal-map-generator-launch'],
    agent: 'Codex',
    source: 'Unavailable',
    tokens: null,
  },
  {
    id: 'codex-pdf-image-palette-launch-registration',
    entryIds: ['image-to-pdf-launch', 'pdf-to-image-launch', 'palette-extractor-launch'],
    agent: 'Codex',
    source: 'Unavailable',
    tokens: null,
  },
]
