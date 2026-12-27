# Phase 8.5 · 视频工具的本地执行与输出验收

五个入口分别通过本地验收，现有 **33 个工具**可通过本地 MCP 发现。生产资格仍限于 Compress Image。正式回环 MCP 与 Google Chrome 运行共 14 例，包含视频工具 12 例和受影响的 Split PDF 回归 2 例。没有部署、推送或登记发布日志。

## 1. 开发前 Git 基线

2026-12-27，`main` 和 `origin/main` 同为 `201894429da00a5135fe97fc8ecae6d89a0c23e4`。开始时已有 180 个工作区状态项，包含此前适配和待发布资料。本次用 `.cache/p85/before`、`before.diff` 和 `before.sha` 区分原有改动，包含原有未跟踪文件。已推送基线的 CI 见 [8.4 记录](PHASE_8_4_METADATA_TEXT_CALCULATOR_REPORT.md)。本地增量没有远程 CI 或生产验收结果。

核对 AGENTS、页面结果有效性规范、四份 MCP 规范、[8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)、现有 8.2.2 至 8.2.5 报告、[8.3 文档工具](PHASE_8_3_DOCUMENT_TOOLS_REPORT.md)、8.4 报告与实际注册表。基线为 Schema 1–8、本地可见 28 项。此前 PNG Optimizer 缺少 8.2.1 报告和注册项，本阶段未补列。Video Trimmer 已在 Schema 2 中验收。

## 2. 实际入口和正式 Recipe

下表路径以 `https://webify.tools` 为规范源。验收校验规范路径后只映射到临时本机 Worker。链接为与正式英文查询一致的 JSON。

| 工具 | toolId 与 Recipe | 英文 Agent Mode 路径 |
| --- | --- | --- |
| Remove Audio from Video | [video-mute](video-mute.recipe.json) | `/en/video-tools/video-mute?mode=agent` |
| Video Contact Sheet Generator | [video-contact-sheet](video-contact-sheet.recipe.json) | `/en/video-tools/video-contact-sheet?mode=agent` |
| Video Frame Extractor | [video-frame-extractor](video-frame-extractor.recipe.json) | `/en/video-tools/video-frame-extractor?mode=agent` |
| Increase Video Volume | [increase-video-volume](increase-video-volume.recipe.json) | `/en/video-tools/increase-video-volume?mode=agent` |
| Decrease Video Volume | [decrease-video-volume](decrease-video-volume.recipe.json) | `/en/video-tools/decrease-video-volume?mode=agent` |

## 3. 能力、参数和时限

- **移除音轨**和**两个响度工具**读取单个非空 MP4 或 WebM。桌面能力允许时上限 100 MiB，保守上限 50 MiB，选文件前按实际 `byte-limit` 限制。静音没有可调参数，保留视频流索引范围 0–31，读取和处理分别最多等待 90 秒、240 秒。
- **视频联系表**校验 MP4 或 WebM 标识、容器签名和原生可解码性。采样 4、9、16、25 帧，默认 9。列数 2–5，默认 3。间距 0–24 px，默认 8。默认黑底、时间戳开、序号关，可选白底。PNG 默认，JPEG 质量 40–100%，默认 90%，PNG 无质量参数。单帧长边至多 480 px，不放大。总画布单边至多 4096 px、总计 16,000,000 像素。读取 30 秒，生成 180 秒。
- **帧提取**使用浏览器可解码的 `video/*`。默认自动提取 10 帧，须在选文件前授权。计数为 1–100，间隔默认 1 秒，最小值和步长 0.1 秒。超过 100 帧拒绝。按源尺寸编码 JPEG，质量 0.92。自动首批及改参后手动生成各有 180 秒上限。可选单张、指定的有序成员或获准的整批 STORE ZIP。组和解压预算各至多 64 MiB，来源为 Recipe 宿主策略。
- **两个采样工具**要求尺寸有效、时长有限且大于零。没有套用响度工具的 600 秒限制，仍须核对宿主文件、时长、像素及输出预算。原生 seek 不保证逐帧精确。
- **增减音量**仅适配 MP4/H.264 或 WebM/VP8、VP9。容器与有时长报告的音视频流均不得超过 600 秒。自动分析最多等待 300 秒，手动调整和复测最多 720 秒。预设 −14、−16（默认）、−23 LUFS，自定义 −36 至 −5 LUFS，步长 0.1。增大和减小分别要求目标高于和低于原值，差值须大于 0.2 LU。无音轨、无法测量的静音、方向冲突、已在容差内、超界或步长错误均停止。

