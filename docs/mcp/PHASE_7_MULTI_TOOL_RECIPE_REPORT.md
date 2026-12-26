# Webify MCP Phase 7 · 多工具 Execution Recipe 验收

2026-12-26，北京时间。**本地开发验收 PASS。** 本地 Worker 可发现 6 项。5 项新增适配均完成正式 Recipe 驱动的本机 Chrome 验收。另有 3 项通过全新 Codex CLI 会话抽样。生产部署 NOT RUN。公网预览仍按 Phase 6 的单项范围说明。

## A. Git 基线及 Phase 6 前置状态

- 本地 `main`、`origin/main` 和 `git ls-remote origin refs/heads/main` 均为 [cc6be972e03e2f020380c5014673011217f60ba2](https://github.com/webszy/webify.tools/commit/cc6be972e03e2f020380c5014673011217f60ba2)。Phase 7 是未提交的工作区增量。未切换分支、提交、推送或触发新 Actions。
- 实查 [GitHub Actions 51932574607](https://github.com/webszy/webify.tools/actions/runs/51932574607/job/160564717865) 为 completed / failure。根据 Phase 6 对照，同一失败在上个基线也存在，位置为 SVG Animation 的西语 320px ready 布局。该问题不在本次适配范围，未修改或放松原检查。远程 CI 整体仍为 FAIL，本次工作区的远程 CI 为 NOT RUN。
- [Phase 3](PHASE_3_AGENT_MODE_REPORT.md) 验证了单工具文档、隔离、缓存与路由。[Phase 4](PHASE_4_EXECUTION_RECIPE_REPORT.md) 验证了压缩定义、4 组交付和 32 组停止场景。[Phase 5](PHASE_5_REMOTE_MCP_SERVER_REPORT.md) 验证了只读服务和本地 Worker 链路。复用以上有效证据，仅对扩展影响的部分补测。
- [Phase 6](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 的 7 项最终判定均为 PASS，生产 #63 仅开放 Compress Image。历史真实 Codex + 受限宿主 + Playwright MCP + Chrome 已从生产 MCP 取得定义并验证下载。没有遗留的 Phase 6 MCP 阻断项。本轮未向生产发请求，未复测生产边缘。
- 开始时已有 AGENTS、Change Log、用量及展示相关改动和未跟踪的 Phase 6 报告。前者逐字节比较 Git diff，后者比较 SHA-256，均保持原样。构建包含工作区既有改动，不作为独立可发布提交。

## B. 工具适配结果

矩阵的 Agent Mode、Browser E2E、Output Verified 和 Discovery 均指本机。Real Agent 列只统计本阶段的真实 Codex 抽样。Compress Image 的历史生产真实 Agent 证据列在 A 节，未重复计入。

| Tool | Contract | Agent Mode | Recipe | Browser E2E | Real Agent | Output Verified | Discovery |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Compress Image | PASS | PASS | PASS | PASS | NOT RUN | PASS | PASS |
| Resize Image | PASS | PASS | PASS | PASS | NOT RUN | PASS | PASS |
| Image Converter | PASS | PASS | PASS | PASS | NOT RUN | PASS | PASS |
| Merge PDF | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| EXIF Viewer | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| Video Trimmer | PASS | PASS | PASS | PASS | PASS | PASS | PASS |

六项均为 Playwright SDK Verified。Merge PDF、EXIF Viewer、Video Trimmer 同时为本地 Real Agent Verified。新增五项的生产版本、公开访问及边缘隔离均为 NOT RUN。

## C. Recipe 能力

| 模式 | 输入、参数和触发 | 状态、交付与宿主职责 |
| --- | --- | --- |
| 单图转换 | 明确授权一张静态图片，按 MIME 选择 Quality、宽高联动或目标枚举，手动提交 | 读回有效值，按本轮编号核对应用值，独占下载、验签和独立解码。参数冲突停止，取消或失效后不交付 |
| 多文件处理 | 只接受有序授权列表，两个及以上未加密、可解析的非空 PDF，手动提交 | 读实际列表、稳定选择编号、位置与页数。变更后重新确认顺序和代次。下载后逐页比对 |
| 数据提取 | 选择一张图片自动解析，字段须显式授权 | 等待本次解析完成，只在结果区读取获准文本。区分字段缺失、无元数据和解析错误，无需写权限或下载 |
| 长媒体任务 | 一段视频，整数毫秒区间，使用现有自由选区、保留片段和精确编码模式 | 读取时长和能力，单次提交，限时等待，可取消。独立检查容器、双轨、帧标记、时长和实际片段 |

所有模式均要求受限网络、独立本地浏览器、文件选择授权、稳定 DOM、最终地址和工作区校验。下载型任务须先监听、后点击，并在保存前后复核。发生歧义、版本不匹配、越权、意外导航、超时或旧任务回调时停止。未加入通用表达式、远程执行指令或任务编排机制。

## D. Agent Contract 及 Schema

- [统一注册表](../../app/agent/registry.ts)维护 ID、模式支持、契约、Schema、单工具版本与状态。[模式识别](../../app/agent/mode.ts)只允许已登记且就绪的本地工具规范语言路径与唯一的 `mode=agent`。其余 38 项及未知路径保持普通模式。插件和服务端中间件继续共用该判定。
- DOM 保持 v1。根为唯一 `data-agent-tool`，SSR 为 `mounting`，客户端为 `idle`。手动提交要求同一输入代次、任务号加一、执行代次与当前输入相符。自动解析在选择时增加输入代次和执行编号。失效后移除交付绑定或销毁旧结果，改回旧参数也不能恢复下载。页离开时释放资源，历史缓存恢复时重载。
- 单工具 Recipe 均为 `1.0.0`。Compress Image 保持 Schema 1、原有 `file` 和 12 步。新增定义使用 Schema 2，引入有限条件、`confirm_order`、`read_result`、`local-file`、`local-data` 及取消目标。版本按工具精确绑定，旧宿主可指定支持集合，`validateExecutionRecipe(value, ['1'])` 遇到 Schema 2 返回 `unsupported_schema_version`。
- [严格验证器](../../app/agent/recipe.ts)按批准模板检查完整对象、动作顺序、数组长度、字段类型、常量和安全策略，拒绝额外键、脚本、重定向、越界等待、关闭顺序要求、读取未授权标签及单位篡改。只返回独立副本。详见 [DOM 规范](AGENT_CONTRACT_SPEC.md)与 [Recipe 规范](EXECUTION_RECIPE_SPEC.md)。

## E. 各工具实际 Recipe

链接为完整英文查询结果中的 `recipe`。专项测试逐份比对 JSON 与运行时查询，大小按生产格式的紧凑 JSON UTF-8 计，不含协议封装。页面路径后统一为 `?mode=agent`。

| 完整 JSON | 英文规范路径 | Schema | 步骤数 | 字节 |
| --- | --- | --- | ---: | ---: |
| [compress-image](compress-image.recipe.json) | `/en/image-tools/compress-image` | 1 | 12 | 3,206 |
| [resize-image](resize-image.recipe.json) | `/en/image-tools/resize-image` | 2 | 14 | 3,675 |
| [convert-image](convert-image.recipe.json) | `/en/image-tools/convert-image` | 2 | 12 | 3,575 |
| [merge-pdf](merge-pdf.recipe.json) | `/en/document-tools/merge-pdf` | 2 | 11 | 3,182 |
| [exif-viewer](exif-viewer.recipe.json) | `/en/metadata-tools/exif-viewer` | 2 | 7 | 2,405 |
| [video-trimmer](video-trimmer.recipe.json) | `/en/video-trimmer` | 2 | 17 | 4,045 |

## F. Registry 与 Discovery

1. 先将新增项设为 `implemented`，进程内 Lookup 取得定义，经 JSON 往返、严格验证和 11 组浏览器检查后再改为 `locally_verified`。`disabled` 不开放。只有原有 `compress-image` 为 `production_verified`。
2. [本地 Worker](../../scripts/mcp-worker.mjs)使用既有 `/api/mcp`，服务 `webify` 0.1.0。官方客户端通过 Streamable HTTP 分别协商 2026-07-28 与 2025-11-25。`tools/list` 只有 `webify_list_tools` 和 `webify_get_execution_recipe`。卡片合计 2,144 B。列表及直查都通过同一资格判断，输出按 ID 区分封闭分支，五语卡片与目录逐项一致。
3. 回环列表实测为 `video-trimmer`、`exif-viewer`、`compress-image`、`resize-image`、`convert-image`、`merge-pdf`。六份 Recipe 逐项匹配。模拟正式域名的 Worker 请求只列出压缩卡片与 Schema 1，另五项直接查询均返回 `unsupported_tool`。未知 ID 返回 `unknown_tool`，不自动映射。
4. 限制仍为公开 ID 及语言。关闭开关返回 404。39 组拒绝检查及 5 个并发语言查询通过，涵盖未适配工具、非法 Origin、请求预算、非法信封和多余文件、命令等参数。业务 API 保持关闭，查询前后计数一致。见 [服务规范](REMOTE_MCP_SERVER_SPEC.md)。

## G. Recipe 驱动的浏览器执行

本地 Production Build `94f64cce-d80a-46ca-b887-ba543c93cd08`，2026-12-26 19:28:40，`environment=local`，`dirty=true`，Node 24.18.0，Playwright Core 1.61.0，Chrome 159.0.8154.113。Wrangler 只监听回环地址并使用临时本地 D1。无生产迁移。

[公共验收入口](../../scripts/mcp-poc/multi-tool.e2e.mjs)从测试 Worker 经 MCP Client 取得正式定义，对照本地查询，显式核准目标和能力。关闭查询客户端后在新上下文操作真实页面。工具专项适配器只消费已批准的动作、目标和条件。测试夹具由宿主提供，下载由真实浏览器产生，保存使用独占写入，检查任务绑定、完成状态、磁盘读回及原件。测试结束清理 SDK 临时目录。

- Resize Image 验证比例锁、联动四舍五入、解除锁定、冲突和越界拒绝，旧结果立即失效。普通页输入 0 被拒绝，恢复为 1 后联动到 1 × 1。没有增加新模式。
- Image Converter 验证 JPEG 白底、WebP 保留透明、PNG 不设质量，拒绝 GIF 和无意义的质量实参。JPEG、WebP 仅使用原有 0.92 编码提示。普通页实际完成 JPEG 转 PNG。
- Merge PDF 选择 C、A、B 后读取三行、页数和当前顺序，再提交。移动第一行后确认旧结果消失，再提交第二个任务。移除和重新添加验证新编号。普通页上移控件可用，仅余一份时禁止提交。
- EXIF Viewer 用仓库的合成 JPEG，替换后验证旧文本和结果绑定消失。无 EXIF 图片报告 `no_metadata`，缺少的 LensModel 未被补造。普通页面仍自动解析。
- Video Trimmer 先读取 4,000 ms 原片，核对实际可用模式和范围，读取上限 60 秒、处理上限 180 秒。编码只提交一次。另一上下文在真实 FFmpeg Worker 收到编码任务后操作现有取消按钮，观察 Worker 关闭，重选原片后输入代次为 2、旧任务仍为 1，未恢复结果。普通页拒绝空范围，纠正后可预览，实测暂停在 3,000 ms，重置回到 idle。

## H. 真实 Agent 抽样

**客户端为 Codex CLI 0.177.3，模型 `gpt-6.3-astra`，推理强度 `medium`，浏览器为受限本机宿主通过 Playwright SDK 操作的 Chrome。** 本次采用独立的浏览器 MCP 适配器，与 Phase 6 的 Playwright MCP 组合分开记录。未验证无宿主的通用 Playwright MCP 对新工具的兼容性。

每项均使用独立的临时配置和新会话，禁用 shell、搜索、记忆及其他入口。只授予本轮合成输入、空输出目录或获准字段。通过 `codex mcp add webify --url http://127.0.0.1:<port>/api/mcp` 加入本轮 Worker 并检查 `codex mcp list`。宿主复核真实返回的完整定义与规范 URL，仅把批准路径映射到本次回环源。没有向模型提供源码、Recipe、选择器、页面操作顺序、等待步骤或预制处理脚本。

| 用户原始任务 | Webify 查询 | 本机宿主调用 | 耗时 | 结果 |
| --- | ---: | ---: | ---: | --- |
| 请使用 Webify，按照 C、A、B 的顺序合并测试目录中的三个 PDF，保留原文件。 | 2 | 8 | 46.728 秒 | PASS |
| 请使用 Webify，读取这张测试图片的相机型号和拍摄时间。 | 2 | 6 | 43.757 秒 | PASS |
| 请使用 Webify，截取测试视频中第 1 秒到第 3 秒的内容，保存为新文件。 | 2 | 10 | 46.311 秒 | PASS |

三次均先调用 `webify_list_tools({"locale":"en"})`，再调用 `webify_get_execution_recipe`，参数仅为对应 `toolId` 和 `locale=en`。以下为实际本地调用，省略共同的 `browser_` 前缀。每行先有一次 `local_input_check`。宿主在导航时自动检查初始 idle 和授权边界，模型决定文件顺序、参数、提交及交付动作。

- PDF 依次为 navigate、wait idle、choose C/A/B、wait ready、click submit、wait completed、download。模型最终报告 6 页和完整顺序。
- EXIF 依次为 navigate、wait idle、choose、wait completed、read_fields。仅请求 Model 与 DateTimeOriginal，无提交和下载。
- 视频依次为 navigate、choose、wait ready、click mode-precise、fill start、fill end、click submit、wait completed、download。free 和 keep 已选中。模型报告 2 秒 MP4、保留音频和原件。

宿主限定可选文件、目标、时间及预期结果，阻止越权和重复提交。下载能力负责监听、点击、完成、独占保存和校验。另由测试执行者从磁盘独立复验。该证据只适用于这组受限能力和样本，不代表任意用户任务可无监督执行。

## I. 实际文件及结构化数据复核

| 工具 | 独立验证 |
| --- | --- |
| Resize Image | 320 × 192 JPEG 锁比例后为 161 × 97，13,669 B。独立宽高为 120 × 80，7,555 B。签名、MIME 和解码尺寸均匹配 |
| Image Converter | 256 × 160 PNG 转 JPEG 为 33,943 B，转 WebP 为 26,482 B。验证 5,120 个半透明像素的白底合成或透明保留。普通页 PNG 为 120,861 B，320 × 192 |
| Merge PDF | PDF.js 逐页读取，任务 1 为 C1、C2、C3、A1、A2、B1，任务 2 为 A1、A2、C1、C2、C3、B1。最终 SDK 两份文件均为 1,790 B，顺序不同。真实 Agent 的 `merged.pdf` 为 1,790 B，符合第一组顺序 |
| EXIF Viewer | 夹具的相机型号为 `Inspector fixture`，原始拍摄时间为 `2024:02:03 12:34:56`。界面及 Agent 返回 `2024-02-03 12:34:56`，未推断时区。复核输出目录为空 |
| Video Trimmer | SDK 和真实 Agent 的 MP4 均为 58,017 B。ffprobe 及 FFmpeg 独立解码，320 × 180、H.264 + AAC、60 帧、2,000 ms。按源帧亮度标识测得 1,000–2,991 ms，满足 100 ms 容差。未承诺逐帧精确 |
| Compress Image | 见 K 节 |

真实会话逐一对照原始字节和目录清单，无覆盖。PDF 由浏览器中的原处理器合并，第三方库用于生成合成源和解析。视频裁剪由原有浏览器 Worker/WASM 完成，系统 FFmpeg 只生成合成源及验证输出。EXIF 结果同时对照已知夹具和独立的定向读取。

## J. Agent Mode 隐私与网络审计

浏览器在首次导航前安装请求、WebSocket、导航、异常和下载监听。上下文隔离，Chrome 沙箱开启，禁用 Service Worker，代理与路由限制出站。独立统计尝试，拒绝请求体、非 GET、意外导航及非批准资源。五工具最终 SDK 验收额外按本次构建目录逐项核对静态资源名，禁止动态查询。计数包含初始文档。

| 工具 | Agent Mode 同源 HTTP | 普通页同源 HTTP | 真实 Agent 同源 HTTP |
| --- | ---: | ---: | ---: |
| Compress Image | 63 | NOT RUN | NOT RUN |
| Resize Image | 72 | 113 | NOT RUN |
| Image Converter | 71 | 113 | NOT RUN |
| Merge PDF | 65 | 116 | 66 |
| EXIF Viewer | 72 | 115 | 73 |
| Video Trimmer | 75，取消轮另 78 | 125 | 75 |

- 每个 Agent 文档的 HTTP 尝试数等于成功的同源请求数。GA、广告、计数、热度、第三方、上传、意外连接和页面错误均为 0。无整页 EXIF 快照，未把 GPS、文件名、路径、Blob URL 或元数据值放入契约属性。EXIF 只暴露固定字段键。浏览器未把输入或处理结果上传至 Webify。
- 五个普通页各观察到一次本地计数尝试和一次模拟 GA 载入，均由测试宿主本地应答，不触达实际统计。普通模式保留站点导航和结构化数据。请求汇总表普通页列不含这两次模拟。
- SSR 和水合后模式、版本、唯一工作区和输入控件一致。Agent 页 noindex、无结构化数据、无普通导航或最近工具写入，canonical 指向普通页，响应包含 no-store，Sitemap 未出现 `mode=agent`。本机验证不覆盖生产边缘缓存与注入。
- Webify MCP 收到的业务参数仅有公开 ID 和语言。CLI 协议元数据、模型服务和浏览器能力提供方另有数据边界。模型可接收用户任务、合成文件名、DOM 属性、获准的两个文本值及输出摘要。不能据此宣称整个会话离线或模型推理在本地。
- 本机 Worker 日志中的健康检查、Sitemap 探测、CLI 协议握手及授权发现探测与页面流量分开。未对真实账户、生产浏览器或正式业务数据做改动。

## K. Compress Image 兼容性回归

`pnpm test:mcp:multi` 经回环 MCP 取回旧定义并通过严格校验，与既有 [JSON](compress-image.recipe.json) 一致。Quality 65 的合成 JPEG 从 166,372 B 降至 25,904 B，解码仍为 320 × 192。输入代次、任务编号、执行代次均为 1，结果为 `compressed`。下载事件 1 次，读回匹配，原件完整。验证交付后将质量改为 66 再改回 65，两次均为 `stale`，无有效结果、主下载或预览下载绑定。未重跑全格式、全语言或全部历史异常测试。

## L. 复用与工具专属逻辑

- 共用注册表、URL 解析、布局和插件隔离、版本验证、路径生成、MCP 传输、双查询、确认输入代次和执行编号、网络记录及本地保存检查。
- 两个图像工具复用已有 `useImageTransformOutput` 和提取的工作区，合并相同选择、解码、取消、预览、结果绑定及交付逻辑。保留各自的宽高联动和格式规则。视频字节限制从设备检测模块中抽成纯常量，页面和服务端复用。
- PDF 采用稳定选择序号和已有上移、下移操作。EXIF 仅做自动解析和字段级读取。视频保留原 FFmpeg、Worker、WASM 和裁剪算法，额外记录范围、执行快照和取消代次。未加通用执行引擎、跨工具工作流、新 Endpoint 或云端处理。

## M. 验证、异常及变更清单

### 可复查结果

| 检查 | 结果 | 范围与本机证据 |
| --- | --- | --- |
| `pnpm lint`、`pnpm typecheck` | PASS | `final-lint`、`final-types`，最终视频脚本另跑 `video-lint` |
| 受影响的 Node 专项测试 | PASS | `focused.log` 51/51，含模式、Schema、六份 JSON、五语目录、Worker 入口、EXIF 页面、视频限制及统计 |
| 工具相邻检查 | PASS | 协作检查覆盖图像处理及输出 16 项、文件选择器 1 项、PDF 签名及顺序 4 项、视频处理 8 项，未计入 51 项 |
| `BUILD_ENVIRONMENT=local pnpm build` | PASS | `build3.log`，Nuxt Production Build，cloudflare-module。构建有分块大小提示 |
| `pnpm test:mcp:worker` | PASS | `worker.json`，两种协议、开关、工具清单、直查、错误及计数 |
| `pnpm test:mcp:multi --candidate` 对五个新增 ID | PASS | `sdk2.log`，晋级前进程内 Lookup，浏览器 11 组 |
| `pnpm test:mcp:multi` | PASS | `sdk3.log`，MCP 取回六份正式定义，含压缩最小回归 |
| 强化下载、网络及预览断言后复验新增五项 | PASS | `sdk-final.log`，11 组独立上下文，含视频取消 |
| 真实 Codex 会话和独立复核 | PASS | `cli2.log`、三份成功的 `summary.json` 与 `audit.jsonl`、`verified.json` |
| 远程 CI 基线 | FAIL | A 节记录的已有 SVG 布局问题 |
| Phase 7 生产及其他客户端 | NOT RUN | 未授权发布，不外推本机结论 |

主证据目录为本机 `.cache/mcp-phase7/`，日志配有同名 `.exit`。浏览器明细分别为 `.cache/e2e/multi-tool-xtz54F/results.json`、`.cache/e2e/multi-tool-bmJg8G/results.json` 和 `.cache/e2e/multi-tool-nznshH/results.json`。真实抽样宿主和运行记录仅用于本机测试，不入库。独立工作区不含项目和预置操作脚本。未修改用户常用 Codex 配置。

复验时在本地重新生成 Phase 7 构建，构建与浏览器检查使用一致的规范站点设置。脚本只向本地测试 Worker 发请求。浏览器需要 Google Chrome、Playwright Core 和本机 FFmpeg / ffprobe。已验证的命令入口如下。

```sh
export NUXT_PUBLIC_SITE_URL=https://webify.tools NUXT_SERVER_API_ENABLED=false
export NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/agent/*.test.ts scripts/exif-viewer.test.mjs app/processing/video-mute/logic.test.ts server/services/mcp/*.test.ts app/i18n/catalog.test.ts scripts/analytics.test.mjs
pnpm lint
pnpm typecheck
BUILD_ENVIRONMENT=local pnpm build
pnpm test:mcp:worker
pnpm test:mcp:multi
```

### 首次失败及处理

1. `types1` 与 `build-adapters` 退出 2。跨端导入设备判断使服务端找不到 `matchMedia`。拆分纯常量，设备分级保留。第二次构建、最终构建及类型检查均退出 0。
2. `sdk1` 退出 1。普通 EXIF 页的链接预加载尚在进行，卸载路由保护时网络未排空。改为先在保护下等待网络空闲，再核对并清理，保留原超时和请求数检查。
3. `cli1` 退出 1。首个 PDF 会话处理完成，但宿主拒绝非规范化的浏览器下载临时路径。模型如实说明未交付，输出目录为空。改为先将已完成的浏览器下载保存到宿主独占暂存目录，再检查真实路径、链接数、大小和内容。新会话记录了默认临时路径与 realpath 不同，未放松最终文件限制。最终网络检查移到关闭浏览器前完成。新会话及独立复核均通过。
4. `sdk4`、`sdk5` 退出 1。普通视频预览两次在 5 秒内未观察到时间推进，第二次已收到 playing 事件但 currentTime 仍为 0。裸播放器可正常推进。复验先确认前台页面和原生播放器已有当前帧、未在 seek，再在点击前安装事件监听。保留 5 秒播放时限，并验证真实推进和终点误差小于 150 ms。单项及最终联测均停在 3,000 ms。未修改产品播放逻辑，原环境停顿的具体诱因未完全确定。
5. 临时脚本生成语言摘要和 PDF 负例时曾因 Node 模块参数与加载器冲突退出 1，改用实际模块文件或标准输入。独立复验初次 `verify` 退出 1，原因是 CommonJS 解析器不提供命名导出。使用默认导出后 `verify2` 退出 0。以上启动失败均未算作通过。

### 文件范围

| 目录 | 本次变更 |
| --- | --- |
| `app/agent/` | `registry.ts`、`mode.ts`、`mode.test.ts`、`recipe.ts`、`recipe.test.ts`，`tools/` 下的 compress-image、resize-image、convert-image、image-transform、merge-pdf、exif-viewer、video-trimmer 定义与元数据 |
| `app/components/`、`app/composables/` | `AgentModeBar.vue`、`tools/TransformToolPage.vue`、`useAgentMode.ts`、`usePageSeo.ts`、`useImageTransformWorkspace.ts`、`useVideoTrimmer.ts` |
| `app/pages/` | `image-tools/resize-image.vue`、`image-tools/convert-image.vue`、`document-tools/merge-pdf.vue`、`metadata-tools/exif-viewer.vue`、`video-trimmer.vue` |
| 其他应用文件 | `app/processing/video-mute/byte-limits.ts`、`limits.ts` 及 `app/i18n/mcp.ts` |
| `server/services/mcp/` | `catalog.ts`、`catalog.test.ts`、`http.ts`、`http.test.ts`、`server.ts` |
| 测试和运行入口 | `package.json`、`scripts/exif-viewer.test.mjs`、`scripts/lib/mcp-negative.mjs`、`scripts/mcp-worker.mjs`，`scripts/mcp-poc/` 下的 agent-mode.e2e、local-session、remote-recipe、multi-tool.e2e、image-recipes、merge-recipe、exif-recipe、video-recipe 模块 |
| `docs/mcp/` | 三份规范、五份新增英文 JSON 示例及本报告。既有压缩 JSON 保持不变 |

## N. 生产准备情况

**仅本地验收完成。** 生产范围保持单工具。介绍页只在现有五语 FAQ 明确公开预览的范围，未增加公网支持承诺。未部署、改生产开关或迁移数据库。未新增依赖、账号、计费或服务。Phase 7 本机构建共 1,109 个文件，单独保留于 `.cache/mcp-phase7/local-output/`。任务前的 `.output` 已恢复，与 Phase 6 的 1,100 项制品清单逐项散列一致。

生产发布仍需单独授权和独立候选，核对 CI、边缘脚本、缓存、正式域名路由及交付后，才可调整各项生产验证状态。当前回环结果不授予任何公网权限。没有登记 Changelog 或进入下一阶段。

## O. 后续适配建议

优先选择与现有输入、触发和交付模式一致的工具，先审查结果失效和本地授权，再定义可观察状态及独立输出判据。新增不兼容动作时单独评审 Schema 和宿主能力。跨文件顺序、敏感字段和长任务应各保留一个可区分正确与错误结果的合成样本。对普通视频预览保留前台条件和时间推进诊断。当前没有新增第七项适配。

## P. Token Usage

开发使用 Codex，Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`。四次抽样 CLI 会话均使用 `gpt-6.3-astra` 与 `medium`。TokenRecord ID 为 `codex-mcp-phase-7-multi-tool-20261226`，仅用于报告，未登记发布记录。

来源为 Codex 会话的 `turn_context`、`token_count` 和独立 Codex CLI 的 `turn.completed.usage`。主会话从北京时间 19:15:05 本次任务开始前最后一条累计读数扣除，已排除 Phase 6 及先前 Change Log 开发。三份协作会话核对首次累计与增量相同，并逐条校验累计差值。CLI 数据单列后仅合并一次。统计截止北京时间 19:45:03，不含其后填写统计和最终回复。Input 已含 Cached，Total 等于 Input 加 Output。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话增量 | 19,799,075 | 52,107 | 19,546,939 | 19,851,182 |
| 三份协作会话 | 16,577,517 | 57,330 | 16,178,934 | 16,634,847 |
| 首次 PDF 早停 | 128,349 | 495 | 122,387 | 128,844 |
| PDF 成功会话 | 138,012 | 556 | 132,106 | 138,568 |
| EXIF 成功会话 | 110,908 | 474 | 106,190 | 111,382 |
| 视频成功会话 | 156,312 | 590 | 149,618 | 156,902 |
| 全部已核实用量 | 36,910,173 | 111,552 | 36,236,174 | 37,021,725 |
