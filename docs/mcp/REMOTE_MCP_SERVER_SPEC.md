# Webify Remote MCP Server · 0.1.0

**Discover remotely. Execute locally.** 生产实验预览按工具的验证状态开放。生产配置文件默认关闭，实际启用状态按部署版本核对。协议客户端连接 `https://webify.tools/api/mcp`，`/en/mcp` 说明连接方法和受限宿主要求。

## 1. 服务边界

现有 `webify-tools` 的 [Worker 入口](../../server/worker.mjs) 仅在精确路径 `/api/mcp` 将原始请求流交给 MCP，其他请求及事件沿用 Nitro。开发服务使用 [Nuxt 路由](../../server/api/mcp.ts)，该路由在构建中拒绝直接调用。[HTTP 边界](../../server/services/mcp/http.ts) 处理来源、预算和输入白名单。[官方 SDK 适配](../../server/services/mcp/server.ts) 创建每次请求独立的 Server，处理 Streamable HTTP、版本协商、协议分帧和工具调度。[查询映射](../../server/services/mcp/catalog.ts) 复用 [Phase 4 查询与校验](../../app/agent/recipe.ts)。两个方法共用同一服务，只有 `tools` 能力。

服务元数据为 `webify`、`Webify MCP`、`0.1.0`。协议版本、服务版本、Schema `1` / `2` / `3` / `4` / `5` / `6` / `7` / `8` / `9`、Recipe `1.0.0`、[Agent Contract `1`](AGENT_CONTRACT_SPEC.md) 和部署构建 ID 各自管理。匿名读取，不建立 MCP Session、Cookie、用户历史、任务队列或持久化资源。两次请求可到达不同实例。

## 2. 协议与 HTTP

使用 [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) 的 `@modelcontextprotocol/server` 2.6.0 和 `createMcpHandler`。使用 SDK 的无状态旧版兼容路径。未引入另一套 Cloudflare Handler。请求使用 `POST`、`Content-Type: application/json` 和 `Accept: application/json, text/event-stream`。每个请求一个 JSON-RPC 2.0 消息。不支持批量、独立 HTTP+SSE、订阅、后台 Tasks、Sampling、Roots 或 Elicitation。

| 客户端版本 | 首次请求及后续调用 | 成功响应 |
| --- | --- | --- |
| [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning) | 可通过 `server/discover` 发现，后续调用不依赖握手。每个请求的 `params._meta` 携带命名空间 `io.modelcontextprotocol/` 下的 `protocolVersion`、`clientInfo`、`clientCapabilities`。`MCP-Protocol-Version` 和 `Mcp-Method` 与正文一致，`tools/call` 还须发送 `Mcp-Name`。 | HTTP 200 JSON，结果带服务信息。成功查询提供 `structuredContent`，`content` 为空数组，避免传两份 Recipe。 |
| [2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) | `initialize` 提供 `protocolVersion`、`clientInfo`、`capabilities`。只协商到 2025-11-25。`notifications/initialized` 及后续请求携带该协议头，不发送新版版本信封。 | 初始化及查询使用 POST 上的有限 SSE 消息。通知 202 空体。成功查询另用同一对象生成一份 JSON 文本以兼容[旧版工具返回约定](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)。 |

用浏览器直接打开或用 `curl https://webify.tools/api/mcp` 访问时，普通 GET 返回 200 和 UTF-8 纯文本说明。内容包括两项查询、Codex CLI 配置、本地浏览器和文件授权要求、示例及介绍页链接。按 `Accept-Language` 选择站点支持的五种语言，默认英文。说明不接受查询参数，不初始化会话，不执行工具。开关、限流、Origin 检查、禁止缓存和禁止索引规则同样适用。

