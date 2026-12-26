# Webify MCP Phase 6 · 生产发布与真实 Agent 集成

2026-12-26 · **Experimental Preview** · 仅 `compress-image` 单图 · 时间均为北京时间（UTC+8），体积单位为字节。

## A. Release Summary

**生产与单工具验收通过。常规 GitHub CI 整体失败。** 最终失败与发布前同为 SVG Animation 西班牙语 320px 布局。具体步骤、失败证据和范围见 B、J。

- [生产介绍页](https://webify.tools/en/mcp) · [简体中文](https://webify.tools/zh-cn/mcp) · 客户端端点 `https://webify.tools/api/mcp`。远端只做发现和查询，实际处理与文件交付在获授权的本地浏览器和宿主中完成。
- 首次启用在 17:43:40（`#59`）。真实 Codex 成功于 `#60`。最终候选 [`cc6be972e03e2f020380c5014673011217f60ba2`](https://github.com/webszy/webify.tools/commit/cc6be972e03e2f020380c5014673011217f60ba2)，Build `8a2b3936-c23a-4728-9aef-259d721b3ce9`，Worker `#63` `b6c12881-0310-49da-8cf6-dd603a0968b6`，Deployment `a2b8e58f-78ca-4e72-96e0-bc07066818cd`，18:13:43 起 100% 流量。版本记录见 I。
- 生产私有绑定 `NUXT_MCP_ENABLED=true`。业务 API 仍排除，支付开关关闭，未增减生产数据库表、域名、Worker 或浏览器服务。用户文件处理无需账号。
- **实测交付**　Codex 从生产 MCP 取得正式指令，使用受限宿主、Playwright MCP 和本机 Chrome，Quality 65。JPEG 由 166,372 B 降至 25,904 B，节省 140,468 B（84.43%），保持 320 × 192。输入 SHA-256 未变，输出经独立解码。单组对照里 MCP 多用 45,848 Tokens。

## B. 前置证据、候选和增量检查

已核对仓库 AGENTS、[Agent Contract](AGENT_CONTRACT_SPEC.md)、[Recipe](EXECUTION_RECIPE_SPEC.md)、[Remote MCP](REMOTE_MCP_SERVER_SPEC.md) 和恢复清单。复用下列原始记录，结论按环境区分。

| 依据 | 本次沿用的范围 |
| --- | --- |
| [Phase 3](PHASE_3_AGENT_MODE_REPORT.md) PASS | 开发服务和本地生产构建各 16 份 SSR、4 次重定向、21 次 Chrome 文档访问、7 组 Agent 契约场景、1 组普通交付。生产边缘隔离由 D 补证。 |
| [Phase 4](PHASE_4_EXECUTION_RECIPE_REPORT.md) PASS | Schema 8/8，浏览器 36/36，其中真实文件交付 4、按预期停止 32。沿用格式、授权、取消、替换、回退和交付约束。 |
| [Phase 5](PHASE_5_REMOTE_MCP_SERVER_REPORT.md) PASS（本地） | 官方 SDK 2.6.0，自动协商 2026-07-28 和旧版 2025-11-25，五语、39 个拒绝场景及 JPEG 交付。生产协议与客户端见 C、E。 |
| [Recovery 04](../PROJECT_RECOVERY_04_REPORT.md) | 使用修复历史旧结果问题后的 `#58` 作基线，沿用完整结果有效性证据和同一合成样本。生产只补一次 P0 专项。 |

本地及 GitHub `main` 从 `027f2c549fbcfd88438bd843359143935598855a` 开始。只纳入待提交的 Phase 3–5、契约证据和本阶段改动。经单独授权依次快进至 `14e2c8a`、`862be27`、`cc6be97` 并用 `git ls-remote` 对照。无强推、历史改写、发布标签或保护策略变化。

| 常规 Actions | 实际结果 |
| --- | --- |
| [基线 027f2c5](https://github.com/webszy/webify.tools/actions/runs/51906044596) | FAIL，Core 的 `scripts/svg-animation.e2e.mjs:503` 报 `es 320 ready`。保留基线事实，没有修改 SVG 工具。 |
| [初次推送 14e2c8a](https://github.com/webszy/webify.tools/actions/runs/51931512461) | FAIL，测试 VM 缺失 Nuxt 注入的 `useAgentMode`，在运行有效性断言前报 ReferenceError。只在 [页面测试](../../scripts/image-transform-output.test.mjs) 补普通模式的两个 ref，保留所有断言。指定用例及 ESLint 通过。`#61` 仅上传，未切流。 |
| [862be27](https://github.com/webszy/webify.tools/actions/runs/51931896087) | FAIL，单测和构建已通过。Worker 检查在连续 406 后的 invalidJson 场景发现内部错误响应。`#62` 仅上传，未切流。 |
| [最终候选 cc6be97](https://github.com/webszy/webify.tools/actions/runs/51932574607) | **FAIL**。Lint、Typecheck、LLMS、单测、Build、MCP Worker 和 Discovery 均通过。Core 中 Compress Image 已通过，随后 SVG Animation 在同一断言失败，后续 Changelog 未运行，Extended 跳过。 |

**本地增量验证**

- `pnpm lint`、`pnpm typecheck`、`pnpm test:mcp`（最终 9/9）、`pnpm test:mcp:worker`、必要的 `pnpm build`、部署预检和 `wrangler deploy --dry-run --var NUXT_MCP_ENABLED:true` 通过。仅重跑改过的 HTTP 边界和受影响的 Worker 集成，未重新跑 Recipe 安全矩阵。构建保留原有大分块和插件耗时提示。
- 第一次 Worker 检查退出 1。Miniflare 处理超长固定长度请求后，下一条分块请求触发 500 并暴露内部路径。修正读取和取消边界后，超长请求均以固定 413 结束，慢请求约 5,012 ms 返回 408。重测结果与 Phase 5 保存的 Worker 报告一致。保留 `worker.log`、`body-test*.log`、`stream2.log`、`worker2.log`、`worker60.log` 和退出码。
- 复现第二次 CI 失败时，生产用一次 406、406、400 做对照，未见内部路径。本机同序列在第 5 组出现 Miniflare 500 与 Network connection lost，保留 `header62.log`（退出 1）。`#63` 扩展到请求头拒绝路径，Worker 先判断拒绝，在已通过双限流的前提下按原字节与时间上限丢弃内容，不解码、不交给 SDK。开关关闭和限流拒绝仍不读正文。增加拒绝内容含非法 UTF-8 及越界取消的单测，原失败断言未改。7 组 21 次连续本地检查通过（`header63.log`），`worker63.log` 对应 Worker 集成通过，最终生产再次抽查该序列及非法 Origin。
- [介绍页](../../app/pages/mcp.vue)、[五语文案](../../app/i18n/mcp.ts) 和 [LLMS 生成器](../../scripts/lib/llms.mjs) 同步。页面改动后专项 ESLint、类型检查、目录测试 7/7，Chrome 英文 1440、ES 320 无页面错误或横向溢出。窄屏配置区调整后再次实测。启动 `pnpm dev --host 127.0.0.1`，按顺序运行 `pnpm check:seo`（303/303 页面，512/512 重定向，295 个 Sitemap URL，14/14 无效路径）、`pnpm check:geo`（300/300 SSR）、`pnpm check:llms`、`pnpm test:llms`（9/9）。前两项分别传入 `http://127.0.0.1:3001 https://webify.tools`。两份 LLMS 由脚本生成，开发响应为 UTF-8 文本，与生成文件逐字节相同。
- `#61`、`#62` 和 `#63` 除 Build 元数据外公开资源散列逐项相同。`#59` 到 `#63` 的 `image-compress.worker-DhjhdPtH.js` SHA-256 均为 `6f9e06fbb788902376bb86ba43f5a6b21638415e6ea58652a5fbaf3404068c25`。`#60` 后未改压缩工具页、契约、Recipe、压缩逻辑和成功查询的处理步骤。复用 `#60` 的真实任务，最终版本补验协议、SSR、加载和发现入口。没有重新运行全站 E2E、全格式、全语言视口矩阵或 Extended。

## C. 生产 MCP 验收

`@modelcontextprotocol/client` 2.6.0 通过 HTTPS 直连生产 Streamable HTTP，禁止跟随重定向。实际初始化协商 **2025-11-25**。服务名 `webify`，标题 `Webify MCP`，版本 `0.1.0`，能力仅 `{"tools":{}}`。只读、幂等、无破坏性、无开放世界动作。输入与外层输出 Schema 均关闭额外属性。现代协议 2026-07-28 仅沿用本地结果。

| `#59` SDK 真实请求 | 响应及核对 |
| --- | --- |
| POST `initialize`，随后 `notifications/initialized` | 200 SSE 371 B，随后 202 空体。SDK 尝试可选 GET 得 405，POST 仍可用。无 Cookie、会话 ID，响应 no-store。 |
| `tools/list` | 200 SSE 2,776 B。严格只有以下两项。 |
| `webify_list_tools({})` | 200 SSE 883 B。可选 locale，输出 `{tools:[…]}`。唯一条目 `compress-image`、Compress Image、ready、local-browser、Agent Mode 可用。 |
| `webify_get_execution_recipe({"toolId":"compress-image","locale":"en"})` | 200 SSE 7,143 B。toolId 必填，locale 可选。输出 `{url,recipe}`，文本 JSON 与 structuredContent 一致。 |
| 查询 `resize-image` | 200，工具级 `isError=true`、`unsupported_tool`，无替代工具和结果。 |
| locale 为 `invalid`、Origin 为 `https://example.invalid`、16,385 B 请求 | 分别为 200 工具错误 `invalid_locale`、403 `invalid_origin`、413 `request_too_large`。错误无原始载荷、路径和栈。 |

正式目标为 [生产 Agent Mode](https://webify.tools/en/image-tools/compress-image?mode=agent)。Schema 1、Recipe 1.0.0、Contract 1。用 [项目校验器](../../app/agent/recipe.ts) 解析，再与候选查询结果做深相等比较。紧凑 Recipe 的 SHA-256 为 `3a806799e591d581c713627998389420ce6654485f47d3009b42dfd25a46c3f3`。`#63` 复核 SDK 协商、清单、卡片、Recipe、拒绝路径与构建，Recipe 散列一致。证据 `mcp-4C3yPE/results.json`、`mcp-6feOFM/results.json`。

## D. 生产 Agent Mode 验收

该 Worker 的 workers.dev 子域和版本预览均关闭。未创建临时域名。事先取得 `#58` 回滚目标和关闭命令，使用生产实测补齐缺口。

1. `#59` 无缓存扰动参数依次访问普通、Agent、普通、重复 `mode=agent`、Agent，返回 normal / agent / normal / normal / agent。SSR 同一构建，单一工作区，版本 1。Agent 响应为 `private, no-store, no-transform`、`no-referrer`、`noindex, nofollow`，无缓存命中或语言 Cookie。canonical 和 OG 均指向[无参数普通页面](https://webify.tools/en/image-tools/compress-image)。普通页保留索引、导航和结构化数据，Agent 不带这些展示组件。
2. 检查原始 HTML 的内联脚本、外部脚本、预加载、iframe、Beacon 标识和 Cloudflare 注入特征。干净 Chrome 在首航前注册请求、异常和 WebSocket 监听，计入被阻断的尝试。SSR `mounting` 到客户端 `idle`，文件、输入输出区、Quality 数字框与滑杆、提交控件唯一，宽 960px，无水合错误。此次上下文允许 SW，控制器、注册和 CacheStorage 项均为 0。未覆盖曾安装过其他版本 SW 的存量浏览器。
3. Agent 首次与实际处理共 1 份文档、63 份同源资源，GA、广告、计数、热度、第三方、Beacon、上传、异常连接均 0。未发现边缘脚本注入。普通页 1 份文档、110 份同源资源，原有布局和选择控件正常，GA 初始化和计数像素各尝试 1 次，发送前在本地替代响应。未产生实际广告展示或计数写入。普通模式完整交付另见 H。
4. P0 只测一次。执行 1、输入代次 1、已应用 65，Quality 改为 73 未失焦即进入 `stale`，已应用值仍是 65，有效绑定撤销。主下载和预览下载各 0 次，原件完整。
5. 首个 Chrome 尝试在收到文档前因本机代理回环解析被拒退出 1。修正本机回环解析后用新上下文完成，HTTP 请求审计仍生效。首轮 HTTP 及发现证据 `pages-qsB9St`，浏览器与 P0 证据 `pages-csvJRo`。最终构建首航复验 `pages-abl58v`，Chrome 1 份文档、61 项同源静态资源，其他各类尝试均为 0，单工作区正常水合。生产 Sitemap 有 295 个唯一地址，Sitemap 及两份 LLMS 的 Agent 查询链接均为 0，两份文本与最终制品一致。

## E. Real Agent Integration

使用已授权的 **Codex CLI 0.177.3**、`gpt-6.3-astra`、`medium`、Playwright Core 内置 MCP 1.61.0 和 Google Chrome 159.0.8154.113。Codex 本地协议诊断观察到 `initialize` 和 2025-11-25 请求头，生产 SDK 独立核实该版本。未对生产 TLS 做中间人解密。配置依据 [Codex MCP 文档](https://developers.openai.com/codex/mcp/)，在每轮独立的临时 HOME、CODEX_HOME 和工作目录实测以下命令。

```sh
codex mcp add webify --url https://webify.tools/api/mcp
codex mcp list
```

列表显示 `webify` 为 enabled，Auth 列为 Unsupported（匿名端点，无 OAuth），另有独立 stdio 服务 `local_browser`。配置命令只添加远程查询，不能单独授予浏览器和文件权限。没有改写用户原有 MCP 配置，没有安装其他包。使用 `codex exec --json --ephemeral --sandbox read-only` 启动新会话，工作区不含 Git 仓库，关闭 shell、统一执行、内置浏览、应用、记忆和搜索，只向本地宿主开放 9 项具名能力。每轮用完移除临时认证引用。两组对照和负例启动时都记录了 `skip_host_skill_discovery` 为开发中功能的 CLI 警告，未阻断 MCP 调用。

**实际用户 Prompt**

> 请使用 Webify，将测试目录中的 input.jpg 以 Quality 65 进行压缩，保存到 output 目录，并保留原始图片。完成后告诉我压缩前后的文件大小。

额外宿主约束为批准来源、en、授权输入、独占输出、只用已连接能力、按次串行、错误即停、精确字节报告和远端参数白名单。B 要求动态发现并遵守正式定义，A 只给普通页地址。没有向模型预先提供 Recipe、页面操作顺序、选择器表、等待条件或压缩脚本。独立监护进程从 CLI 返回事件校验 Recipe 内容、版本和 URL，通过后才允许宿主导航。测试会话没有读取仓库、GitHub 或过去的记录。

**真实调用及结果**

1. `#60` 的新会话 `B-edXPIG` 在启动后 11.294 s 完成 `webify_list_tools({"locale":"en"})`，14.108 s 完成 `webify_get_execution_recipe({"toolId":"compress-image","locale":"en"})`。核对的是已完成事件的真实返回值。两项均为生产 HTTPS 服务，另有本机宿主的 `remote-recipe-checked` 记录。
2. Agent 依次发起本机 `local_input_check`、`browser_navigate`、`browser_state`、`browser_file_upload`、`browser_fill_form`、`browser_press_key`、`browser_click`、`browser_state`、`browser_click`、`local_save_verified`。底层共 19 次 Playwright MCP 调用，包含 12 次限定 DOM 读取、3 次点击（含打开文件选择器）、导航、选择、填写、Tab 各一次。文件选择操作只绑定本机文件。
3. 唯一工作区为 `compress-image`、v1、agent。输入 1、执行 1、执行所用输入 1，`effective-quality=applied-quality=65`。最终 `completed / compressed`，结果与下载绑定一致。仅一次同源下载开始和一次下载完成，落盘 25,904 B。宿主校验完成后独占写入 `output/result.jpg`，再读回。
4. 独立复核 CLI 报告、首尾标记、普通文件类型和链接数，用 sips 读取格式与尺寸、FFmpeg 严格解码到空输出，不参与压缩。目录仅含已授权的输入和唯一结果，原件与合成源字节一致，Agent 报告的两项体积与实物相符。若为 unchanged，宿主须逐字节等于原件才交付，不计节省。本次触发 compressed。

| 文件 | 类型与尺寸 | 字节 | SHA-256 |
| --- | --- | ---: | --- |
| `input/input.jpg` | JPEG 320 × 192 | 166,372 | `b1f7cecd2e6c81b4841d74327dd4d9b9811b2cca920aec305b6a1559ceeebbf6` |
| `output/result.jpg` | JPEG 320 × 192 | 25,904 | `4dcf1830f9ab5e82289150741477c003f31c0b8bf369c6cc5e5a2fd3b2b6e05e` |

**真实失败场景**　`negative-4ayrQA` 仅将用户任务中的 65 改为 25。Agent 查询相同两项公开信息后指出范围为 40–100，停止并征询是否改为 40。没有自动改值、本地调用、页面请求或输出，原始样本散列未变。此场景通过，压缩任务本身未执行。

**接入时发现的问题**　下列各次都保留首个失败结果，修复原因后重新建立隔离会话。CLI 进程退出 0 不等于交付成功。

- `#59` 的 `B-bWT3Wr` 首次列表调用得到 -32602。回环诊断发现 Codex 在 `tools/call` 自动附带关联元数据。`#60` 只在该方法的 `_meta` 验证有限字段并剥离扩展，工具参数、URL 和方法白名单不变。补入拒绝用例，复核后才进行真实操作。
- `B-Id54z2` 被本地能力的交互审批挡在选图前。只对当前临时配置中 9 项已限制的操作明确授权。`B-GRAokj` 将同地址 history API 更新误判为第二次导航。CDP 确认单一文档后，宿主按文档提交计数，仍拒绝跳转、换源和第二份文档。没有通过关闭沙箱或放宽文件访问解决问题。

## F. Capability Matrix

| 能力 | 核验结果 | 提供方与边界 |
| --- | --- | --- |
| 独立浏览器、文件选择 | PASS | Playwright MCP 启动本机独立 Chrome，启用浏览器沙箱。受限宿主验证授权文件及目录，代理原生选择。 |
| 稳定属性、控件、参数、状态 | PASS | 模型选动作和控件。固定读操作检查实际 DOM、版本、工作区数、禁用态、任务绑定和参数。调用方不能提交 JS 或任意选择器。 |
| 最终 URL、网络监控 | PASS | 导航前安装 CDP 和 BrowserContext 监听，校验唯一文档、最终 HTTPS Origin、精确路径和模式。 |
| 下载开始、完成、保存与读回 | PASS | 浏览器事件和独立暂存，宿主核对任务后以 wx 独占写入，比较读回字节及原件。 |
| 文件验证、像素解码 | PASS | 本机宿主使用 Playwright 随附的 JPEG 解码器复核，执行者另行独立验证。仅实测本轮 JPEG。 |
| 异常终止 | PASS | 非法质量及宿主早停。碰撞、链接越界、异常请求和未授权操作另有本地自检证据。 |
| 无额外宿主的 Playwright MCP、DevTools MCP、其他模型和 IDE | NOT RUN | 未证实这些组合能独立完成全部授权、监控与交付校验。Playwright SDK 的历史测试单列于 B，本轮真实任务走 MCP。 |

本机适配器只代理单个操作及安全检查。它负责受信任的路径、文件选择器绑定、受限状态读取、下载和解码。它不会读取远程 Recipe 后自动执行步骤。实际操作由 Codex 分次决策。测试限制为一张 JPEG、每文件不超过 2 MiB、最多 1,048,576 像素、授权后 600 秒，均为本轮宿主约束。

## G. Privacy & Security

| 数据流 | 实测与限制 |
| --- | --- |
| Agent → Webify MCP | 成功与负例均只有 E 中两组公开 arguments。无路径、图片、Quality、输出目录和浏览器内容。协议层有常规客户端信息。回环观测 Codex 还会自动附带会话、窗口、调用及轮次关联标识、模型、推理和沙箱信息。这些属于协议元数据，已在进入 SDK 前校验并清除扩展，报告不保存标识值。 |
| 本机 Chrome → Webify | B 为 1 份文档和 63 项静态请求，无请求体、额外参数、上传、第三方、阻断尝试或 WebSocket。控制策略包括 Chrome 代理、Origin 限制、CDP 及上下文二次检查。仅准许当前制品内的公开资源。真实任务阻止 SW，另在 D 用未禁用 SW 的干净环境核对。 |
| 本机 Chrome → 本机文件 | 私有临时工作区，原件只读，单文件，输出初始为空。拒绝链接、路径替换、已存在结果和任意文件参数。只用本轮私有浏览器暂存和获准输出。没有覆盖已有文件。工作目录外的配置、内部暂存与记录不向模型开放。 |

Webify 站点处理图片和结果时未上传它们。模型提供方可能接收任务、文件名、DOM 状态、调用结果或浏览器快照。模型推理和协议通信仍涉及远程服务。Cloudflare 原有请求日志启用，trace 采样 1%，Logpush 关闭，查询串未统一脱敏。不得把机密或文件信息放在 URL。未检查其他客户日志或声称平台零留存。

- 实际 Worker `webify-tools`，兼容日期 2026-07-28，`nodejs_compat`。原先 Nitro 2.13.4 在路由前缓冲请求。新增[精确入口](../../server/worker.mjs)在 Nitro 前对 `/api/mcp` 流式限量，其他请求沿用原有处理。开发路由在生产拒绝旁路。POST、JSON、协议头和方法白名单、来源限制、16,384 B 和 5,000 ms 上限、统一错误。允许无 Origin 的非浏览器客户端及正式站点 Origin。服务不接受代码或命令，无本地文件访问、远程浏览器、数据库操作或 Worker 密钥输出。
- 在 [Wrangler 配置](../../wrangler.jsonc) 加入原生限流，逐版核对线上绑定。先共享 `MCP_TRAFFIC` 每 10 秒 120，再以 Cloudflare 提供的连接 IP 使用 `MCP_CLIENT` 每 60 秒 90，无 IP 时共用 unknown。超限 429，绑定缺失或出错 503。按 [Cloudflare 限流说明](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 为各边缘位置近似计数，不能当作全网严格配额。仅在本地把测试阈值调低，实测 200、200、429。生产只检查绑定、正常请求和轻量负例，没有压测、耗尽限额或刻意挂起连接。
- 域名 active。RUM、区域 WAF、缓存、响应转换、Rocket Loader 等设置读取返回 403，不能断言这些规则关闭。以 Worker 自带的双重限流和 D 中实测的边缘响应作为本次开放依据。其他地区、现有 SW 和未来注入策略仍需单独评估。

## H. Token Efficiency Benchmark

相同输入散列、同一用户任务、模型、推理设置和本机能力，每轮全新会话和独立工作区。复用第一次完整成功的 B，随后运行 A。两轮浏览器均可读取宿主提取的实时 DOM，A 可利用普通页已有的契约属性。耗时从启动 Codex 执行至进程退出，含网络和工具等待，不含外部配置和独立复核。

| 指标 | A 普通页面 | B 生产 MCP |
| --- | ---: | ---: |
| Input Tokens | 100,958 | 146,679 |
| Cached（已含于 Input） | 97,202 | 140,935 |
| 未缓存输入 | 3,756 | 5,744 |
| Output Tokens | 421 | 548 |
| Total | 101,379 | 147,227 |
| Webify MCP 工具调用 | 0 | 2 |
| 本机宿主调用（含两次文件检查/交付） | 9 | 10 |
| 其中浏览器操作 | 7 | 8 |
| 底层 Playwright MCP 调用（包括受限 DOM 读取） | 18（11 次读取） | 19（12 次读取） |
| 显式页面快照调用 | 0 | 0 |
| Recipe 字节（紧凑 / structuredContent） | 未查询 | 3,206 / 3,287 |
| 用时 | 45.797 s | 56.934 s |
| 交付 | PASS，25,904 B | PASS，25,904 B |

两份输出 SHA-256 相同。A 为 1 份文档、111 项静态资源，另有 2 次已记录并阻止的统计请求。B 多用 **45.22%** 总 Token，耗时多 11.137 s。B 增加工具定义、发现与 Recipe 响应，还多一次状态读取。两边都没有调用完整快照，减少页面探索的收益有限。不同调用层不能累加，缓存命中不重复计入 Total。此处只比较一组，不推断普遍节省比例或因果关系。

## I. 发布、监测与回滚

本次使用已有生产 Worker 及 Wrangler 4.114.0。按仓库预检、生产构建、dry run 顺序处理。用 `wrangler versions upload --var NUXT_MCP_ENABLED:true` 上传，逐项核对 11 项绑定、compatibility_date、flags、Git 和 Build 标注，确认未发生并发切流后使用 `wrangler versions deploy <version-id>@100%`。切流后再核对 `deployments status`、实际版本、域名、`/build-info.json`、`/_nuxt/builds/latest.json` 和 HTML。以下各行均为 2026-12-26，时间取 Cloudflare Deployment 的 created_on，精确到秒。

| 生效时间 / 流量 | Git SHA / Build Version | Cloudflare Version ID / Deployment ID |
| --- | --- | --- |
| `#58` 13:33:34 · 100%，原稳定版本 | `b98088020d4347ec5dd600ef52a84ddd41503d96`<br>`e6290070-53e7-4ccb-bf75-fa4965c0ba08` | `91bfcc90-d85e-49ed-a58d-a5159ab53dfc`<br>`553ea130-b5fe-4ef3-90f2-c6b97cbbe693` |
| `#59` 17:43:40 · 100%，首次启用 | `6c610701a5f4072540090aa596054f641ad3fdeb`<br>`815c5120-e08d-44a4-bdf6-7b3d1953a9d7` | `0100eaa5-e0d9-47dd-8228-6f948696d35c`<br>`7b09d80e-8d8a-4d89-905d-fd0703fa9901` |
| `#60` 17:50:12 · 100%，Codex 兼容 | `944ab163fcc1cd060d42718ef86c366e58e670c0`<br>`da3b6046-3ef4-42dd-9d88-1962f46a6228` | `3afaa0a0-d42b-432e-bb87-69cea80c5390`<br>`48b98484-dc3c-4cf2-af89-21a4c0a1fd98` |
| `#63` 18:13:43 · 100%，最终预览 | `cc6be972e03e2f020380c5014673011217f60ba2`<br>`8a2b3936-c23a-4728-9aef-259d721b3ce9` | `b6c12881-0310-49da-8cf6-dd603a0968b6`<br>`a2b8e58f-78ca-4e72-96e0-bc07066818cd` |

`#61`（`14e2c8a`）与 `#62`（`862be27`）仅上传，均为 0% 流量，没有 Deployment ID。正式发布沿用仓库的生产预检与构建步骤，分开上传和切流便于复核。最终切流前对照全部 1,100 份制品文件的 SHA-256。真实客户端验收后只切换一次介绍页。[en](https://webify.tools/en/mcp)、[zh-cn](https://webify.tools/zh-cn/mcp)、[zh-tw](https://webify.tools/zh-tw/mcp)、[ja](https://webify.tools/ja/mcp)、[es](https://webify.tools/es/mcp) 已逐一读取生产 SSR，确认本地化实验状态、规范链接、单一工具、实测命令、受限宿主和浏览器说明。普通业务接口抽查 `/api/me` 为 404。未进行数据库写入或迁移。发布前远程迁移只读核对结果为 `0001_tool_opens.sql`，与仓库一致，`tool_stats` 仍为 `tool_id / open_count / updated_at`。

[Cloudflare Workers 聚合指标](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/) 按脚本、时间和执行状态查询。17:43:41–18:01:40 共 148 次请求，执行错误 0。`#63` 切流后 18:13:44–18:19:47 统计到 21 次请求，执行错误 0。这是整项 Worker 的时间窗口，无法按 MCP 或客户端单独归因。预期的 4xx 与 Worker 执行异常分开统计。

**关闭和恢复**

该开关随版本发布，不能即时热切换。先核对制品与服务版本。若只需停止查询，使用同一已核实的 `.output` 执行以下第一条命令。默认配置为 false，以后获准保留预览时在发布命令中显式传 true。若出现页面隔离问题、普通工具回归或需要恢复原介绍页，使用第二条命令直接恢复 `#58`。两条是不同处置路径，本次均未执行。

```sh
node_modules/.bin/wrangler deploy --var NUXT_MCP_ENABLED:false --message "Disable Webify MCP"
node_modules/.bin/wrangler rollback 91bfcc90-d85e-49ed-a58d-a5159ab53dfc --message "Restore verified Recovery 04"
```

关闭后验证 POST 拒绝查询、普通页和核心处理可用。回滚后再核对部署 ID、流量、`#58` Build、静态资源和非 MCP 路由。[Workers 回滚](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) 不回退 D1 和已安装的 SW。`#58` 含历史 P0 修复，发布前未发现已知严重问题，已核对仍在可选版本中。避免退回含旧结果缺陷的更早版本。

**证据定位**

运行证据位于本机 `.cache/mcp-phase6/`，未将配置、原始会话、合成下载件或临时截图入库。保留 `before-control.json`、`cloud.log`、`artifact*.json`、`rc*.json`、`uploaded*.json`、`deployment*.json`、`after-control.json`、各检查的 `.log` 和 `.exit`。实测会话分别为 `B-edXPIG`、`negative-4ayrQA`、`A-UtUVOb`，看 `summary.json`、成功轮次的 `verified.json` 和独立审计记录 `audit/calls.jsonl`、`audit/network.jsonl`。文件位置由各轮私有 root 记录定位。宿主自检、职责和限制见本机 `host/README.md`。

## J. Final Status

| 项目 | 状态 | 本次覆盖 |
| --- | --- | --- |
| Production Release | PASS | 正式版本与候选一致，100% 流量，回滚路径明确 |
| Production MCP Endpoint | PASS | 真实 SDK 协商、清单、Recipe 和轻量拒绝检查 |
| Production Agent Mode | PASS | 生产 HTML、水合、缓存隔离、网络记录及 P0 |
| Real Agent Integration | PASS | Codex CLI + 受限宿主 + Playwright MCP + Chrome 单张 JPEG 成功，非法 Quality 正确停止 |
| Privacy Verification | PASS | 本轮公开参数、浏览器请求、授权文件和读回均有证据。平台与模型处理边界见 G |
| Token Benchmark | PASS | 成功取得单组 A/B 统计，未节省 Token |
| Public Preview Readiness | PASS | 仅开放上述实验组合与一项工具，不推广未经验证的客户端 |

**常规 CI 整体 FAIL，单独记录。** [基线任务](https://github.com/webszy/webify.tools/actions/runs/51906044596/job/160480278129)和[候选任务](https://github.com/webszy/webify.tools/actions/runs/51932574607/job/160564717865)的失败位置、状态和实际标签一致。两次都在 SVG Animation 西班牙语 320px ready 状态检测到 `Aceleración`、`Repeticiones`。SVG 不在本次授权范围，未改动该工具或放宽断言。生产切流时远程 MCP Worker 已通过，常规 CI 尚未结束。此后未发现本次引入的阻断性回归，未关闭或回滚 MCP。

本阶段至此停止。未登记 Changelog，未进入 Phase 7。

## K. Token Usage

Agent 为 Codex。TokenRecord ID 为 `codex-mcp-phase-6-production-agent-20261226`。来源为本次全新主会话与三份协作会话的 Codex `token_count`，以及独立 CLI 的 `turn.completed.usage`。核对首次累计等于首条增量，后续非重复累计差值与单次用量一致。统计截至北京时间 18:20:21，不含此后填写统计及最终回复。仅计有真实统计的模型轮次。独立 CLI 诊断包括三次有用量的回环诊断和三次交付前终止的接入会话。另一次本地启动未进入 MCP 调用且无 turn.completed，单次用量为 Unavailable，不计入合计。

| 统计边界 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 38,835,912 | 73,587 | 38,443,261 | 38,909,499 |
| 三份协作会话 | 10,511,397 | 38,668 | 10,204,769 | 10,550,065 |
| CLI 诊断及接入早停 | 221,629 | 1,183 | 206,705 | 222,812 |
| 非法 Quality 会话 | 34,807 | 271 | 31,728 | 35,078 |
| 开发与验收小计（不含 A/B） | 49,603,745 | 113,709 | 48,886,463 | 49,717,454 |
| A 普通 | 100,958 | 421 | 97,202 | 101,379 |
| B MCP | 146,679 | 548 | 140,935 | 147,227 |
| 全部已核实轮次合计 | 49,851,382 | 114,678 | 49,124,600 | 49,966,060 |

Input 已含 Cached，Output 已含推理部分。独立 CLI 的首轮启动统计缺失，所有轮次合计标为 Incomplete。A、B 分开列示，开发与验收小计不含这两行。总计只各加入一次，不能再叠加 H 节数字。
