# Webify MCP Phase 2 · Agent Contract & Reference Implementation

2026-12-13（北京时间） · 基线 `6bab4119152841393713c8337250ff05bb7c52ad` · 参考工具 `compress-image`

## 1. Executive Summary

Webify 已建立[独立的 DOM 契约 v1](AGENT_CONTRACT_SPEC.md)。Compress Image 是唯一参考实现。页面公开当前输入、被接受的提交、有效参数、实际应用参数、错误和可供下载的结果。授权宿主可以只凭这些标识完成选图、设置、提交、等待和下载。页面没有新增执行入口。

同一份本地 Recipe 在五种语言、四种视口完成 JPEG 压缩和文件读回。专项测试还覆盖 WebP、PNG、原件回退、取消、参数失效、异常和拒绝交付。`completed` 只说明当前输出可用。即使页面已经完成，本地宿主仍能因目录不可写、重名、浏览器拒绝下载或版本不明而停止。

已验证的执行方为本地 Playwright SDK 驱动的独立 Google Chrome。未验证两个 MCP 客户端，也未实现远程 MCP 或生产 Agent Mode。本次未部署。

## 2. Phase 1.5 Verification

开发前检查工作区、[Phase 0](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md)、[Phase 1](PHASE_1_BROWSER_EXECUTION_POC_REPORT.md)、[原始数据](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json)、[Phase 1.5](PHASE_1_5_RESULT_VALIDITY_REPORT.md)、仓库规范、工具注册、组件、处理器、PoC 及测试。前三个历史文件的 SHA-256 与 Phase 1.5 第 2 节逐个相符，内容未改写。

在改动契约前，运行以下两项检查。

```sh
node --test --test-name-pattern='changing compression quality' scripts/image-transform-output.test.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs
```

- 页面逻辑用例通过，旧版 Chrome PoC 的 10 个场景全部符合预期。输入 JPEG 166372 字节，质量 65 输出 25904 字节。改到 73 后禁止下载，改回 65 仍失效。过期下载事件为 0。重新按 73 处理并读回 30115 字节，原件完整。证据在本机 `.cache/mcp-phase15/sdk-VNTrxt/results.json`。
- [组件规范第 307 行](../TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency)已有结果有效性原则。压缩页使用 `isResultValid`、同步质量侦听、`File` 引用比较、`generation` 和中止信号。下载前由 `downloadImage()` 复核。
- [useStaleResult](../../app/composables/useStaleResult.ts) 供目标大小压缩、视频剪辑、视频缩略图和联系表等四处使用。普通压缩页有自己的失效机制，本次保留原实现，没有迁移到 `useImageTransformOutput` 或再建一套失效逻辑。
- Phase 1.5 另有文档元数据测试的 4 项 XLSX 和 1 项加密 PDF 已知问题，未纳入本次通过数。它们不在图片处理链路内。未发现阻塞本阶段的压缩业务问题。

## 3. Final Architecture