## 4. Adapter 与 Recipe

使用 DOM Contract `1`、Recipe `1.0.0`、Schema `9`。新版本明确干净上下文、轨道授权、采样批次与独立响度测量要求。沿用原动作和状态，旧宿主遇到未知版本或缺失能力须在选文件前停止。没有脚本、命令、任意选择器或媒体实参。注册表以外的页面不会自动获得资格。

三个定义模块分别维护静音、两种采样、两种响度流程。增减音量由同一个工厂和工作区按方向区分。使用唯一根节点、输入代次、执行编号、执行代次、有效值与实际应用值绑定结果。读取、处理和取消使用现有状态及细分阶段。监听下载后再点击一次，等待实际下载结束并复核绑定。进度百分比、预览及旧链接均不能证明成功。

## 5. 已复用模块

- 复用 Agent Mode、文件选择、Video Trimmer 的长任务流程、步骤构造器、严格校验器、Registry、Discovery Cards 与回环 MCP SDK 测试宿主。
- 实际工作由原页面上的 FFmpeg WASM、响度分析和归一化、浏览器视频解码、时间生成、Canvas 布局与图片编码完成。原生 FFmpeg 和 ffprobe 仅用于本机构造合成样本和独立验收。
- 沿用真实下载事件、原件对比、排他写入与读回、图片结构检查、离线解码、有界多产物分批暂存和 STORE ZIP 验证。整组验证后才写出。若只写入部分成员，报告实际完成项并停止，不承诺文件系统事务。

## 6. 公共改动及原因

- `openVideoPage` 组合已有导航和就绪步骤，在文件选择之前增加 controller、注册记录和 CacheStorage 检查。实验室对视频启用真实 Service Worker API 观察，避免拦截注册后误判隔离已生效。
- `useVideoSamplingContract` 共享两种采样页面的代次与结果绑定。修改格式或质量后即使复用画布，也须为新编码分配新编号。预览变化不生成任务。
- `video-loudness/constraints.ts` 提供不依赖浏览器环境的业务常量，原类型模块继续导出。页面和 Recipe 共用容差、目标范围和时限相关常量，没有改写处理算法。
- 暂存模块支持按位置选择帧，归档读取器补充帧文件名与时间核对。视频验证器只在受限本地临时目录处理合成媒体，显式指定容器解析器、禁用外部媒体引用、仅允许文件协议，并限制子进程输出及时长。未增加依赖、API 或通用执行框架。

## 7. 静音旧结果漏洞及修复

**已先复现。** 真实 Chrome 中对 160×120、1 秒合成视频完成静音，再分别选择空 MP4 与不支持的 TXT。页面提示错误，但仍有 1 个旧下载入口，点击得到与上次下载完全相同的 SHA-256。修复前后记录见 `.cache/p85/mute/repro.log` 和 `repro-after.log`。

将选择失效处理提前到校验和文件组件拒绝分支，先递增代次、取消旧任务、释放输出 URL、清除探测及音频状态。异步返回和下载再检查当前任务。两项回归均为零旧入口。另测同文件重选、已分离的旧按钮、损坏容器、无音轨、可探测但无可用包的处理失败、取消及恢复。联系表的无效替换也撤销旧结果。

正式双音轨样本在额外轨道授权后生成 45,556 字节 MP4。独立检查得到 1 条 H.264 视频、0 条音轨、无附加流、320×180、6.000 秒。完整解码通过，压缩视频数据摘要与源流一致，原件未变。时长误差上限取 0.5 秒与源时长 2% 中的较大值。

## 8. 采样和多文件实测

使用 6 秒、24 fps、320×180 的合成 MP4，红色随时间升高、绿色下降。独立解码下载文件，在多处取样比对时间标记，并检查网格空隙、背景及标签区域。

| 场景 | 实际设置与执行 | 下载文件实测 |
| --- | --- | --- |
| 联系表 | 2×2，白底，间距 16 px，序号和时间戳开启。按行采样 0.75、2.25、3.75、5.25 秒 | 均为 688×486。PNG 16,720 字节，红通道 51、97、142、187。JPEG 质量 86%，15,759 字节，红通道 50、97、141、187 |
| 默认提取 | 自动编号 1，沿用 10 帧中的第 4 帧 | 仅 1 张 JPEG，约 1.9997 秒，红通道 88 |
| 按数量 | 5 帧，手动编号 2，仅授权位置 5、1、3 | 依次对应 5.999、0、2.9995 秒，红通道 208、30、118 |
| 按间隔 | 1.2 秒，手动编号 2，授权全批 ZIP | 6,236 字节，5 张 JPEG 对应 0、1.2、2.4、3.6、4.8 秒，红通道 30、65、102、137、174 |

