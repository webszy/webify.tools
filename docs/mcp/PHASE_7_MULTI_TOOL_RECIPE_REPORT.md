# Webify MCP Phase 7 · 多工具 Execution Recipe 验收

2026-12-27，北京时间。**Phase 7 本地开发验收 PASS。** 回环 Worker 可发现 6 项，全部通过 Playwright SDK 和本机 Chrome 交付验证。Merge PDF、EXIF Viewer、Video Trimmer 另有 3 次新建的真实 Codex 会话通过。当前基线远程 CI 为 FAIL，本次工作区远程 CI 和生产发布均为 NOT RUN。

## A. Git 基线及 Phase 6 前置状态

- 本轮从干净的 `main` 开始。本地 HEAD、`origin/main`、`git ls-remote origin HEAD` 均为 [a02e0c5afecaf9a84dfd3abd9179a69c8dd1f1ef](https://github.com/webszy/webify.tools/commit/a02e0c5afecaf9a84dfd3abd9179a69c8dd1f1ef)。[dcdb87d](https://github.com/webszy/webify.tools/commit/dcdb87de3f0e1f3dd96b7a37b5e784c07b02be65) 已包含五项适配和[首次验收记录](https://github.com/webszy/webify.tools/blob/dcdb87de3f0e1f3dd96b7a37b5e784c07b02be65/docs/mcp/PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)。本轮在现有实现上修正契约、加强测试并重新取证。旧工作区的临时日志未用作本轮 PASS 依据。
- [Phase 3](PHASE_3_AGENT_MODE_REPORT.md) 验证文档隔离和模式切换。[Phase 4](PHASE_4_EXECUTION_RECIPE_REPORT.md) 留有压缩 4 组交付和 32 组停止证据。[Phase 5](PHASE_5_REMOTE_MCP_SERVER_REPORT.md) 验证只读服务与 Worker。沿用共用机制，只重跑受影响的检查。
- [Phase 6](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 七项最终判定均 PASS，生产 #63 的记录只覆盖 Compress Image。真实 Codex + 受限宿主 + Playwright MCP + Chrome 曾从生产 MCP 取得定义并验证 JPEG 输出。未发现 Phase 6 MCP 阻断项。本轮没有请求生产站点。
- `gh run view 51947358978 --log-failed` 确认[当前基线 CI](https://github.com/webszy/webify.tools/actions/runs/51947358978) 在 `llms-full.txt is stale` 退出 1。此前 Phase 6 的 SVG 西语布局失败属于另一轮，未改动或复验该工具。当前失败在本机复现，按生成流程修复，见 M。未触发远程 CI。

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

1. 首次接入以 `implemented` 进行候选检查。本轮五项从已登记的 `locally_verified` 开始，均经端点复验通过，未调整准入状态。`disabled` 不开放。只有原有 `compress-image` 为 `production_verified`。
2. [本地 Worker](../../scripts/mcp-worker.mjs)使用既有 `/api/mcp`，服务 `webify` 0.1.0。官方客户端通过 Streamable HTTP 分别协商 2026-07-28 与 2025-11-25。`tools/list` 只有 `webify_list_tools` 和 `webify_get_execution_recipe`。卡片合计 2,144 B。列表及直查都通过同一资格判断，输出按 ID 区分封闭分支，五语卡片与目录逐项一致。
3. 回环列表实测为 `video-trimmer`、`exif-viewer`、`compress-image`、`resize-image`、`convert-image`、`merge-pdf`。六份 Recipe 逐项匹配。模拟正式域名的 Worker 请求只列出压缩卡片与 Schema 1，另五项直接查询均返回 `unsupported_tool`。未知 ID 返回 `unknown_tool`，不自动映射。
4. 限制仍为公开 ID 及语言。关闭开关返回 404。39 组拒绝检查及 5 个并发语言查询通过，涵盖未适配工具、非法 Origin、请求预算、非法信封和多余文件、命令等参数。业务 API 保持关闭，查询前后计数一致。见 [服务规范](REMOTE_MCP_SERVER_SPEC.md)。

## G. Recipe 驱动的浏览器执行

本地 Production Build `5ee39171-ff06-4e59-850f-00624b79e99f`，2026-12-27 00:01:56，`environment=local`，`dirty=true`。Node 24.19.0、Playwright Core 1.61.0、Google Chrome 159.0.8154.113。Wrangler 仅监听回环地址，使用临时 D1。

[公共验收入口](../../scripts/mcp-poc/multi-tool.e2e.mjs)经真实 MCP 客户端获取清单和定义，与进程内 Lookup 比对并做严格验证。关闭查询客户端后，由各专项脚本读取步骤和约束，操作原网页。本轮新增五项共 12 个隔离上下文，另有压缩专项。验证了正常模式与 Agent 模式，全部输入均为合成样本。

| 专项 | 交付与停止判据 |
| --- | --- |
| [Resize Image](../../scripts/mcp-poc/image-recipes.mjs) | 锁定后仅填宽度、仅填高度、解除锁定分别验证实际值。冲突、零、小数、单边及面积越界拒绝。选择空 PNG、截断 PNG 或错误签名后，清空旧绑定并重新选择恢复。普通页从 0 修正为 1 后联动到 1 × 1。 |
| [Image Converter](../../scripts/mcp-poc/image-recipes.mjs) | 校验选项、实际格式、透明通道和固定编码提示，拒绝 GIF、额外质量参数和三类无效输入。两种变换均测试改参再改回、旧句柄点击、同文件重选及重新生成。普通页完成 JPEG 转 PNG。 |
| [Merge PDF](../../scripts/mcp-poc/merge-recipe.mjs) | 本地验证 C、A、B 三份，核对实际行、选择编号、名称、位置、页数。完成后移动第一项，确认无旧下载再合并。追加带 Encrypt 声明的合成 PDF 和损坏 PDF 时分别拒绝，禁止提交、无旧结果，移除后恢复。移除并重选 B 获得新序号。普通页验证上移及仅余一份时禁止合并。 |
| [EXIF Viewer](../../scripts/mcp-poc/exif-recipe.mjs) | 自动读取获准字段，缺失 LensModel 时无对应目标。替换后先核对旧结果消失。无效图片、图片可解码但 EXIF 目录损坏、无元数据分别得到 `input_read_failed`、`processing_failed`、`no_metadata`。普通页同样自动解析。 |
| [Video Trimmer](../../scripts/mcp-poc/video-recipe.mjs) | 读到 4,000 ms，选 free / keep / precise，读回 1,000–3,000 ms，只提交一次。另用独立上下文在真实编码发出后取消，以及拦截编码完成消息模拟剩余预算 100 ms 耗尽。两次均观察 Worker 关闭、无下载、重选后代次变化。普通页拒绝空范围，修正后播放至 3,000 ms 并重置。 |

视频读取上限 60 秒，处理上限 180 秒。超时测试仅在本地测试页暂缓指定 Worker 回复，不延长任何步骤。另用[可控 Promise 测试](../../scripts/video-trimmer-workspace.test.mjs)模拟旧任务晚于新任务成功或失败的情况，检查改参再改回、同文件重选、进度回调、清理及对象 URL。该项属于状态测试，真实视频结果来自浏览器中的原始 FFmpeg 引擎。

## H. 真实 Agent 抽样

使用 **Codex CLI 0.179.0、`gpt-6.3-astra`、`medium`**。每项为全新、只读、临时的 `codex exec --json --ephemeral --sandbox read-only` 会话。临时配置只连接本轮回环 Worker 的 `/api/mcp` 和受限的本机浏览器 MCP 适配器，关闭 shell、内置浏览器、应用、记忆及搜索。浏览器适配器复用本机 Playwright SDK 与 Chrome，按次执行模型所选操作。没有验证通用客户端在没有该宿主时的表现。

只提供下列任务、合成输入与输出或字段授权、查询参数白名单、`en`、遵守正式定义和出错停止等宿主约束。未提前给模型提供 Recipe、DOM 选择器、操作序列、等待条件或源码。监督进程从 CLI 已完成事件验证 Webify 返回的完整 Recipe 和规范 URL 后才准许导航。只把批准的路径映射到本次回环地址。

| 任务 | Webify 调用 | 本机调用 | 耗时 | 结果 |
| --- | ---: | ---: | ---: | --- |
| 请使用 Webify，按照 C、A、B 的顺序合并测试目录中的三个 PDF，保留原文件。 | 2 | 7 | 47.694 秒 | PASS |
| 请使用 Webify，读取这张测试图片的相机型号和拍摄时间。 | 2 | 7 | 51.131 秒 | PASS |
| 请使用 Webify，截取测试视频中第 1 秒到第 3 秒的内容，保存为新文件。 | 2 | 12 | 57.969 秒 | PASS |

三轮均先查 `webify_list_tools` 和 `webify_get_execution_recipe`，实参只有 `locale=en` 及相应 `toolId`。本机各从输入检查和导航开始，之后的实际选择如下。

- PDF 会话按 C/A/B 选择，等待 ready，核对 3 份、6 页后提交一次，等待完成再下载。Agent 报告六页的逐页标识。
- EXIF 会话等待 idle，选择图片，等待完成，检查绑定，仅请求 Model、DateTimeOriginal。没有提交或下载动作，未创建输出目录。
- 视频会话选择视频后等待 ready，依次选 free、keep、precise，填写起止时间，提交一次，观察到 processing 和 completed，再下载。

宿主限制文件名集合、授权顺序和期望输出，拒绝越权操作。用户指定的文件列表、时间和字段只在本地操作中使用。文件独占创建并读回，未覆盖原件。真实会话的最终回答也与独立核验结果相符。

## I. 实际文件及结构化数据复核

| 工具 | 独立验证 |
| --- | --- |
| Resize Image | 320 × 192 JPEG 锁比例后为 161 × 97，13,669 B。独立宽高为 120 × 80，7,555 B。256 × 160 PNG 仅填高度 73 后为 117 × 73，23,324 B。签名、MIME 和解码尺寸均匹配 |
| Image Converter | 256 × 160 PNG 转 JPEG 为 33,943 B，转 WebP 为 26,482 B。验证 5,120 个半透明像素的白底合成或透明保留。普通页 PNG 为 120,861 B，320 × 192 |
| Merge PDF | PDF.js 逐页读取，任务 1 为 C1、C2、C3、A1、A2、B1，任务 2 为 A1、A2、C1、C2、C3、B1。SDK 输出分别为 1,790 B、1,789 B。真实 Agent 的 `merged.pdf` 为 1,789 B，另用 PDFKit 对比三份原件逐页文字，符合第一组顺序 |
| EXIF Viewer | 夹具的相机型号为 `Inspector fixture`，原始拍摄时间为 `2024:02:03 12:34:56`。界面及 Agent 返回 `2024-02-03 12:34:56`，未推断时区。另经 ImageIO 读取原始 TIFF Model 与 EXIF DateTimeOriginal 核对。没有输出文件 |
| Video Trimmer | SDK 和真实 Agent 的 MP4 均为 58,017 B。ffprobe 及 FFmpeg 独立解码，320 × 180、H.264 + AAC、60 帧、2,000 ms。按源帧亮度标识测得 1,000–2,991 ms，满足 100 ms 容差。AVFoundation 另确认可播放、两轨、2.0 秒。未承诺逐帧精确 |
| Compress Image | 见 K 节 |

真实会话逐一核对原件字节。两个文件任务使用独立空目录，无覆盖。PDF 由浏览器中的原处理器合并，第三方库用于生成合成源和解析。视频裁剪由原有浏览器 Worker/WASM 完成，系统 FFmpeg 只生成合成源及验证输出。EXIF 结果同时对照已知夹具和独立的定向读取。

## J. Agent Mode 隐私与网络审计

本节统计本地生产构建。浏览器在首次导航前安装请求、WebSocket、导航、异常和下载监听。上下文隔离，Chrome 沙箱开启，禁用 Service Worker，代理与路由限制出站。独立统计尝试，拒绝请求体、非 GET、意外导航及非批准资源。五工具最终 SDK 验收额外按本次构建目录逐项核对静态资源名，禁止动态查询。计数包含初始文档。

| 工具 | Agent Mode 同源 HTTP | 普通页同源 HTTP | 真实 Agent 同源 HTTP |
| --- | ---: | ---: | ---: |
| Compress Image | 63 | NOT RUN | NOT RUN |
| Resize Image | 72 | 114 | NOT RUN |
| Image Converter | 71 | 114 | NOT RUN |
| Merge PDF | 65 | 117 | 66 |
| EXIF Viewer | 72 | 116 | 73 |
| Video Trimmer | 75，用户取消和超时轮各 78 | 132 | 75 |

- 每个 Agent 文档的 HTTP 尝试数等于成功的同源请求数。GA、广告、计数、热度、第三方、上传、意外连接和页面错误均为 0。无整页 EXIF 快照，未把 GPS、文件名、路径、Blob URL 或元数据值放入契约属性。EXIF 只暴露固定字段键。浏览器未把输入或处理结果上传至 Webify。
- 五个普通页各观察到一次本地计数尝试和一次模拟 GA 载入，均由测试宿主本地应答，不触达实际统计。普通模式保留站点导航和结构化数据。请求汇总表普通页列不含这两次模拟。
- SSR 和水合后模式、版本、唯一工作区和输入控件一致。Agent 页 noindex、无结构化数据、无普通导航或最近工具写入，canonical 指向普通页，响应包含 private、no-store、no-transform、no-referrer，无 Set-Cookie，五项的 CacheStorage 键数均为 0。Sitemap 未出现 `mode=agent`。本机验证不覆盖生产边缘缓存与注入。
- Webify MCP 收到的业务参数仅有公开 ID 和语言。CLI 协议元数据、模型服务和浏览器能力提供方另有数据边界。模型可接收用户任务、合成文件名、DOM 属性、获准的两个文本值及输出摘要。不能据此宣称整个会话离线或模型推理在本地。
- 本机 Worker 日志中的健康检查、Sitemap 探测、CLI 协议握手及授权发现探测与页面流量分开。未对真实账户、生产浏览器或正式业务数据做改动。

## K. Compress Image 兼容性回归

`pnpm test:mcp:multi` 经回环 MCP 取回旧定义并通过严格校验，与既有 [JSON](compress-image.recipe.json) 一致。紧凑 JSON 的 SHA-256 为 `3a806799e591d581c713627998389420ce6654485f47d3009b42dfd25a46c3f3`，与 Phase 6 记录一致。Quality 65 的合成 JPEG 从 166,372 B 降至 25,904 B，解码仍为 320 × 192。输入代次、任务编号、执行代次均为 1，结果为 `compressed`。下载事件 1 次，读回匹配，原件完整。验证交付后将质量改为 66 再改回 65，两次均为 `stale`，无有效结果、主下载或预览下载绑定。未重跑全格式、全语言或全部历史异常测试。

## L. 复用与工具专属逻辑

- 共用注册表、URL 解析、布局和插件隔离、版本验证、路径生成、MCP 传输、双查询、确认输入代次和执行编号、网络记录及本地保存检查。
- 两个图像工具复用已有 `useImageTransformOutput` 和提取的工作区，合并相同选择、解码、取消、预览、结果绑定及交付逻辑。保留各自的宽高联动和格式规则。视频字节限制从设备检测模块中抽成纯常量，页面和服务端复用。
- PDF 采用稳定选择序号和已有上移、下移操作。EXIF 仅做自动解析和字段级读取。视频保留原 FFmpeg、Worker、WASM 和裁剪算法，额外记录范围、执行快照和取消代次。未加通用执行引擎、跨工具工作流、新 Endpoint 或云端处理。

## M. 验证、异常及变更清单

### 本轮修改

| 位置 | 修正与测试 |
| --- | --- |
| [useImageTransformWorkspace.ts](../../app/composables/useImageTransformWorkspace.ts)、[image-recipes.mjs](../../scripts/mcp-poc/image-recipes.mjs) | 保留处理器的 invalid-input 分类。修正验证器在 Resize PNG 没有转换选项时读取 alpha 的错误。增加按高度联动、错误码及恢复验证。 |
| [exif-viewer.vue](../../app/pages/metadata-tools/exif-viewer.vue)、[页面测试](../../scripts/exif-viewer.test.mjs)、[浏览器测试](../../scripts/mcp-poc/exif-recipe.mjs) | 仅对解析结果同名键建立字段绑定。普通展示仍可使用别名或光圈换算。验证字段缺失、解析失败、错误早停和恢复。 |
| [merge-pdf.worker.ts](../../app/processing/merge-pdf/merge-pdf.worker.ts)、[merge-recipe.mjs](../../scripts/mcp-poc/merge-recipe.mjs) | 移除开发模式下输出原始异常及传递堆栈的路径。补充加密声明、损坏文件与恢复检查。 |
| [video-recipe.mjs](../../scripts/mcp-poc/video-recipe.mjs)、[视频任务测试](../../scripts/video-trimmer-workspace.test.mjs)、[package.json](../../package.json) | 增加超时取消和迟到成功、失败的回归测试，新测试接入 `test:video-trimmer`。 |
| [multi-tool.e2e.mjs](../../scripts/mcp-poc/multi-tool.e2e.mjs) | 增强响应头、Cookie、CacheStorage、意外连接、晚到下载和取消检查。普通页收尾时在原 15 秒时限内确认请求计数稳定。 |
| [llms-full.txt](../../public/llms-full.txt)、本报告和三份规范 | 通过 `pnpm generate:llms` 同步五语公开预览 FAQ。短版无变化。补充字段来源、拒绝与等待语义、发现方法及版本约束。 |

原适配文件范围见 A 节的首次验收记录以及本报告 D、E、F 节。未改动六份 Recipe、MCP 方法、注册表、处理算法、普通页布局、翻译源、依赖或 Changelog。安全检查覆盖静态格式约束、处理器拒绝路径、纯文本展示、下载复核、开发日志、MCP 只读参数、浏览器请求与本地测试宿主权限。没有增加文件外传路径。

### 本机实测

证据目录为 `.cache/p7-check/`，运行日志附同名 `.exit`。测试输出、临时会话和截图均未入库。

| 入口或范围 | 结果 | 本机证据 |
| --- | --- | --- |
| `pnpm lint`、`pnpm typecheck`、`git diff --check` | PASS | `lint-final.log`、`base-types.log`，最终另查工作区差异 |
| 受影响的 Node 专项 | PASS | `core.log` 91/91，`pdf.log` 14/14，`pnpm test:video-trimmer` 的 `video.log` 10/10。视频 8 项与 core 重合，另有 2 项迟到回调测试 |
| `BUILD_ENVIRONMENT=local pnpm build` | PASS | `build.log`，Nuxt Production Build，cloudflare-module，保留分块体积提示 |
| `pnpm test:mcp:worker` | PASS | `worker.log`、`.cache/mcp-phase7/worker.json`。双协议及 39 个拒绝检查 |
| `pnpm test:mcp:multi` | PASS | `sdk3.log`、`.cache/e2e/multi-tool-wNlQkP/results.json`，12 组和独立的压缩回归 |
| 真实 CLI、独立校验 | PASS | `agent1.log`、`independent.log`，`merge-pdf-e3IZ3v`、`exif-viewer-P9PchX`、`video-trimmer-KpERLH` 内的 `summary.json`、`host.jsonl`、`verified.json` |
| `pnpm dev --host 127.0.0.1` 与真实 Chrome | PASS | `dev-final.log`、`dev-A9Qjpc/results.json`，25 个语言路由、360 组状态与视口检查、72 张截图。开发 HMR 连接单列 |
| 翻译及发现入口 | PASS | `catalog.log` 7/7，`seo1.json` 56 个目标页面，`geo1.json` 55 个规范页面，`llms.log` 9/9，`assets.log` |
| 远程 CI 基线 | FAIL | [51947358978](https://github.com/webszy/webify.tools/actions/runs/51947358978)，`ci.log`。当前工作区无远程结果 |
| 本次生产发布与复验 | NOT RUN | 未授权发布 |

开发服务位于 `http://127.0.0.1:3001`。五个新增工具使用页面语言切换依次访问 en、zh-cn、zh-tw、ja、es，逐一检查 1440、768、390、320 px 的初始、完成、适用的就绪和错误状态。核对 SSR 与水合、操作及结果绑定、页面语言、溢出和控件边界、长名称、非预期请求、异常和敏感属性。EXIF 仅截取空入口。处理中的任务编号、取消和超时由专项脚本检查。未穷举所有语言的每个瞬时状态。五语目录的键、插值和 MCP FAQ 检查通过。

按本阶段限定范围，复用 `scripts/check-seo.mjs` 的 `checkPage` 和 `scripts/check-geo.mjs` 的 `check`，限定六工具、四个分类、MCP 介绍及其英文短入口。没有运行全站 SEO/GEO 命令、Recovery 或 44 工具矩阵。检查包含 Title、Description、H1、canonical、hreflang、OG、索引、SSR 正文和结构化数据。Sitemap XML 解析有效，295 个唯一 URL 等于规范清单，robots 指向正式 Sitemap。两份 LLMS 文本和 Sitemap、robots 请求均返回 200，LLMS 以 UTF-8 解码并与生成文件和制品逐字节比对。四份均无 Agent 查询链接。

### 可重复执行入口

```sh
export NUXT_PUBLIC_SITE_URL=https://webify.tools NUXT_SERVER_API_ENABLED=false
export NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/agent/*.test.ts scripts/exif-viewer.test.mjs app/processing/video-mute/logic.test.ts server/services/mcp/*.test.ts app/i18n/catalog.test.ts scripts/analytics.test.mjs scripts/image-transform-output.test.mjs app/processing/image-transform/transform.test.ts app/processing/exif-viewer/metadata.test.ts app/processing/video-trimmer/trimmer.test.ts
node --experimental-transform-types --import ./scripts/alias-register.mjs --test --test-name-pattern='readPdfInfo|merge|signature|cancelled' app/processing/pdf/*.test.ts
pnpm test:video-trimmer
pnpm lint
pnpm typecheck
BUILD_ENVIRONMENT=local pnpm build
pnpm test:mcp:worker
pnpm test:mcp:multi
pnpm check:llms
pnpm test:llms
```

需本机 Google Chrome、Playwright Core、FFmpeg 和 ffprobe。命令中不包含真实 CLI 的临时配置、凭据或本地文件授权。真实会话与 SDK 结果分开记录。

### 首次失败及复查

1. `llms-before` 退出 1，与远程 CI 相同。运行生成器后审查了五行 FAQ 差异，`check:llms` 和 `test:llms` 均退出 0。
2. `sdk1` 退出 1。第一版超时试验在原处理器之后接到消息，页面已进入 verifying。改为在测试页只暂缓 FFmpeg 对应 EXEC 的处理函数，保留真实编码和 exporting 断言、100 ms 预算及 Worker 关闭检查。后续超时用例通过。
3. `sdk2` 和 `sdk-video` 均退出 1。普通视频预览已停在 3,000 ms，重置后出现一轮新的预加载，清理报网络未排空。只等初始 networkidle 无效。改为末尾在原时限内核对请求计数连续 500 ms 稳定，再查绑定及下载。保留全部网络断言。`sdk-other`、`sdk-video2` 和最终 `sdk3` 退出 0。
4. 两次发现诊断 `diag`、`diag2` 退出 1。第一次只报告两个协议方法，第二次客户端选择 zh-cn，被只允许 en 的抽样宿主拒绝。明确诊断语言和列表方法后 `diag3` 返回六项。正式三次抽样未提供操作序列，均独立完成。
5. `dev-chrome` 退出 1。开发服务首次优化 exifr 时 EXIF 页观察到 6 次文档请求，预期 5 次。未确认额外请求的唯一原因。保留原断言，记录逐页导航并在依赖优化后单测该工具和重跑五项，`dev-exif`、`dev-final` 均退出 0。最终每工具恰好 5 个文档。生产构建上的页面检查没有额外导航。
6. 两个临时 Node 探针最初使用与仓库 loader 冲突的 `--input-type=module`，退出 1 后改为标准输入。另一次终端未转义查询串和一次脚本定界符错误在发请求前终止。已改为带引号的本机 URL 和独立文件，最终 HTTP 结果见 `assets.log`。

## N. 生产准备情况

本地开发验收完成。新五项继续为 `locally_verified`。公开说明保持单工具预览。没有提交、推送、部署、生产迁移、修改生产开关或写入 Change Log。基线原有待发布条目保持原样。当前构建保存在 `.cache/p7-check/local-build/`，已恢复任务前的 `.output`。

正式发布仍需独立授权、候选版本、CI、边缘缓存和注入检查及上线后的交付复验。本机通过不代表这些条件已满足。

## O. 后续适配建议

优先选择与现有输入、触发和交付模式一致的工具，先审查结果失效和本地授权，再定义可观察状态及独立输出判据。新增不兼容动作时单独评审 Schema 和宿主能力。跨文件顺序、敏感字段和长任务应各保留一个可区分正确与错误结果的合成样本。对普通视频预览保留前台条件和时间推进诊断。当前没有新增第七项适配。

## P. Token Usage

### 本轮复验（2026-12-27）

Agent 为 Codex，开发 Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`。三次正式抽样的 CLI 配置为 `gpt-6.3-astra`、`medium`。TokenRecord ID 为 `codex-mcp-phase7-recheck-20261227`，仅用于本报告。

Source 为任务主会话和三份直属协作会话的 `turn_context`、`token_count`，以及单独 CLI 的 `turn.completed.usage`。四个开发会话从本任务开始，逐条核对首个读数和后续非重复增量。截止北京时间 2026-12-27 00:13:24，不含此后填表和最终回复。Input 包含 Cached，Total 等于 Input 加 Output。第二次诊断因语言断言退出，未取得该轮完整统计，记为 Unavailable，小计标为 Incomplete。没有合并上次 Phase 7 的用量。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 12,132,720 | 29,680 | 11,925,254 | 12,162,400 |
| 三份协作会话 | 5,445,835 | 16,594 | 5,220,143 | 5,462,429 |
| CLI 发现诊断（2 次有统计） | 37,759 | 201 | 35,758 | 37,960 |
| CLI 合并 | 126,355 | 536 | 120,528 | 126,891 |
| CLI 字段读取 | 128,875 | 519 | 124,198 | 129,394 |
| CLI 裁剪 | 180,607 | 659 | 173,839 | 181,266 |
| 已核实小计（Incomplete） | 18,052,151 | 48,189 | 17,599,720 | 18,100,340 |

### 首次开发历史记录（2026-12-26，不计入本轮）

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