| 层 | 来源与责任 |
|---|---|
| 工具身份 | [tools.ts](../../app/data/tools.ts#L38) 和 [ToolId](../../app/data/tools.ts#L74) 提供工具、发布状态和基础路径。SDK 通过 `buildLocalePath` 生成语言路径，检查 `ready` 和 `localOnly`。 |
| 业务 | 原有选取、签名验证、解码、压缩处理器、Worker、WASM、预览和下载逻辑。业务层不读取 DOM 属性来决定结果是否有效。 |
| 描述 | [contract.ts](../../app/agent/contract.ts) 提供版本、状态和错误类型。[单工具元数据](../../app/agent/tools/compress-image.ts) 通过 `ToolId` 关联，不复制路由或发布状态。 |
| 工作区 | [压缩页](../../app/pages/image-tools/compress-image.vue#L389) 将计算属性绑定到原有布局和实际控件。弹窗下载在 Portal 中单独标识。 |
| 本地验证 | [固定 SDK 步骤](../../scripts/mcp-poc/compress-image-contract.mjs) 读取本地 JSON，检查控件和结果。[隔离环境](../../scripts/mcp-poc/local-session.mjs) 管理授权的合成文件、网络和落盘。 |

未增加运行时依赖、公开路由、完整注册表、MCP SDK、通用解释器或全局执行 API。压缩页仅从工具元数据模块导入结果类型。生产客户端构建产物中未检出 `localPlaywrightSdk`、`isolatedLocalBrowser`、`productionAgentMode` 或 Fixture 版本。工作区所需的 `data-agent-*` 属性保留在工具页面中。

## 4. Agent Contract Specification

完整规则见[规范第 3–13 节](AGENT_CONTRACT_SPEC.md#3-dom-attribute-specification)。DOM 版本为字符串 `1`，与应用、协议和 Fixture 版本独立。唯一根节点覆盖两栏和控制区，排除 H1、面包屑及站点导航。下列为实际 DOM 的属性摘录，省略其他属性、内容和中间布局节点。

五种语言的 SSR 响应均为以下初始值，提交按钮禁用。客户端挂载后才报告 `idle`。

```html
<div data-agent-tool="compress-image" data-agent-version="1"
     data-agent-state="mounting" data-agent-input-revision="0"
     data-agent-execution-id="0"></div>
```

场景 01 的 Chrome 实际读数来自 `results.json` 的 `example.root`、`example.controls.result` 和 `example.controls.download`。

```html
<div data-agent-tool="compress-image" data-agent-version="1"
     data-agent-state="completed" data-agent-input-revision="1"
     data-agent-execution-id="1" data-agent-input-type="image/jpeg"
     data-agent-effective-mode="quality" data-agent-effective-quality="65"
     data-agent-execution-revision="1" data-agent-applied-mode="quality"
     data-agent-applied-quality="65" data-agent-outcome="compressed">
  <div data-agent-id="result" data-agent-input-revision="1"
       data-agent-execution-id="1" data-agent-outcome="compressed"
       data-agent-applied-mode="quality" data-agent-applied-quality="65">
    <button data-agent-id="download" data-agent-input-revision="1"
            data-agent-execution-id="1" data-agent-outcome="compressed"
            data-agent-applied-mode="quality" data-agent-applied-quality="65"></button>
  </div>
</div>
```

打开预览后，`preview-download` 带有相同的五项结果绑定。改为 73 时根节点为 `stale`，有效质量为 73，上次应用质量仍为 65。此时根节点没有 `outcome`，两个下载入口和结果行都不再暴露可用目标标识。用户仍能查看标明原质量的历史预览。

## 5. Compress Image Reference Implementation

| 能力 | 实际行为和位置 |
|---|---|
| 选取 | 原生 `source-file` 和可见的 `choose-file`。单个非空静态 JPEG、PNG、WebP。沿用[文件签名、动画与解码检查](../../app/processing/image-compression/image.ts#L105)。清空使用真实的 `replace`。 |
| 质量 | [共享常量](../../app/processing/image-compression/constraints.ts) 定义格式、范围 40–100、步长 1、默认值 82。数字框是草稿，失焦或 Enter 规范化。核对数字框、滑块与 `effective-quality`。 |
| PNG | 固定 `lossless`。无质量控件、有效质量或应用质量值。任务沿用现有 PNG 优化器。 |
| 输出 | [实际任务与输出快照](../../app/pages/image-tools/compress-image.vue#L280) 保存同一次提交的数据。只有实际提供的 Blob 严格更小才为 `compressed`，否则提供原件并标记 `unchanged`。 |
| 故障 | 保留 UI 翻译。`invalid_input`、`unsupported_format`、`input_read_failed`、`processing_failed` 来源于输入检查和处理阶段。`download_start_failed` 只表示页面捕获了发起下载的同步异常。取消和过期独立表示。 |

## 6. Business State Integration

[状态投影](../../app/pages/image-tools/compress-image.vue#L65) 依次读取挂载、读取、错误、处理、`isResultValid`、历史结果、通知和已验证元数据。`mounting`、`idle`、`reading`、`ready`、`processing`、`completed`、`stale`、`cancelled`、`error` 都由已有状态或挂载事实派生。没有另设可写的 Agent 状态机。视觉 `TransformStatus` 和提示延迟独立保留。

`completed` 从 `isResultValid` 派生。输出分类直接使用实际交付 Blob 的 `savings.isSmaller`。[结果绑定](../../app/pages/image-tools/compress-image.vue#L92) 只在允许交付时生成。[主下载](../../app/pages/image-tools/compress-image.vue#L454)和[弹窗下载](../../app/pages/image-tools/compress-image.vue#L539)仍共用[同步下载保护](../../app/pages/image-tools/compress-image.vue#L349)。主机检查属性不会绕开此保护。

## 7. Input Revision and Execution ID

- `input-revision` 在[清空](../../app/pages/image-tools/compress-image.vue#L207)时递增。选择、无效选择和同一文件重选均经过清空。点替换后再选择共增加两次。编号不编码路径、内容、名字或身份。
- `execution-id` 从 0 开始，只有通过入口检查的真实提交加一。`execution-revision` 和 `applied-*` 直接取自交给处理器的同一快照。清空后保留上次编号及任务所属代次，移除不属于当前输入的应用参数。
- 内部 `generation` 还包含读取、重置和取消，继续配合 `AbortController` 阻断迟到回调。它没有对外充当执行编号。重新挂载会重置公开编号，宿主须同时确认工作区实例和导航地址。
- 宿主记录提交前的输入代次和执行编号，完成时确认输入未变、任务属于该输入、执行编号恰好加一、参数和输出绑定一致。可在首次轮询时直接收到 `completed`，无需看到 `processing`。

## 8. Shared Component Changes

[FilePicker](../../app/components/file/FilePicker.vue#L175) 的可选 `agentIds` 分别传到真实 input 和默认按钮。自定义 `trigger` 通过 `agentId` 自行绑定到活动按钮。未配置时没有新增 DOM 标识。`accept`、`multiple`、禁用、拖放、粘贴、重选和校验逻辑保持原状。

[TransformToolLayout](../../app/components/tools/TransformToolLayout.vue#L26) 只在 `agentRegions` 开启时标记 `input-panel`、`output-panel` 和 `controls`，不推断状态或文件交付。组件可按需复用。其他工具仍需单独验证业务、代次和宿主能力，不能凭引入组件宣称兼容。

## 9. Agent Metadata

[内部元数据](../../app/agent/tools/compress-image.ts#L7) 定义 `local-browser`、单输入、参数适用条件、手动提交、同格式同尺寸单文件输出、宿主能力和证据位置。入口、导航和站点索引没有批量加载元数据。

| 能力 | 结论 |
|---|---|
| Contract | Implemented，v1 |
| Local Playwright SDK | Verified，范围见第 12 节 |
| Playwright MCP | Not Verified |
| Chrome DevTools MCP | Not Verified |
| Remote MCP | Not Implemented |
| Production Agent Mode | Not Implemented |

## 10. Updated PoC Recipe

[完整本地 Fixture](../../scripts/mcp-poc/fixtures/compress-image.contract.json) 如下。`$files` 和 `$outputDirectory` 是本地授权占位符。脚本只调用固定的本地 SDK 步骤，不接受外部代码、命令或任意 URL。旧版 JSON 仅复用回执约束。负向测试中的重试由测试代码明确发起，正常流程遇到错误会停止。

```json
{
  "fixtureOnly": true,
  "version": "0.2.0-poc",
  "contractVersion": "1",
  "toolId": "compress-image",
  "executionMode": "local-browser",
  "scope": "[data-agent-tool='compress-image']",
  "requires": ["isolatedLocalBrowser", "restrictedNetwork", "authorizedFileSelection", "domAttributes", "formControls", "downloadEvents", "exclusiveLocalSave", "fileReadBack", "imageDecode"],
  "steps": [
    { "action": "check_permissions", "input": "$files", "count": 1, "syntheticOnly": true, "output": "$outputDirectory", "separate": true, "writable": true },
    { "action": "navigate", "origin": "$localDevOrigin", "path": "$registryLocalePath", "redirects": false, "timeoutMs": 45000 },
    { "action": "wait_for", "state": "idle", "require": ["uniqueRoot", "knownVersion", "noResult"], "remember": ["inputRevision", "executionId"], "timeoutMs": 30000 },
    { "action": "select_files", "target": "source-file", "value": "$files" },
    { "action": "wait_for", "state": "ready", "require": ["nextInputRevision", "sameExecutionId", "matchingMime", "noResult"], "timeoutMs": 40000 },
    { "action": "set_parameter", "whenMime": ["image/jpeg", "image/webp"], "target": "quality", "value": "$quality", "ifOmitted": "verifyDefault", "commit": "blur", "readBack": ["quality", "quality-slider", "effectiveQuality"] },
    { "action": "verify", "whenMime": ["image/png"], "effectiveMode": "lossless", "absent": ["quality", "quality-slider", "effectiveQuality", "appliedQuality"] },
    { "action": "click", "target": "submit", "count": 1, "require": ["sameInputRevision", "sameExecutionId", "confirmedParameters"] },
    { "action": "wait_for", "state": "completed", "require": ["sameInputRevision", "nextExecutionId", "matchingExecutionRevision", "confirmedParameters", "matchingAppliedParameters"], "timeoutMs": 90000 },
    { "action": "verify", "targets": ["result", "download"], "matchRoot": ["inputRevision", "executionId", "appliedMode", "appliedQuality", "outcome"], "outcomes": ["compressed", "unchanged"] },
    { "action": "download", "target": "download", "recheckCurrentResult": true, "listenBeforeClick": true, "count": 1, "timeoutMs": 30000 },
    { "action": "verify_file", "destination": "$outputDirectory", "overwrite": false, "require": ["downloadCompleted", "sameFormat", "decodedDimensions", "pngPixelsIfApplicable", "smallerOrByteIdenticalFallback", "exclusiveSave", "diskReadBack", "sourceIntact"] }
  ],
  "stopOn": ["permissionDenied", "unexpectedRequest", "navigationChanged", "unknownVersion", "ambiguousTarget", "error", "cancelled", "stale", "inputChanged", "executionChanged", "parameterMismatch", "timeout", "collision", "downloadFailed", "verificationFailed"],
  "onStop": { "closeIsolatedContext": true, "retry": false, "deliver": false }
}
```

## 11. Before / After Comparison

| 检查项 | 历史 PoC | Phase 2 |
|---|---|---|
| 就绪 | Dock 和视觉箭头 | 唯一工作区、已知版本、`mounting` → `idle` |
| 控件 | 样式类、表单结构和页面 ID | 工作区内唯一 `data-agent-id`，弹窗下载另设作用域 |
| 输入和任务 | 文件选择及视觉状态推断 | 页面实例、输入代次、被接受的提交编号及参数快照 |
| 输出 | 验证按钮、预览和实际文件 | 增加 `result` 和下载绑定、过期拒绝、落盘前复核，沿用宿主字节校验 |
| 多语言 | 执行与页面表现检查混合 | 核心操作只用契约属性。独立的 UI 断言核对翻译、可访问名称、尺寸和预览。截图仅供人工复查。 |

## 12. Regression Test Results

### 12.1 环境与复跑

macOS，Node 24.19.0，pnpm 11.25.0，`playwright-core` 1.61.0，Google Chrome 158.0.8127.108。本机开发服务仅监听回环地址。以下命令从仓库根目录运行。开发服务和验收命令分别在两个终端执行。

```sh
NUXT_TELEMETRY_DISABLED=1 NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled \
NUXT_SERVER_API_ENABLED=false WRANGLER_SEND_METRICS=false \
NUXT_PUBLIC_SITE_URL=https://webify.tools \
pnpm dev --host 127.0.0.1 --port 43138 --no-fork
```

```sh
pnpm test:agent-contract
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/result-validity.e2e.mjs convert-image smart-print markdown-to-html
pnpm test:changelog:browser http://127.0.0.1:43138 .cache/mcp-phase2/changelog
```

`pnpm test:agent-contract` 执行 `node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --matrix`，包含更新后的本地 PoC、契约专项和语言视口矩阵，合计 36 个独立上下文。每次运行都会创建新的 `sdk-*` 目录。此处引用的 `.cache` 证据保留在验证机器上，未随代码发布。

### 12.2 静态检查、处理器与组件

| 命令 | 实际结果 |
|---|---|
| `pnpm lint` | 通过，最终无警告 |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过，有 Vite 大分块和插件耗时提示 |
| `pnpm test:unit` | 238/238，含语言目录、字段、插值、Sitemap 和更新日志 |
| `pnpm test:components` | 24/24，含默认和自定义触发器、单选、多选、重选、拖放、粘贴、禁用和可选区域 |
| `pnpm test:images` | 9/9 + 7/7，含原失效用例、重复提交、迟到结果、无效替换和实际任务绑定 |
| `pnpm test:analytics` | 5/5 |
| `pnpm test:tool-stats` | 7/7，本地 D1。受限环境复跑时缺少监听权限，允许本地监听后复核通过 |

静态审查覆盖 diff、组件、任务生命周期、翻译、签名验证、异常处理、取消和资源释放。安全检查见第 13 节。未修改算法、Worker 消息格式或依赖锁文件。

### 12.3 Chrome 专项及业务回归

[测试脚本](../../scripts/mcp-poc/compress-image.e2e.mjs#L84) 的 16/16 个场景符合预期。表中失败和停止指被测操作的预期结果。最终记录为 `.cache/mcp-phase2/sdk-Kdo1sQ/results.json`，`passed` 为 `true`。字节数仅代表本次合成样本和浏览器。

| 场景 | 观察结果 |
|---|---|
| 01 自定义 JPEG | 320 × 192，质量 65，166372 → 25904 字节。根、结果和下载均绑定输入 1、任务 1。 |
| 02 已优化原件 | 质量 100，2320 → 2320 字节，`unchanged`。原图、预览和下载字节一致，改参后撤销交付。 |
| 03 历史结果 | 弹窗有效下载与主下载字节相同。65 → 73 → 65 仍为 `stale`，两次宿主拒绝和强制触发禁用按钮均未产生过期下载。重新按 73 处理，任务 2 输出 30115 字节。 |
| 04 替换输入 | 清空即撤销旧结果。WebP 质量 55 生成 18776 字节，输入代次 3、任务 2。 |
| 05 取消、重复提交和 PNG | 延迟本地 Worker，处理中重复提交未增加编号。取消后释放等待，旧任务未交付。重试 22503 → 8073 字节，256 × 160，逐像素一致，无质量值。 |
| 06 目标重名 | 返回 `collision`，既有内容完整，未报告交付。 |
| 07 非法签名 | 伪 JPEG 被拒绝，页面码 `unsupported_format`，保留本地化提示。重选有效 JPEG 后可交付。 |
| 08 输出目录不可写 | `EACCES`，宿主在点击前停止，下载事件 0。 |
| 09 浏览器拒收 | 页面已完成，浏览器触发事件但拒收。回执 `download_failed`，`downloadCompleted`、`fileSaved`、`outputVerified` 均为 `false`。 |
| 10 同文件和同名替换 | 重选同一文件，随后换入同名、同字节数、同尺寸但内容不同的文件。输入代次 5、任务 3，输出 1117 字节。离开释放预览，返回无历史下载。 |
| 11 默认质量和快速完成 | 默认 82，首次检查前已完成。相同输入和参数再提交，任务 1 → 2，最终 37328 字节。 |
| 12 WebP 规范化 | 12 → 40，101 → 100，54.6 → 55。应用 55 后 40766 → 18776 字节。 |
| 13 迟到读取 | 挂起 JPEG 读取，换入 WebP 并完成，再释放旧读取。有效输出仍属于代次 3 的 WebP。 |
| 14 处理失败 | `processing_failed` 保留应用质量及任务编号。重试清错，任务 2 交付 25904 字节。 |
| 15 未知版本 | 在已完成页面改为 `999`，SDK 拒绝操作。下载 0，输出目录为空。 |
| 16 失败恢复 | 空文件、读取异常、同步点击异常依次得到 `invalid_input`、`input_read_failed`、`download_start_failed`，新提交恢复。 |

专项初跑时发现预览弹窗有两个 `status` 区域。修正 UI 断言以核对其中的实际质量文案，未更改页面行为。随后两次完整运行通过，最后一次还验证了首次检查即完成、旧参数改回后宿主拒绝、保留的任务代次和落盘前事件数量。

未接入契约的 `convert-image`、`smart-print`、`markdown-to-html` 在原回归脚本中全部通过，过期事件均为 0。Markdown 初跑遇到开发依赖预构建期间的水合警告和旧脚本等待 Dock 超时。单独检查时有一个编辑器、零个 Agent 标识和零个页面错误，稳定后重跑三项均通过。证据为 `.cache/mcp-phase15/tools-0ss3CO/results.json`。已有更新日志改动的 Chrome 检查还通过了 50 组 SSR 语言日期、20 组布局和 2 个时区。

### 12.4 语言、视口与翻译

按 `supportedLocales` 检查 `en`、`zh-cn`、`zh-tw`、`ja`、`es`。四档视口分别为 1440 × 960、768 × 1024、390 × 844、320 × 600。20/20 组合均完成同一套选择、校验、参数提交、等待、下载、预览、失效和重选。每次质量 65 均读回 25904 字节。以 83 再次处理后切换到下一种语言，工作区实例、输入、执行和有效结果都保留。

工作区实测宽度依次为 960、720、342、272 px，居中。未发现页面横向溢出或操作按钮裁切。长文件名按原设计省略。检查 H1、选择、质量、格式错误、处理中、取消、成功、下载、预览、重压、失效和语言菜单。核对五份语言目录及 `{format}` 插值，契约本身没有新增 UI 文案。开发模式下窄屏预览底部可能叠加 Nuxt 开发工具浮层，顶部下载和关闭操作可用。

最终运行保留 34 张本机截图，位于 `.cache/mcp-phase2/sdk-Kdo1sQ/`。可查看 `en-1440-empty.png`、`zh-cn-1440-result.png`、`zh-tw-768-result.png`、`es-390-result.png`、`ja-320-preview.png` 和 `es-320-stale.png`。截图不参与 Recipe 决策。

### 12.5 SEO、GEO、Sitemap 与 llms

保持开发服务运行并按顺序执行下列检查。

```sh
pnpm check:seo http://127.0.0.1:43138 https://webify.tools .cache/mcp-phase2/checks/seo.json
pnpm check:geo http://127.0.0.1:43138 https://webify.tools .cache/mcp-phase2/checks/geo.json
pnpm check:llms
pnpm test:llms
```

- SEO 通过 303/303 个页面语言组合、512/512 个重定向、60 条 SSR FAQ、295 个 Sitemap URL 和 14/14 个预期 404。压缩页五种语言的 Title、Description、H1、canonical、hreflang、OG、robots、`WebApplication` 和 `BreadcrumbList` 均保持原有配置。
- GEO 通过 295/295 个 SSR 组合和 220 份工具说明。`check:geo` 先按[生成规则](../LLMS_GENERATION.md)生成两个 llms 文件，Git 无内容差异。`check:llms` 通过，`test:llms` 9/9。
- 另以禁止重定向的本地请求检查 `/sitemap.xml`、`/robots.txt`、`/llms.txt`、`/llms-full.txt`，全部 HTTP 200、UTF-8。XML 解析成功，robots 指向正式站点地图。295 个唯一 URL 与完整清单完全相同，每种语言 59 个，其中共有 220 个工具页、40 个分类页。逐项对照注册表的发布和索引条件。简版 65 个链接均指向正式 URL 或索引资源。两份文本响应与生成文件逐字节一致。
- 命令日志和额外请求结果保留在 `.cache/mcp-phase2/checks/`，包括 `contract-final.log`、`seo.json`、`geo.json`、`inventory.json` 和 `test-llms.log`。公开 MCP 介绍页及可用性表述未调整。

## 13. Security Boundary

DOM 只提供可读、可篡改的描述。检查根节点和目标上的属性名与值域，仅使用枚举、标识、短序号和参数。未写入文件名、路径、哈希、字节、Blob URL、预览、身份、凭据或异常堆栈。文件名仍由原界面以文本显示，预览仍由页面管理本地对象 URL。没有新增 HTML 注入、任意指令监听器、网络上传、分析事件或服务端接口。

本地 SDK 使用临时目录和独立 Chrome 上下文，无个人浏览器连接。禁用扩展和 Service Worker。合成源文件只读，目录分离，验证签名、解码、尺寸和字节后才独占创建目标文件，随后读回并核对源文件。点击前订阅下载，在点击后和写入目标前再次检查当前结果。点击同步失败、拒收、冲突和验证失败均不会被当成交付。

最终 36 个上下文中，网络记录为 39880 次本地成功请求，58 次统计请求在本地拦截，36 次开发 WebSocket 被阻止。广告、外部分析、意外请求、合成文件标记命中和页面或控制台错误均为 0。没有把文件交给外部服务。上述隔离只覆盖本地实验。

## 14. Known Limitations

- 仅本地 Chrome 与合成单图实测。没有跨浏览器、大文件压力、生产边缘、广告后台或任意 Agent 兼容性结论。实验室的 2 MiB 和 1024 × 1024 像素限制用于合成样本，不是页面提供的资源保证。
- 结果编号只在当前页面实例内有效。真实宿主仍须校验来源、工作区、权限、路径、冲突和下载内容。页面无法确认磁盘写入或证明外部系统可信。
- `unchanged` 可能保留原始元数据。即使成功保存，若目标是缩小体积也应明确报告未缩小。没有对所有压缩结果作元数据清除承诺。
- 普通页面仍运行原有站点功能。本次没有生产无广告模式、通用 Recipe Schema、Runner、WebMCP、独立 Runtime 或公开能力分发，也没有测量 Token 节省。

## 15. Modified Files

| 类别 | 相对仓库根目录的文件 |
|---|---|
| 契约与规范 | `AGENTS.md`、`app/agent/contract.ts`、`app/agent/tools/compress-image.ts`、`docs/mcp/AGENT_CONTRACT_SPEC.md`、本报告 |
| 工作区与公共组件 | `app/pages/image-tools/compress-image.vue`、`app/components/file/FilePicker.vue`、`app/components/tools/TransformToolLayout.vue` |
| 约束复用 | `app/processing/image-compression/` 下的 `constraints.ts`、`image.ts`、`types.ts` |
| 测试 | `package.json`、`scripts/file-image-components.test.mjs`、`scripts/image-transform-output.test.mjs`、`scripts/mcp-poc/` 下的 `compress-image-contract.mjs`、`compress-image.e2e.mjs`、`local-session.mjs`、`fixtures/compress-image.contract.json` |
| 原工作区已有变更，随全部代码保留 | `AGENTS.md` 的北京时间规则、`app/data/changelog.ts`、`app/data/token-usage.ts`、`app/pages/changelog.vue`、`app/utils/calendar.ts`、`app/utils/changelog.test.ts`、`docs/changelog-pending.json`、`scripts/changelog.e2e.mjs`、`app/i18n/` 下的 `changelog.ts`、`localize-message.ts` 及五份语言文件、`app/processing/image-compression/README.md` |
| 原工作区已有历史资料，原样纳入版本管理 | 第 2 节列出的 Phase 0 报告和 Phase 1 报告及结果 JSON |

本次为已有工具改进，不单独登记公开条目或用量。既有 Save Your Paper 故事及用量属于历史记录。以下为 Phase 2 的完成信息。

```text
Changelog
- Update: Agent Contract v1 and Compress Image reference implementation
- Related tools: compress-image
- Development completed: 2026-12-13 (Asia/Shanghai)
- Changelog date (Asia/Shanghai): N/A
- Changelog recorded: No (existing tool)

Token Usage
- Input: Unavailable
- Output: Unavailable
- Cached: Unavailable
- Total: Unavailable
- Source: Unavailable
- TokenRecord ID: Unavailable
```

## 16. Recommended Phase 3

建议下一阶段先验证 Agent Mode 的流量隔离，范围限定为可审计的首屏和导航行为。

1. 检查 `nuxt.config.ts`、首份 SSR 文档、响应头、缓存键和 Cloudflare 边缘注入。在加载任何外部资源之前决定是否禁用非必要副作用。可伪造的模式标记不能授予文件或业务权限。
2. 在 `app/plugins/analytics.client.ts`、`app/layouts/default.vue`、`app/components/tools/OpenPixel.client.vue` 和 `app/composables/useToolStats.ts` 核对首屏、预取和客户端换页。审查 `SiteHeader`、`HomeDockbar`、首页及工具列表的请求来源。
3. 用隔离文档和假资源测试直达、刷新、切换语言、SPA 过渡、错误页、返回普通模式和缓存命中，核实不会触发真实广告、GA 或工具统计。已加载外部脚本的文档需要重新建立干净上下文。
4. 分开记录各客户端的文件授权、控件读回、下载事件和本地验证能力。缺失任一必要能力时停止，不扩大兼容性声明。

以上仅为后续建议。本次工作止于 Phase 2。
