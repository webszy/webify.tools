# Webify MCP Phase 5 · Remote MCP Server

**2026-12-26 · 本地验收 PASS · Remote Deployment Verification Pending**

官方客户端已通过现有 Worker 的 `/api/mcp` 取得 Compress Image 的正式 Recipe。关闭 MCP 客户端后，授权本地 Chrome 完成一张合成 JPEG 的压缩、下载与读回。生产开关关闭，未部署、提交、推送或登记 Changelog。

## A. Git 基线及前置阶段

本地 `main`、`origin/main` 和 GitHub 的 `main` 均为 `027f2c549fbcfd88438bd843359143935598855a`。这是 [Recovery 04](../PROJECT_RECOVERY_04_REPORT.md) 发布后的补录提交，实际生产发布 SHA 为 `b98088020d4347ec5dd600ef52a84ddd41503d96`。Phase 3、4 和本次改动均在本地工作区。GitHub 的[首次 CI](https://github.com/webszy/webify.tools/actions/runs/51906044596) 仍为失败，已知失败项是 SVG Animation 西语 320px 布局断言。未修改该工具或重跑远程 CI。

核对了 AGENTS、[Phase 0](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md)、[Agent Contract](AGENT_CONTRACT_SPEC.md)、[Phase 3](PHASE_3_AGENT_MODE_REPORT.md)、[Phase 4](PHASE_4_EXECUTION_RECIPE_REPORT.md) 及 [Recovery 03](../PROJECT_RECOVERY_03_REPORT.md)。沿用 `resolveAgentMode` 对有效路径和唯一参数的判断、五语 SSR 和浏览器隔离证据，复用 Phase 4 的 4 次交付、32 项拒绝和失败验收。未重做 Recovery、全站或其他格式矩阵。

## B. 架构与选择

Nuxt 4.5.2、Nitro 2.13.4、`cloudflare-module` 和原 `webify-tools` Worker 保持不变。H3 将请求适配成 Web Request，应用层限量读取一次并提供 `parsedBody`。官方 SDK 负责协议分流、握手、元数据、请求头匹配、Server 调用和响应分帧。单次请求创建并关闭 Handler，工具成功响应保留状态、内容类型与 JSON 或有限 SSE 正文，移除逐跳 `Connection`。协议失败仅保留必要的错误码和协商信息。没有模拟 Worker 上下文。

评估了 Cloudflare 的[远程 MCP 指南](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/)及[无状态 Handler](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)。本项目无需状态和绑定生命周期，直接选用[官方 TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) 的 Fetch Handler。没有引入 Agents、独立 Worker、Durable Objects、浏览器服务或远程文件处理。

## C. 版本与传输

| 项目 | 实际选择 |
| --- | --- |
| 服务 | `webify` · Webify MCP · 0.1.0，能力仅 `tools` |
| 协议 | [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) 与 [2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，Streamable HTTP |
| SDK | `@modelcontextprotocol/server`、测试用 `@modelcontextprotocol/client` 和传递依赖 `@modelcontextprotocol/core` 均为 2.6.0。Cloudflare Handler 版本不适用。 |
| 依赖 | 两个 SDK 包均未声明 peerDependencies，要求 Node ≥20。两者直接依赖 Zod ^4.2.0 和 OpenTelemetry API ~1.9.0，本项目解析到 4.4.3 和 1.9.1。未接入追踪导出器。 |
| 应用 | Schema 1、Recipe 1.0.0、Agent Contract 1、`local-browser`。 |
| 验收环境 | Node 24.18.0、pnpm 11.24.0、Wrangler 4.114.0、Playwright Core 1.61.0、Google Chrome 159.0.8154.113。 |

客户端专用依赖仅用于测试。锁文件新增 SDK 依赖链，已有 Drizzle 的可选 OpenTelemetry peer 被解析，相关 Nuxt/Nitro 快照键随之变化。未升级 Drizzle。安装仍有既有 `@bomb.sh/tab` 与 `cac` peer 提示，MCP 两包无 peer 冲突。

## D. MCP Tools 的 Schema

[服务规范](REMOTE_MCP_SERVER_SPEC.md) 定义了输入、输出和限制。`tools/list` 仅含如下两项。均只读、非破坏、幂等，`openWorldHint=false`。

| 调用 | 输入 | 结构化返回 |
| --- | --- | --- |
| `webify_list_tools` | 可选 `locale` | `tools` 数组，只含一个本地执行工具摘要和规范 URL。 |
| `webify_get_execution_recipe` | 必填 `toolId`，可选 `locale` | `url`、`recipe`。内层直接使用[正式 Recipe](compress-image.recipe.json)。 |

`locale` 为 en、zh-cn、zh-tw、ja 或 es，缺省 en。输入禁止附加字段。工具 ID 限制为 1–64 个小写字母、数字和分段连字符。输出 Schema 从已校验对象投影字段和版本，嵌套语义由正式校验器检查。没有注册 `compress_image`。

## E. 实际请求和响应

向开发服务发送的本地回环测试请求如下。同一方法在生产构建的本地 Worker 也已验证。客户端无需先列出工具。

```http
POST /api/mcp HTTP/1.1
Host: 127.0.0.1:3001
Origin: http://127.0.0.1:3001
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: webify_list_tools

{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"webify_list_tools","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"webify-local-test","version":"1"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

HTTP 200，`application/json`，完整响应体如下。

```json
{"result":{"content":[],"structuredContent":{"tools":[{"toolId":"compress-image","name":"Compress Image","description":"Compress JPEG, WebP, and PNG images directly in your browser.","category":"image-tools","executionMode":"local-browser","agentModeSupported":true,"contractVersion":"1","recipeVersion":"1.0.0","availability":"ready","url":"https://webify.tools/en/image-tools/compress-image?mode=agent"}]},"resultType":"complete","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"webify","title":"Webify MCP","version":"0.1.0","description":"Webify provides discovery and structured execution recipes for local browser tools. Files are processed by the user's authorized browser, not by the Webify MCP server."}}},"jsonrpc":"2.0","id":1}
```

端到端链路使用 `Mcp-Name: webify_get_execution_recipe`，`params.name` 同名，`arguments` 仅为 `{"toolId":"compress-image"}`。HTTP 200。`structuredContent.url` 与上例相同，`recipe` 与 [Phase 4 英文示例](compress-image.recipe.json) 逐字段相等。

## F. Recipe Registry

从 [tools.ts](../../app/data/tools.ts) 取得身份和分类。五语短摘要只保留名称和描述，单测逐项比对原语言资源，避免在 Worker 中重复打包整套文案。用 `getExecutionRecipe(toolId, locale)` 检查注册状态、契约、页面和完整步骤。没有复制 DOM 流程。测试遍历注册表确认其他 ID 全部被排除，仅对参考工具执行 HTTP 和浏览器操作。URL 来源固定为 `https://webify.tools`，未从 Host 或请求参数派生。

## G. 安全、隐私与开关

- `NUXT_MCP_ENABLED` 默认 false，关闭时 404 `mcp_disabled`。生产配置仍为 false。开发模式只在本地显式启用，Worker 读取自身配置。与 `NUXT_SERVER_API_ENABLED` 无依赖。
- 严格校验 Origin、消息、协议版本、请求头、参数和元数据。允许无 Origin 的原生客户端。拒绝跨站和不透明来源，无通配 CORS。处理上限 16,384 B、5,000 ms。流取消、读锁释放和版本降级隔离均有单测。
- 39 个拒绝用例按预期返回，其中 22 个 HTTP 错误、1 个未知 MCP 工具协议错误、16 个工具错误。覆盖无效 JSON、批量、未知方法、版本及镜像头不一致、超限定长和分块体、非法语言、未适配工具、文件路径、Base64、Quality、URL、命令、浏览器 ID、额外元数据和保留键等。未发现注入标记、堆栈或 HTML 回显。未知版本 `-32022`，冲突头 `-32020`。
- 不访问 D1、GA、广告、用户文件、凭据或其他站点。测试设施在调用前后独立读取 `/api/tool-stats`，计数一致。协议服务没有业务写入路径。只对合成拒绝样本测试非法字段，未发送用户数据。

## H. 官方 MCP 客户端验收

| SDK 协商模式 | 初始化和传输 | 结果 |
| --- | --- | --- |
| `auto` → 2026-07-28 | `server/discover` 200，逐请求版本、名称和调用者元数据。JSON。 | PASS。元数据、两项 Schema、只读声明、单卡片及五语 Recipe 全部一致。 |
| `legacy` → 2025-11-25 | `initialize` 200，`notifications/initialized` 202 空体，可选 GET 405，后续 POST SSE 正常。 | PASS。五语结构化结果与同一数据生成的文本相等。不支持独立事件流。 |

五个并发的无会话请求各自匹配 ID、语言、规范 URL 和完整定义。未返回 Session ID 或 Cookie。非法请求之后仍可正常查询。SDK 2.6.0 的两种协商模式均已测试，没有实测其他版本的客户端应用。

## I. Cloudflare Worker 验收

生产构建经 `wrangler dev --local --no-bundle` 直接加载 Nitro ESM 产物，使用兼容日期 2026-07-28 和 `nodejs_compat`。开关关闭和开启使用不同的临时 Worker，既有 DB 使用临时本地 D1，ASSETS 沿用既有绑定。未增加资源绑定或迁移。`/en/mcp` 渲染 In development，普通压缩页为 normal，`/api/me` 仍为 404。两轮 Worker 验收结果 JSON 逐字节相同。

最终生产构建 ID 为 `516a7567-60cb-41db-a325-82f1169f046c`，`dirty=true`。浏览器链路使用此前构建 `295ea0b5-67e0-4a0a-8fd5-5fe806f2b003`。修正开发模式开关后，对比 590 个 JS、CSS 和 WASM 文件，588 个完全一致，包含 MCP 路由、所有客户端脚本及图片 Worker。只有 Nitro 入口分块和虚拟样式映射文件有差异。对最终产物重新验证 HTTP 和页面，不重复压缩。

## J. 一次真实浏览器交付

官方客户端用两次 POST 完成发现和直接查询，随后关闭连接。宿主独立验证 Recipe，核对规范地址后绑定到隔离 Worker，再生成合成文件。远程查询中没有实参、路径或文件。真实 Chrome 使用原有控件和图片 Worker 处理，下载事件 1 次，独立保存、磁盘读回、解码与原件检查通过。

| 指标 | 实测 |
| --- | --- |
| 输入与输出 | JPEG，320 × 192，166,372 B → 25,904 B，`compressed`，`delivered`，原件完整 |
| 任务关联 | 输入代次 1，执行 ID 1，执行代次 1，实际 Quality 65 |
| 执行 | 12 个声明步骤中执行 11 个，跳过 PNG 分支。6 次浏览器交互，初始可见文本 405 B。 |
| 网络 | 63 次 HTTP 尝试，全部回环。上传、统计、广告、标记命中、拒绝和错误均为 0。Context 已关闭。 |

## K. 响应大小与构建体积

官方客户端对实际 HTTP 响应体计数，单位为解压后的 UTF-8 B，不含 Header，旧版含 SSE 分帧。以缺省英文为例。

| 响应 | 2026-07-28 | 2025-11-25 |
| --- | ---: | ---: |
| `server/discover` 或 `initialize` | 467 | 371 |
| `tools/list` | 3,098 | 2,776 |
| `webify_list_tools` | 744 | 883 |
| `webify_get_execution_recipe` | 3,668 | 7,143 |

英文摘要对象 363 B，查询对象 3,287 B，Recipe 本体 3,206 B。新版冷启动实测 2 个请求，已知工具且连接就绪时只需 1 个查询。旧版实际观测到初始化 POST、通知 POST、可选 GET 和各项查询。旧版兼容文本使响应增大。未将字节数折算成模型 Token。

| 口径 | Recovery 03 | Phase 4 工作区 | Phase 5 最终 |
| --- | ---: | ---: | ---: |
| Wrangler dry run，KiB | 10,258.59 | 10,275.62 | 10,729.99 |
| Wrangler gzip，KiB | 2,248.77 | 2,251.81 | 2,357.37 |
| 服务端目录，B | 9,509,105 | 9,525,005 | 9,900,995 |
| 服务端逐文件 gzip，B | 2,744,900 | 2,754,832 | 2,854,904 |
| 客户端 JS/MJS 数 | 228 | 238 | 238 |
| 客户端 JS/MJS，B | 12,172,386 | 12,183,077 | 12,183,077 |
| 客户端 JS/MJS gzip，B | 4,022,061 | 4,029,524 | 4,029,522 |

沿用 [Recovery 03 静态盘点口径](../PROJECT_RECOVERY_03_REPORT.md#f-构建体积基线)。相对紧邻的 Phase 4 工作区，部署包增加 454.37 KiB，gzip 增加 105.56 KiB。客户端 JS 总字节数未增加，未发现 MCP SDK 或工具方法名进入普通脚本。Phase 4 客户端和 SSR 构建分别为 8.509、8.792 秒，最终为 8.262、8.455 秒。Phase 4 日志创建至写完约 35.76 秒，最终 `time -p` 为 35.45 秒。两个单次样本的测量方式有差异，不据此判断性能提升。

## L. 测试与文件

| 命令 | 本地结果 |
| --- | --- |
| `pnpm test:mcp` | 6/6 通过。修改读流后另复查受影响的 HTTP 单测 3/3。 |
| `pnpm lint`、`pnpm typecheck` | 通过。开发分支最后改动另经路由 ESLint 及全量 Typecheck。 |
| `pnpm build`、`pnpm exec wrangler deploy --dry-run` | 最终均退出 0。保留 Vite 大分块和插件耗时提示。仅打包检查。 |
| `pnpm test:mcp:worker` | 通过。已加入常规 CI 构建后步骤，单测由原有 glob 自动发现。 |
| `pnpm test:mcp:chain` | 通过。仅一次 JPEG，独立于 CI。 |
| `NUXT_MCP_ENABLED=true pnpm dev --host 127.0.0.1` | 开发服务同源请求 200，单卡片正确。 |
| `git diff --check` | 通过。 |

首次构建退出 2，修正 Zod 与 SDK Schema 的类型边界、空卡片收窄、测试局部类型及 Server 的无效选项。首次 Worker 测试退出 1，测试误以为介绍页 H1 含 MCP，现核对实际 `Webify for Agents.` 和开发状态。额外探测发现 Zod 会丢弃 `__proto__`，现于解析时拒绝。开发服务首次探测退出 1，因代理加载 wrangler 生产开关返回 404，修正开发环境取值顺序后为 200。保留首次失败日志，未改动页面或图片算法。

本地证据在 `.cache/mcp-phase5/`，含 `worker.json`、`chain.json`、`sample.json`、`comparison.json`、`before-size.json`、`final-size.json`、构建和 dry run 日志。临时输出不入库。

- 新增服务文件 `server/api/mcp.ts`、`server/services/mcp/{server,http,catalog}.ts`、`server/services/mcp/{catalog,http}.test.ts`。
- 新增 `scripts/mcp-worker.mjs`、`scripts/lib/mcp-negative.mjs`、`scripts/mcp-poc/remote-recipe.mjs`。修改 `scripts/lib/local-worker.mjs`、`scripts/mcp-poc/recipe-host.mjs` 与 `app/agent/tools/compress-image.ts`。
- 配置和依赖涉及 `nuxt.config.ts`、`wrangler.jsonc`、`.env.example`、`package.json`、`pnpm-lock.yaml` 和 `.github/workflows/ci.yml`。
- `docs/mcp/` 新增 [REMOTE_MCP_SERVER_SPEC.md](REMOTE_MCP_SERVER_SPEC.md) 和本报告，更新 [EXECUTION_RECIPE_SPEC.md](EXECUTION_RECIPE_SPEC.md) 与 [AGENT_CONTRACT_SPEC.md](AGENT_CONTRACT_SPEC.md)。

## M. 生产发布准备

- [x] 本地生产构建、两个协议版本、默认关闭和资源绑定核对完成。
- [ ] 发布前确定已提交的候选 SHA，解决或确认现有 CI 失败，核实包含 MCP 步骤的远程 CI 和回滚版本。
- [ ] 审查 Cloudflare 限流、请求大小上限、慢上传和日志脱敏。当前 Nitro 在进入路由前缓冲请求，应用层超限拒绝无法替代边缘保护。
- [ ] 取得发布授权后再考虑开启开关。实测外部来源、拒绝路径、Content-Type、SSE、中间层缓存与转换、Agent Mode 边缘注入和回滚关闭行为。当前无远程或生产验收结果。

## N. Phase 6 准备情况

已具备官方客户端连接、只读发现、单工具验证及本地交付证据。具体 Agent 的协议头、能力扩展、结构化结果消费、浏览器和文件授权仍需单独验收。未验证 Codex、Claude、Playwright MCP、Chrome DevTools MCP 或云浏览器。未开始 Phase 6。

## O. Token Usage

开发完成时间为 2026-12-26 17:21:44（北京时间）。统计截至 2026-12-26 17:21:32（北京时间），来源为 Codex token_count。按本阶段用户消息前的最近一次累计读数取差，另计两个协作会话的任务增量，逐次核对 last_token_usage。Input 包含 Cached，Total 为 Input 与 Output 之和。未估算截止点后的消耗。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 15,984,013 | 38,342 | 15,772,222 | 16,022,355 |
| 协作会话合计 | 11,856,763 | 12,756 | 11,749,938 | 11,869,519 |
| Phase 5 | 27,840,776 | 51,098 | 27,522,160 | 27,891,874 |

TokenRecord ID 为 `codex-mcp-phase-5-remote-server-20261226`。Changelog recorded 为 No，Changelog date (Asia/Shanghai) 为 N/A。