联系表取等分区间中点，时间戳向下取整。按数量只取一张时取中点，多张覆盖零至安全末点。末点为时长减去 1 ms 和时长千分之一中的较小值。间隔从零开始按倍数采样。逐件核对字节数、位置、时间、结构、解码像素和原件。ZIP 按位置升序验证 `frame-NNN-[HHh]MMmSSsmmm.jpg`、路径、重复名、链接、CRC、数量、展开预算与全部成员。样本未出现空白、乱序或异常重复。修改再改回设置、101 帧、取消、无效替换和归档期间的批次失效均禁止交付旧结果。

另做一次真实 Chrome 竞态试验。暂停 ZIP 中第一个 JPEG 的异步读取，修改提取数量后再放行读取。旧下载入口消失，第二次执行生成 3 帧，下载事件和页面异常均为零。见 `.cache/p85/zipRace.log`。

## 9. 响度调整测量

最终下载由本地 ffprobe 检查流和时长，再用独立 FFmpeg 解码、计算视频包负载摘要并读取 loudnorm 测得的输入响度与峰值。测量和页面对应读数差值上限为 0.1。接受条件还包括方向正确、目标误差不超过 0.5 LU、真峰值不超过 −1.5 dBTP、视频时长差不超过 250 ms。

| 入口 | 原始 LUFS | 目标 LUFS | 文件实测 LUFS | True Peak / dBTP | 输出 |
| --- | ---: | ---: | ---: | ---: | --- |
| Increase | −18.78 | −14 | −14.02 | −9.86 | 148,971 字节 |
| Decrease | −18.78 | −24.5 | −24.52 | −20.01 | 154,088 字节 |

两件均为 MP4、320×180、6 秒、H.264 视频原样复制和单条 48 kHz AAC。无额外流，输入文件完整。改参撤销旧结果，错误方向、无音轨、静音和取消均不能交付。另用尖峰样本请求 −5 LUFS，得到页面报告的 −14.68 LUFS 和 −1.75 dBTP。`completed / limited` 显示 `target-missed`，没有 Agent 下载。此项没有下载文件的独立复测，不能只凭读数断定单一成因。峰值保护、动态范围、片段特性与有损编码都可能影响结果。

## 10. 多音轨授权边界

两类视频输出都复制首条有效非封面视频。静音移除所有音频。响度调整选择首条默认音轨，没有默认标记时取首条，输出 MP4/AAC 或 WebM/Opus。其他视频、其他音频、字幕、数据和附件均不保留，响度流程还移除章节和全局元数据。不提供选轨编辑或元数据匿名化。

本地宿主在提交前把独立探测到的流与页面计数、选择索引比对。额外移除范围不明确或用户未逐索引授权时停止。双音轨样本标记第二条音轨为默认，先验证没有额外授权时被拒，再在明确授权移除额外索引 1 后执行。仅对该合成用例授予这项权限。

## 11. 隔离与普通模式回归

`useVideoLoudness` 在 Agent Mode 不初始化普通离线状态、不导入离线预热逻辑、不注册 Worker。实际选文件后按需加载同源处理资源。没有修改 `video-loudness-sw.js` 或清理普通配置。SSR 和客户端核对规范入口、Agent Mode、唯一工作区、noindex 及普通导航和结构化内容的隔离。

| 正式 Agent 用例 | 允许的本地 HTTP 请求 | 媒体 Worker 请求 | FFmpeg WASM 请求 |
| --- | ---: | ---: | ---: |
| 静音 | 75 | 2 | 2 |
| 联系表 | 70 | 0 | 0 |
| 提帧，默认 / 计数 / 间隔 | 73 / 75 / 74 | 1 / 3 / 2 | 0 / 0 / 0 |
| 增音量 | 86 | 4 | 4 |
| 减音量 | 77 | 1 | 1 |

每例使用独立上下文并核对无控制器、零注册、零离线存储尝试、零缓存。外部请求、上传、合成输入标记外泄、统计、广告、热度请求和网络异常均为零。检查浏览器存储和剪贴板边界。MCP 只执行公开发现和 Recipe 查询，用户媒体不进入该链路。请求计数包含该场景的错误和替换测试，不作为性能指标。