协议 GET（包括请求 SSE、JSON、携带 `MCP-*` 或 `Last-Event-ID` 的请求）、带查询参数的 GET、DELETE 和 PUT 仍返回 405 和 `Allow: POST`。旧 SDK 建立可选 GET 流时收到 405，仍可通过 POST 完成操作。服务端没有可恢复事件流，也不分配 Session ID。允许协议 `ping`。请求和响应示例见[实测报告 E 节](PHASE_5_REMOTE_MCP_SERVER_REPORT.md#e-实际请求和响应)。

## 3. 工具接口

`tools/list` 只公布以下两个名称、用途、输入输出 Schema 和行为提示。两者均设置 `readOnlyHint=true`、`destructiveHint=false`、`idempotentHint=true`、`openWorldHint=false`。约束由白名单、查询实现和宿主权限检查分别落实。

| 方法 | `arguments` | `structuredContent` |
| --- | --- | --- |
| `webify_list_tools` | 可省略或仅含 `locale` | `{tools: [...] }`，每项含 `toolId`、`name`、`description`、`category`、`executionMode`、`agentModeSupported`、`contractVersion`、`recipeVersion`、`availability`、`url`。Schema 2–9 的摘要还包含 `schemaVersion`。不嵌入步骤。 |
| `webify_get_execution_recipe` | 必填 `toolId`，可选 `locale` | `{url, recipe}`。`recipe` 等于本地查询的完整定义，`url` 由固定 HTTPS 来源、已验证路径和模式合成。 |

输入是封闭对象。`locale` 默认 `en`，接受 `en`、`zh-cn`、`zh-tw`、`ja`、`es`。`toolId` 是最多 64 字符的小写字母数字段，以单个连字符分隔。已知 ID 可以直接查询，使用与列表相同的资格判断。禁止传入版本、Quality、尺寸、格式、颜色、阈值、目标大小、文件及其顺序、路径、EXIF 字段或值、时间范围、轨道授权、响度目标、采样设置、URL、浏览器 ID 和输出目录。不存在远程处理操作。

`tools/list` 的输出 Schema 从有效卡片和正式定义投影 JSON 字段、版本与数组长度，不重复发送完整步骤。精确的嵌套取值、顺序、参数和停止策略以 [Execution Recipe 规范](EXECUTION_RECIPE_SPEC.md) 为准。服务端调用 `getExecutionRecipe`，宿主另行运行 `validateExecutionRecipe` 并核对来源、路径、语言、页面、版本和授权。完整英文示例见 [compress-image.recipe.json](compress-image.recipe.json)。`url` 位于 Recipe 外层，例如 `https://webify.tools/en/image-tools/compress-image?mode=agent`。不从请求 Host 或客户端参数选择网站。

工具身份和分类来自现有注册表。只有已审查的摘要及正式 Recipe 同时存在且工具满足页面资格时才会列出。[生成脚本](../../scripts/generate-mcp-cards.mjs)按适配注册表和语言列表从站点翻译提取名称与描述。`pnpm generate:mcp-cards` 更新 `cards.generated.json`，单测逐项对照语言资源。Worker 无需加载整套站点文案。生成卡片不会改变开放状态。扩展时遵循[适配指南](TOOL_ADAPTATION_GUIDE.md)。无需新增路由或远程执行方法。

### 3.1 工具资格和版本边界

[适配注册表](../../app/agent/registry.ts)明确列出工具、模式、DOM 版本、单工具版本、Schema 和验证状态。可发现的工具还须已就绪、仅本地处理、拥有五语卡片且通过完整 Recipe 校验。列表、直接查询和 `tools/list` 的输出结构采用相同范围。文件存在、URL 参数或客户端 Origin 都不能授予资格。

| 状态 | 进程内定义检查 | 回环 MCP | 生产 MCP |
| --- | --- | --- | --- |
| `implemented` | 可在本地验收 | 隐藏 | 隐藏 |
| `locally_verified` | 可用 | 可用 | 隐藏 |
| `production_verified` | 可用 | 可用 | 可用 |
| `disabled` | 拒绝 | 隐藏 | 隐藏 |

回环范围仅适用于请求 URL 主机为 `127.0.0.1`、`localhost` 或 `[::1]` 的本机服务。正式请求以生产范围处理。只保留一个 Schema 分支时直接返回对象结构，多分支使用 `oneOf`，各分支按 `toolId.const` 区分，限定版本和步骤数。宿主另行执行完整定义校验，拒绝不支持的版本，不猜测或改写步骤。

| ID | Recipe Schema | 本地宿主额外要求 |
| --- | --- | --- |
| `compress-image` | 1 | 质量条件、同格式与尺寸、未缩小原件回退检查 |
| `resize-image` | 2 | 读回联动的宽高并解码验证 |
| `convert-image` | 2 | 核对枚举对应的透明度、固定编码条件及实际输出格式 |
| `merge-pdf` | 2 | 只允许显式有序多文件选择，核对逐页顺序 |
| `exif-viewer` | 2 | 自动解析，仅读请求字段的文本，不需要下载或写盘权限 |
| `video-trimmer` | 2 | 校验毫秒范围，支持等待、取消、轨道和实际片段验证 |
| `make-picture-black-and-white` | 3 | 区分预览和全尺寸生成，先监听、隔离并核验单次下载 |
| `app-icon-alpha-remover` | 3 | 归一化颜色，确认最新编码，检查 PNG 块、CRC 与合成像素 |
| `compress-image-to-target-size` | 3 | 核对实际字节、授权与原件回退，拒绝超限候选 |
| `palette-extractor` | 4 | 有界文本成员，只在获准的文件分支下载并验证色板 |
| `crop-image` | 4 | 源图整数矩形、精确比例、隔离生成和源区域像素比对 |
| `sprite-normal-map-generator` | 5 | 小数精确读回、同一执行下的有限成员授权与整组验证 |
| `favicon-generator` | 5 | ZIP 与 ICO 结构、PNG 解码、清单引用和惰性 HTML、SVG 解析 |
| `svg-optimizer` | 5 | 惰性 XML/CSS、锚点与净化策略、实际字节增减 |
| `heic-to-jpg` | 6 | HEIF 首项选择与方向、白底合成、独立 JPEG 解码与源像素比较 |
| `compress-image-with-pngdeer` | 6 | 按实际格式验证 JPEG、静态 PNG 或 APNG 合成帧和时间，核对原件回退 |
| `image-to-pdf` | 7 | 核对有序图片、逐页位置和源像素 |
| `smart-print`、`save-your-paper`、`chinese-homework-printer` | 7 | 逐图旋转、警告授权、A4 几何及布局绑定，仅导出 PDF |
| `split-pdf` | 7 | 精确页组、整组暂存、逐件验证与部分交付报告 |
| `pdf-to-image` | 7 | 实际选页、降采样授权、图片及 ZIP 成员验证 |
| `markdown-to-html` | 7 | 本地文本或文件二选一，惰性验证片段或完整文档 |
| `remove-metadata` | 8 | 元数据保留白名单、编码主体、显示方向、颜色和像素独立检查 |
| `word-counter` | 8 | 授权文本、最新编辑快照、按字段读取原始数值 |
| `file-text-count` | 8 | 自动提取、区分无正文和解析错误、适用页数和指定统计字段 |
| `qr-generator` | 8 | 本地文本或 TXT，单项下载、惰性 SVG 与离线解码比对 |
| `local-llm-hardware-calculator` | 8 | 无文件，按有效配置核对原始估算值与列表前 N 项，禁止探测硬件 |
| `video-mute` | 9 | 独立探测轨道并确认移除范围，核对视频流复制与无音轨 |
| `video-contact-sheet` | 9 | 核对采样时间、画面顺序、几何、标签、背景和图片编码 |
| `video-frame-extractor` | 9 | 区分自动与手动批次，验证指定 JPEG 子集或整个 STORE ZIP |
| `increase-video-volume` | 9 | 默认或首条音轨、升高方向、LUFS 和 True Peak 复测 |
| `decrease-video-volume` | 9 | 默认或首条音轨、降低方向、LUFS 和 True Peak 复测 |

Schema 1–9 均按注册表的逐工具资格开放。所有响应都给出正式站点的规范地址。本地测试宿主核准工具、语言、版本、路径和模式后，只允许把该路径绑定到本轮指定的回环 Worker，拒绝跳转。不得将该映射用于任意主机，也不得据此声称已完成生产验证。

[Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md#b-工具适配结果)、[Phase 8.2.2](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md)、[Phase 8.2.3](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md)、[Phase 8.2.4](PHASE_8_2_4_SPECIAL_IMAGE_FORMATS_REPORT.md)、[Phase 8.2.5](PHASE_8_2_5_MULTI_ARTIFACT_OUTPUT_REPORT.md)、[Phase 8.3](PHASE_8_3_DOCUMENT_TOOLS_REPORT.md)、[Phase 8.4](PHASE_8_4_METADATA_TEXT_CALCULATOR_REPORT.md) 与 [Phase 8.5](PHASE_8_5_VIDEO_TOOLS_REPORT.md) 分别记录本地验收、真实 Agent 会话的覆盖情况与 Discovery 资格。客户端不应把 `tools/list` 返回的两种查询方法数量当成可执行站点工具数。应检查 `webify_list_tools` 的当前响应，并对后续直查的 Recipe 独立做版本和内容验证。旧版压缩卡片可省略 `schemaVersion`，执行前仍须验证完整定义中的版本。宿主收到不支持的 Schema 时返回 `unsupported_schema_version`，不得导航或选择文件。

## 4. 输入保护与错误

- 按 [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) 检查 Origin。原生客户端可省略，浏览器允许精确的 `https://webify.tools`，本地回环另外允许与请求 URL 完全同源。拒绝 `null`、任意其他来源、查询串、编码请求体和 multipart。没有通配 CORS 或跨站授权。
- 只接受有限的协议字段。ID 可为安全整数或最多 96 字符的简单标识。客户端名称、版本及可选标题限 128 字符。仅允许已声明的元数据及能力子集。带额外扩展字段的客户端可能被拒绝。不要在这些字段中放凭据、用户数据或文件名。
- Codex CLI 0.177.3 会在工具参数之外附带会话、窗口、调用及轮次标识和模型、沙箱、客户端版本等环境信息。仅在 `tools/call` 的 `params._meta` 中接受指定字段，按固定结构、类型和长度检查后，在交给 SDK 前移除这些扩展。本服务不保存或回显这些字段。工具参数仍仅允许上述公开查询项。客户端及模型提供方另有自己的数据处理边界。
- 请求体上限 16,384 字节，处理期限 5,000 ms。校验 Content-Length 和实际读取量，超时取消路由读取，完成后关闭 Handler。在 Nitro 2.13.4 缓冲请求体之前处理，计时包含限流及读取。通过限流但请求头不合规时，Worker 先确定拒绝响应，再在同一字节和时间上限内丢弃流，不解码、不分发，避免未读内容使复用连接上的后续请求失败。Worker 只从私有绑定取得开关和可下调的预算。
- 公开查询依赖两项 [Cloudflare Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 绑定。每个边缘位置共享每 10 秒 120 次，每个来源每 60 秒 90 次。用平台提供的 CF-Connecting-IP 分组，缺失时合用一个桶，不写入应用日志。计数近似且各位置独立，没有全网精确配额。超限返回 429，任一绑定缺失或调用异常时返回 503，均不读取正文。
- 未启用账号、支付或计费。查询不调用统计、GA、广告、图片处理、文件系统、外部网络或浏览器服务。错误和日志不转发请求正文、异常参数、堆栈、本地路径或配置。测试只保存非敏感指标。请求 ID 依协议关联，客户端不得用敏感值作为 ID。

| 情况 | 响应 |
| --- | --- |
| 开关关闭 / 来源错误 | HTTP 404 `mcp_disabled` / 403 `invalid_origin` |
| 方法 / Accept / 类型不支持 | HTTP 405 / 406 / 415 |
| 请求过大 / 处理超时 | HTTP 413 `request_too_large` / 408 `request_timeout` |
| JSON 解析失败 / 非法信封 / 非法参数 | HTTP 400，`-32700` / `-32600` / `-32602` |
| 新版协议不支持 / 请求头不一致 | HTTP 400，`-32022` 和可支持版本 / `-32020`。未提供有效的旧版协商头时拒绝请求。 |
| 未知方法 / 未知 MCP 工具 | 404 `-32601` / SDK 的 JSON-RPC `-32602` 错误，不含工具结果。 |
| 工具输入或查询失败 | `result.isError=true`，固定码 `invalid_arguments`、`invalid_locale`、`unknown_tool`、`unsupported_tool`、`recipe_not_available`、`invalid_recipe` 或 `unsupported_recipe_version`。不提供替代结果。 |
| 路由未预期异常 | HTTP 500 `-32603`，`internal_error`。协议错误由 SDK 处理并限制错误详情。 |

## 5. 本地操作与发布条件

私有 `NUXT_MCP_ENABLED` 默认关闭，独立于 `NUXT_SERVER_API_ENABLED`。开发模式优先读取本地进程环境，生产 Worker 优先读取自身绑定。可用 `NUXT_MCP_MAX_BODY_BYTES` 和 `NUXT_MCP_TIMEOUT_MS` 下调上限，缺失或非法时使用上述默认值。正式 `wrangler.jsonc` 保持默认关闭。获准发布时用 Wrangler 的 `--var NUXT_MCP_ENABLED:true` 显式启用。关闭须将同一制品以 `--var NUXT_MCP_ENABLED:false` 重新发布或切回已核实的关闭版本。

```sh
NUXT_MCP_ENABLED=true NUXT_SERVER_API_ENABLED=false pnpm dev --host 127.0.0.1
```

在本地使用官方客户端的 `StreamableHTTPClientTransport` 连接 `http://127.0.0.1:3001/api/mcp`。版本协商模式分别用 `auto` 和 `legacy`。可直接运行[参考验收](../../scripts/mcp-worker.mjs)，脚本自行启动隔离的 Wrangler Worker，无需开发服务。

```sh
pnpm test:mcp
pnpm build
pnpm test:mcp:worker
pnpm test:mcp:chain
pnpm test:mcp:multi
```

`test:mcp:chain` 只执行 Compress Image 样本。`test:mcp:multi` 使用本地 Google Chrome、Playwright SDK、FFmpeg 和 ffprobe，向回环端点取回已开放工具的定义并核对合成样本。FFmpeg 命令行只生成夹具和独立解码验证，裁剪由浏览器完成。构建和验收须使用相同的 `NUXT_PUBLIC_SITE_URL`。协议测试进入常规 CI，浏览器交付检查单独执行。生产部署须在授权后沿用现有 Worker、兼容日期及 `nodejs_compat`。除两项限流绑定外，无新增存储、数据库迁移或专用 Worker。公开前逐项核实[发布清单](PHASE_5_REMOTE_MCP_SERVER_REPORT.md#m-生产发布准备)。线上验收与客户端范围以对应生产发布记录为准。