在一次性配置中实际激活根作用域 `/video-loudness-sw.js` 并预置缓存。隔离检查拒绝已有控制器，选文件数为零，控制器和原缓存均保留。另在普通模式分别关闭 HTTP 缓存并进行离线重载，每个方向均有 124 项缓存清单、两次成功的真实文件验证。普通离线时的计数请求断网失败与 blob 释放记录保留在日志中，不计入 Agent 结果。见 `.cache/p85/{offline,offlineDecrease}/chrome-offline-results.json`。

## 12. 浏览器端到端验收矩阵

正式证据为 `.cache/e2e/multi-tool-yzb47S/results.json`，Google Chrome 159.0.8154.113，`candidate=false`。从回环 `/api/mcp` 调用 `webify_list_tools`、`webify_get_execution_recipe`，校验正式 JSON，再进入实际页面选文件、读回参数、触发或复用执行、等待、下载和核验。视频 7 个 Agent 场景、5 个普通模式对照及 Split PDF 的 Agent 和普通模式各 1 例，合计 14/14。普通模式对照按受影响环节检查，响度离线输出另见第 11 节。

| toolId | Implementation Status | Recipe Status | Browser E2E Status | Output Verification Status | Privacy Verification Status | Registry Status |
| --- | --- | --- | --- | --- | --- | --- |
| video-mute | 已实现 | 通过 | 通过 | 零音轨、完整解码及流复制通过 | 通过 | locally_verified |
| video-contact-sheet | 已实现 | 通过 | 通过 | PNG、JPEG、网格与时间标记通过 | 通过 | locally_verified |
| video-frame-extractor | 已实现 | 通过 | 三种路径通过 | 单张、指定成员、整批 ZIP 通过 | 通过 | locally_verified |
| increase-video-volume | 已实现 | 通过 | 通过 | 独立测量与未达标拒绝通过 | 通过 | locally_verified |
| decrease-video-volume | 已实现 | 通过 | 通过 | 自定义目标、独立测量与取消通过 | 通过 | locally_verified |

## 13. 增量测试及初次失败

以下证据均在本机，命令日志和实际退出码保存在 `.cache/p85/<名称>.log`、`.exit`。最终命令均退出 0。回环 Worker 和构建使用 `NUXT_PUBLIC_SITE_URL=https://webify.tools` 作为规范源，浏览器处理请求只访问回环测试服务。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 全通过，保留现有体积和耗时提示 | `lintFinal`、`typeFinal`、`buildFinal` |
| `pnpm test:mcp` | 136/136，零跳过，含版本、参数、绑定、归档、漂移和发现检查 | `mcpFinal` |
| `pnpm generate:mcp-cards --check`、Recipe 序列化比对 | Cards 一致，原 28 × 5 份序列化不变，新增 25 份往返及 5 份英文 JSON 通过 | `cardsFinal`、`jsonFinal` |
| `pnpm test:video-loudness` | 14/14，零跳过 | `volume-test` |
| Node 定向执行静音逻辑、联系表布局、提帧时间测试 | 30/30，零跳过 | `focused` |
| dev Chrome、引擎故障及竞态 | 五项通过，WASM 503 和挂起请求的 100 ms 宿主超时均零下载，后者触发取消 | `mute/dev3`、`sampling-dev1`、`sampling-dev2`、`volume/{increase,decrease,engine-errors}`、`zipRace` |
| 候选 Chrome、隔离反例 | 12/12，相关改动后复核 8/8，通过已有根 Worker 的拒绝用例 | `candAll`、`candBC`、`isolation2` |
| `pnpm test:mcp:multi video-mute video-contact-sheet video-frame-extractor increase-video-volume decrease-video-volume split-pdf` | 正式 SDK 与 Chrome 14/14，含共享成员下载回归 | `sdkFinal` |
| `pnpm test:mcp:worker` | 两个协议版本、关闭状态、拒绝路径及计数不变均通过 | `workerFinal`、`worker.json` |
| 普通模式 `video-loudness.e2e.mjs --offline-only --no-http-cache`，第二次加 `--decrease` | 两个方向均通过 | `offline`、`offlineDecrease` |

保留以下首次失败，没有降低断言、跳过门禁或以重试替代修正。

- `build1` 退出 2。共享定义经类型模块引入浏览器 FFmpeg 客户端，服务端类型检查找不到 `window`。隔离纯常量后重建通过。
- `mute/dev` 退出 1。截断到一半的样本仍可走其他探测分支。改为只保留文件类型头的确定性损坏样本，并另测探测成功后的真实处理失败。
- `sampling-lint1` 退出 1。补全 computed 返回路径并调整属性顺序。
- `candA` 退出 1。规范源与回环构建配置不同，并出现关闭阶段排空异常。统一规范源后保留原路径断言。另在检查 SSR 时发现静音与采样页仍输出普通面包屑标记，已隔离至普通分支并复验。
- `isolation` 退出 1。诊断脚本通过标准输入启动时子进程继承了不适用的 Node 输入参数。改为独立模块启动，隔离反例及正式 SDK 均通过。

## 14. 历史证据复用

复用 Video Trimmer 的长任务机制、[8.2.5](PHASE_8_2_5_MULTI_ARTIFACT_OUTPUT_REPORT.md) 的多产物和 ZIP 安全机制、[8.3](PHASE_8_3_DOCUMENT_TOOLS_REPORT.md) 的分页下载与 [8.4](PHASE_8_4_METADATA_TEXT_CALCULATOR_REPORT.md) 的本地读回及隔离能力。只对变更涉及的编号成员下载补跑 Split PDF，实测 3 份分组文件。未重跑 Recovery、Compress Image、图片、文档、文本、全语言浏览器或无关 SEO 矩阵。未修改 CI 门禁。

## 15. Registry 与 Discovery

候选状态 `implemented` 时五项均不可列出或直查。完成各自候选验收后晋级 `locally_verified`，再构建并通过正式回环 SDK 验证。五种语言分别验证列举与直查，证据为 `gate1`、`gate2` 和 `worker.json`。接口仍为两种只读操作。

| 阶段 | implemented | locally_verified | production_verified | 本地可见 | 生产资格 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 起点 | 0 | 27 | 1 | 28 | 1 |
| 新增候选 | 5 | 27 | 1 | 28 | 1 |
| 本地验收后 | 0 | 32 | 1 | 33 | 1 |

## 16. 本阶段文件变更清单

以本次开始前的文件快照为基准，共 41 个文件。此前已存在的未跟踪文件按内容变化计入修改。

| 目录 | 修改 | 新增 |
| --- | --- | --- |
| `app/agent/` | `recipe.test.ts`、`recipe.ts`、`registry.ts`、`steps.ts` | — |
| `app/agent/tools/` | — | `video-loudness.ts`、`video-mute.ts`、`video-sampling.ts` |
| `app/components/tools/` | `VideoLoudnessTool.vue` | — |
| `app/composables/` | `useVideoLoudness.ts` | `useVideoSamplingContract.ts` |
| `app/pages/video-tools/` | `decrease-video-volume.vue`、`increase-video-volume.vue`、`video-contact-sheet.vue`、`video-frame-extractor.vue`、`video-mute.vue` | — |
| `app/processing/video-loudness/` | `normalization.ts`、`types.ts` | `constraints.ts` |
| `docs/mcp/` | `AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md`、`TOOL_ADAPTATION_GUIDE.md` | `PHASE_8_5_VIDEO_TOOLS_REPORT.md`、`decrease-video-volume.recipe.json`、`increase-video-volume.recipe.json`、`video-contact-sheet.recipe.json`、`video-frame-extractor.recipe.json`、`video-mute.recipe.json` |
| `scripts/mcp-poc/` | `contract.test.mjs`、`drift.test.mjs`、`local-session.mjs`、`multi-tool.e2e.mjs`、`staged-download.mjs`、`stored-zip.mjs` | `video-loudness.mjs`、`video-mute.mjs`、`video-sampling.mjs`、`video-sampling.test.mjs`、`video-verify.mjs`、`video-verify.test.mjs` |
| `server/services/mcp/` | `cards.generated.json` | — |

## 17. 已知限制与后续建议

本次为本地 SDK 驱动真实 Chrome，使用合成 MP4，没有开展真实 Agent 会话、远程 CI、生产实测或部署。前述普通离线验证限于两个响度入口。未据此推断 WebM、其他浏览器、低内存设备、极长或可变帧率视频均有相同表现。需要扩展兼容性证据时优先补充上述样本。原生 seek 不能承诺精确帧号。

实验室文件和输出限额各为 2 MiB、像素限额为 1,048,576，响度任务另受 120 秒实验室时限约束。声明的业务范围与本次实测规模分开。宿主缺少独立解码、验证能力、干净环境或相应授权时应停止。现有工具不支持额外音轨编辑，未达目标的响度文件不作达标交付。生产发现范围保持不变。

## 18. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase85-video-tools-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 13:44:36，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 21,957,467 | 49,319 | 21,648,353 | 22,006,786 |
| 三份协作会话合计 | 22,081,659 | 52,069 | 21,742,509 | 22,133,728 |
| 本阶段合计 | 44,039,126 | 101,388 | 43,390,862 | 44,140,514 |
