# Webify MCP Phase 3 · Compress Image Agent Mode

**2026-12-26 · 本地验收 PASS · Production Edge Verification Pending**

开发服务和本地运行的生产构建均通过。只有 `compress-image` 启用 Agent Mode。执行在获授权的浏览器内完成，文件没有交给远程服务。本次没有 Git 提交、推送、部署或 Changelog 登记。

## A. Git 基线与前置阶段

- 开始时工作区干净，`main` 和本地 `origin/main` 均为 `027f2c549fbcfd88438bd843359143935598855a`。已用 Git 祖先关系确认包含 [Phase 2](PHASE_2_AGENT_CONTRACT_REPORT.md) 的 `0a4efc0` 和 [Recovery 04](../PROJECT_RECOVERY_04_REPORT.md) 的发布提交 `b98088020d4347ec5dd600ef52a84ddd41503d96`。后续的 `027f2c5` 仅为发布后补录。
- 依据 [Phase 0 第 12 节](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md#12-agent-mode--advertising-assessment) 和 Phase 2 第 16 节选择同路由、分文档的方案。沿用 [Recovery 03](../PROJECT_RECOVERY_03_REPORT.md) 的隔离 Worker、回环地址和临时 D1 设施。旧版压缩算法及历史回归证据限于原覆盖范围。
- [首次 GitHub CI](https://github.com/webszy/webify.tools/actions/runs/51906044596) 在西语 320px SVG 布局断言失败。该历史问题未纳入本阶段，未重跑远程 CI 或 Extended Tests。

## B. 架构与识别规则

`/en/image-tools/compress-image` 为普通入口。在同一 URL 加上 `?mode=agent` 进入 Agent 文档。支持 en、zh-cn、zh-tw、ja、es。宿主使用规范路径，重定向后核对最终来源、路径、模式和工作区。

[resolveAgentMode](../../app/agent/mode.ts) 只从已发布的本地压缩工具和支持的语言构建路径集合。通过 `URLSearchParams.getAll('mode')` 校验唯一且区分大小写的解码值。重复相同值也拒绝，空值、其他值、缺失、不支持的页面都返回 normal。其他查询键和片段不参与授权。未增加路由、注册条目、UA 检测、持久模式或执行接口。

[useAgentMode](../../app/composables/useAgentMode.ts) 在初始化时读取当前请求或文档 URL，返回只读的 `mode` 和 `isAgentMode`。插件与页面无需等待路由就绪或 mounted。服务端响应和前端导航复用同一规则。

## C. 页面与截图

| 普通模式 | Agent Mode |
| --- | --- |
| 原有 Header、面包屑、页面说明、推荐、FAQ、Dock 和 Footer | 标题、五语模式标识、语言选择、退出链接 |
| 原始工具及原有统计策略 | 同一套上传、原图预览、质量、PNG 无损说明、压缩、取消、替换、结果、预览下载、错误和元数据提示 |
| 语言切换保留当前工作区 | 切换语言保留模式，重新选择输入 |

两种模式共用 [Compress Image](../../app/pages/image-tools/compress-image.vue)、FilePicker、TransformToolLayout、ImagePreviewer 和原有响应式规则。普通页面的站点组件仍参与 SSR。外围组件使用条件渲染和 Nuxt 异步组件，避免 Agent 初始化或预加载 Dock 图标。只在 Agent 布局移除 Dock 留白。

以下为本地生产构建的 Chrome 英文初始状态，均未选择文件。点击可查看原图。

| 视口 | 普通模式 | Agent Mode |
| --- | --- | --- |
| 1440 × 960 | [![桌面普通页面](phase-3/normal-desktop.png)](phase-3/normal-desktop.png) | [![桌面 Agent 页面](phase-3/agent-desktop.png)](phase-3/agent-desktop.png) |
| 390 × 844 | [![手机普通页面](phase-3/normal-mobile.png)](phase-3/normal-mobile.png) | [![手机 Agent 页面](phase-3/agent-mobile.png)](phase-3/agent-mobile.png) |

## D. SSR、导航与缓存隔离

- 每个环境检查 16 份 SSR HTML、4 条 301 响应和 21 次浏览器文档访问。五语两种模式的 SSR 工作区均为 `mounting`，水合后为对应模式的 `idle`，两项编号均为 0。无水合不匹配或页面异常。无语言前缀和尾斜杠的重定向保留单个及重复参数。
- [路由中间件](../../app/middleware/agent-mode.global.ts) 在客户端跨模式时强制同源新文档导航。已验证普通页加载测试 GA 后切入 Agent、反向退出、Agent 转到不支持的 Resize Image。通过路由测试触发站内导航，以真实文档响应确认切换。语言选择和退出均操作页面控件。
- Agent 中压缩后刷新、选择新图后换语言均恢复空输入。离页时复用 reset 释放任务和 URL，历史缓存恢复时要求重新加载。开发环境额外实测普通 Dock 打开、普通语言切换保留有效结果、Agent 完成后退出再后退恢复空工作区。浏览器报告 `back_forward`，不据此断定命中 BFCache。
- [Nitro 中间件](../../server/middleware/agent-mode.ts) 仅对有效 Agent 请求设 `Cache-Control: private, no-store, no-transform`、`Referrer-Policy: no-referrer`、`X-Robots-Tag: noindex, nofollow`。页面 robots 同步，canonical 和 OG URL 指向同语言普通页。Agent 省略长文及对应 JSON-LD。普通页保留索引和结构化数据。
- 检查了 `nuxt.config.ts`、`app/app.vue`、Worker 配置与两个 Service Worker。没有新增 HTML 缓存规则。两个 SW 的页面白名单都不匹配压缩页，且排除带查询参数的请求。两种顺序交替请求未串页。独立 Chrome 上下文另在不开启 Playwright 请求路由的条件下直达和刷新，Agent HTML 重新请求，构建静态资源可复用。所测 Agent 页面 CacheStorage 为空。没有修改 SW 或关闭全站缓存。

## E. 统计、广告与持久化

| 项目 | 实测与边界 |
| --- | --- |
| GA | 有效测试 ID `G-WEBIFYTEST`。Agent 在创建脚本、dataLayer 和注册钩子前返回。普通页面模拟 tag 响应，验证每份普通压缩文档排队一次 page_view。敏感文件脱敏页继续禁用 GA。 |
| 工具计数 | Agent 不挂载 OpenPixel。临时 Worker 每次导航前后由独立控制端读本地聚合值，12 次 Agent 访问的压缩工具增量均为 0，7 次普通压缩页均为 +1，含无效和重复参数。开发服务的像素响应为模拟值。 |
| 热度 | useToolStats 由列表等页面调用，压缩页无调用。没有修改统计 API、数据库或权限。 |
| 广告 | **Not Present**。发现 ads.txt、首页账户验证 meta 和未挂载的广告或赞助组件。没有发现活动 AdSense、Auto Ads、广告 iframe、资源预载、预连接或初始化。未实际展示或点击广告。 |
| 最近工具 | 插件在 useRecentTools 前返回。预置的最近使用记录在 Agent 访问、刷新及换语言时保持原值，普通入口仍会记录压缩工具。Agent 不写入语言偏好 Cookie。 |

## F. Agent Contract v1

保留 [v1 契约](AGENT_CONTRACT_SPEC.md) 的状态、编号、参数、错误和控件 ID。根节点新增 `data-agent-mode="normal"` 或 `"agent"`，与编码模式 quality / lossless 独立。SDK 在 SSR、等待、提交结果和下载前校验版本和模式。缺失或错误模式、未知版本均停止交付。

未改压缩处理器、Worker、WASM、参数限制、任务快照、isResultValid 或下载逻辑。编号仅在当前文档和工作区有效。DOM 可篡改，不能提权。宿主负责输入输出授权、独占保存、碰撞保护和独立读回。页面没有获得任意路径、脚本或命令入口。仅对本机浏览器作本地处理说明。

## G. 真实浏览器执行和文件验证

两种环境各运行 7 组 Agent 契约场景和 1 组普通模式 JPEG。使用 Playwright Core 1.61.0、Google Chrome 159.0.8154.113、独立上下文和合成图片。操作通过实际文件 input 和契约控件完成。每个环境下的 Agent 场景共有 7 次预期下载，原件读回一致。取消、错误和拒绝交付是预期断言。

| 场景 | 两个环境的结果 |
| --- | --- |
| 01 · JPEG | 320 × 192，质量 65，输入代次 1、执行编号 1。166,372 → 25,904 B。普通模式同一输出大小 |
| 02 · unchanged | 质量 100，2,320 B 原件回退。预览、下载和输入字节相同，改参后失效 |
| 03 · 失效与恢复 | 有效预览下载与 65 基准逐字节相同。改成 73 后主按钮和弹框均拒绝旧结果，改回 65 仍失效，旧下载 0。重新提交 73 后编号 2，得到 30,115 B |
| 04 · 替换 | JPEG 替换为 288 × 176 WebP，代次 3、编号 2，质量 55，40,766 → 18,776 B |
| 05 · 取消与 PNG | 挂起本地 Worker 后取消，无下载。重新执行 lossless，无质量参数，256 × 160，22,503 → 8,073 B，解码像素逐项相同 |
| 07 · 损坏文件 | 无效 JPEG 返回 unsupported_format，无结果或下载。有效 JPEG 恢复后质量 83，38,499 B |
| 15 · 宿主拒绝 | 测试端模拟缺失模式、模式漂移及版本 999。宿主停止，零下载、零落盘 |

下载前订阅浏览器事件并核对绑定。使用隔离目录检查格式签名、解码尺寸、实际大小、PNG 像素或原件回退字节，独占创建后再读回。预览下载另与已验证的主下载基准比对。实际下载件不入库。

## H. 网络请求审计

从首次导航前监听 BrowserContext 请求。检查 URL、来源、方法、请求体和合成标记。失败、模拟或拦截的尝试照计。外部请求由回环代理和测试路由限制。普通页面只模拟指定 GA 脚本，不向真实统计服务投递。

| Agent SDK 七组执行合计 | 开发服务 | 本地生产构建 |
| --- | ---: | ---: |
| HTTP 尝试 / 成功同源请求 | 7,109 / 7,109 | 447 / 447 |
| GA、其他第三方、广告 | 0 | 0 |
| 打开像素、热度 | 0 | 0 |
| 上传、合成标记命中、未许可请求 | 0 | 0 |
| 开发 HMR WebSocket 尝试，单列 | 7 | 0 |

SDK 阻止了开发环境的 7 次回环 HMR 连接。构建中只见同源页面及应用资源，包含压缩 Worker 的预载和使用 PNG 时的 WASM。另一个文档测试套件在两个环境各检查 12 次 Agent 访问，未发现上述非必要请求、GA 全局初始化或埋点。控制端 D1 读数、SSR 探针与上述 SDK 请求分开统计。

## I. 页面复杂度和 Token 参考

每组使用相同 Chrome 版本、英文、独立上下文、相同视口和网络保护，在 idle 和网络空闲后测一次。DOM 为 body 下的元素数，可见字符按去首尾空白的 innerText 码点数计算，辅助功能快照为 Playwright ariaSnapshot 的 UTF-8 字节数。外围交互计入有布局且可聚焦的链接、按钮、表单等，排除工具工作区及 Agent 的模式和语言控件。HTTP 为浏览器请求尝试，含模拟响应。

| 环境 / 视口 | DOM 元素 | 辅助功能快照 B | 可见字符 | 外围交互 | HTTP 尝试 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 本地生产构建，桌面 | 270 → 68 | 7,358 → 1,204 | 3,316 → 382 | 33 → 0 | 112 → 62 |
| 本地生产构建，手机 | 270 → 68 | 6,830 → 1,204 | 3,160 → 382 | 27 → 0 | 90 → 62 |
| 开发，桌面 | 281 → 79 | 7,467 → 1,312 | 3,316 → 382 | 33 → 0 | 1,033 → 1,008 |
| 开发，手机 | 281 → 79 | 6,939 → 1,313 | 3,160 → 382 | 27 → 0 | 1,033 → 1,008 |

箭头从普通模式指向 Agent Mode。开发请求包含 Vite 模块，非英语 SSR 的 Nuxt payload 仍包含共享翻译目录。本次没有测量两种模式执行同一任务的模型 Token，不能用字符、DOM 或请求数换算 Token 节省率。

## J. 验证与变更清单

Node 24.18.0、pnpm 11.24.0。最终生产配置构建在本机生成，Build ID 为 `9053f694-c459-4c5c-88e8-8397227770cd`。构建元数据记录 `027f2c5` 和 `dirty: true`，包含当前未提交的 Phase 3 修改。运行时 GA 仅使用测试标识。所有最终检查退出码为 0。

| 项目 | 结果 |
| --- | --- |
| 静态、类型和构建 | `pnpm lint`、`pnpm typecheck`、`BUILD_ENVIRONMENT=production pnpm build` 通过。保留既有大分块及构建插件耗时提示 |
| 单测 | 模式、语言、分析插件、真实本地 D1、敏感页响应头、结构化数据与 Sitemap 共 34/34。翻译目录 7/7 |
| 安全审查 | 文件选择、签名与解码验证、按代次取消、结果复核仍在原处理链。未新增上传、危险内容渲染、服务端业务入口、依赖或运行时执行权限 |
| Chrome | 开发及本地生产构建各 16 份 SSR、4 条重定向、21 次文档访问、7 组 Agent 场景及 1 组普通交付。五种语言入口和两档代表视口通过 |
| 发现清单 | SEO 303/303，重定向 512/512，14 条无效路由为 404。GEO 300/300，220 份工具说明。LLMS 9/9。开发服务的 Sitemap XML、robots、两份 LLMS 均返回 200，295 个唯一规范 URL 全部包含于完整版。简版索引与完整版均为 UTF-8 且与生成文件逐字节相同，无 Agent 参数入口和生成差异 |

### 可复查的本机证据

以下目录均相对于 `.cache/mcp-phase3/`，仅截图作为长期证据随报告保留。运行结果读取各目录的 `results.json`。

| 证据 | 开发服务 | 本地生产构建 |
| --- | --- | --- |
| SSR、模式切换、统计、复杂度、截图 | `documents-8Zq0Ad` | `documents-bKq4ww` |
| Agent 执行、下载、网络 | `sdk-frVSwB` | `sdk-quNEkQ` |
| 普通 JPEG 交付 | `sdk-CNEqiQ` | `sdk-qLTz2Y` |

`history.log` 是开发环境的额外导航检查。静态、构建和发现结果见 `lint3.log`、`typecheck2.log`、`build2.log`、`units.log`、`catalog.log`、`discovery.log`、`seo.json` 和 `geo.json`。

初次构建虽已不渲染 Dock，但仍预载图标。调整异步组件、增加请求断言后重新构建并复验。首次生产构建文档审计退出 1，记录在 `worker-docs.log`。检查发现简体中文的隐私政策翻译 JSON 内含 Cloudflare 域名。当前检查先解析无 src 的 Nuxt 应用 JSON，单独检查其余可执行标记、资源链接和所有浏览器请求。最终 `worker-docs3.log` 退出 0。未移除统计或广告请求断言。

### 复验入口

使用同一套本地环境变量。在独立终端运行开发服务，构建先完成，Worker 使用临时本地数据库，无部署步骤。

```sh
export NUXT_PUBLIC_GA_MEASUREMENT_ID=G-WEBIFYTEST NUXT_SERVER_API_ENABLED=false
export NUXT_PUBLIC_SITE_URL=https://webify.tools WEBIFY_TEST_CANONICAL=https://webify.tools
export WEBIFY_TEST_ORIGIN=http://127.0.0.1:3001
export CI=true NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
mkdir -p .cache/mcp-phase3
pnpm lint
pnpm typecheck
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/agent/mode.test.ts scripts/analytics.test.mjs scripts/tool-stats.test.mjs scripts/sensitive-redactor-privacy.test.mjs app/utils/locale.test.ts app/utils/structured-data.test.ts server/utils/sitemap.test.ts
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/i18n/catalog.test.ts
BUILD_ENVIRONMENT=production pnpm build
# 独立终端沿用上述环境，执行 pnpm dev --host 127.0.0.1
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/agent-mode.e2e.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --agent
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --smoke
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/with-local-worker.mjs mcp-poc/agent-mode
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/with-local-worker.mjs mcp-poc/compress-image --agent
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/with-local-worker.mjs mcp-poc/compress-image --smoke
pnpm check:seo "$WEBIFY_TEST_ORIGIN" "$WEBIFY_TEST_CANONICAL" .cache/mcp-phase3/seo.json
pnpm check:geo "$WEBIFY_TEST_ORIGIN" "$WEBIFY_TEST_CANONICAL" .cache/mcp-phase3/geo.json
pnpm check:llms
pnpm test:llms
```

### 变更文件

- 模式与初始化使用 `app/agent/mode.ts`、`app/agent/tools/compress-image.ts`、`app/composables/useAgentMode.ts`、`app/middleware/agent-mode.global.ts`、`app/middleware/locale.global.ts` 及 `server/middleware/agent-mode.ts`。
- 页面、索引与副作用涉及 `app/pages/image-tools/compress-image.vue`、`app/layouts/default.vue`、`app/composables/usePageSeo.ts`、`app/plugins/analytics.client.ts`、`app/plugins/recent-tools.client.ts` 和 `app/i18n/{en,zh-cn,zh-tw,ja,es}.ts`。
- 测试涉及 `app/agent/mode.test.ts`、`scripts/analytics.test.mjs`、`scripts/with-local-worker.mjs` 和 `scripts/mcp-poc/{agent-mode.e2e,compress-image-contract,compress-image.e2e,local-session}.mjs`。
- 文档包括 [契约](AGENT_CONTRACT_SPEC.md)、本报告及 [四张原始截图](phase-3/)。

## K. 线上尚未验证

**Production Edge Verification Pending**。未部署此版本，未修改 Cloudflare 生产配置。尚需在获准发布后验证正式域名的 CDN 查询键和 HTML 缓存隔离、最终响应头、Cloudflare Web Analytics、Rocket Loader、托管 Beacon、第三方注入及实际网络行为。`no-transform` 只表达响应的转换限制，不能证明边缘已禁用注入。

只验证本机 Google Chrome 和 Playwright SDK。未验证云浏览器、其他浏览器、Playwright MCP 或 Chrome DevTools MCP。未实现 Remote MCP Server、发现 API、正式 Recipe Schema 或通用 Runner。未执行其他工具的全量矩阵，未进入 Phase 4。

## L. Token Usage

统计截止北京时间 2026-12-26 14:29:47.640。主会话以 Phase 3 任务开始前的最后一次累计统计为基线，另计本阶段三个独立子任务。各项增量与逐次用量核对一致，未重复计入累计值不变的上下文压缩检查点。Input 包含 Cached，Total 为 Input 加 Output。未计入前一项 Git 同步和截止点之后的报告收尾及回复。下表记录开发用量，不能据此推算第 I 节两种模式的执行成本。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 16,089,450 | 35,044 | 15,873,509 | 16,124,494 |
| 三个子任务 | 7,382,814 | 17,164 | 7,179,009 | 7,399,978 |
| 本阶段合计 | 23,472,264 | 52,208 | 23,052,518 | 23,524,472 |

Source 为 Codex 任务用量统计。TokenRecord ID 为 `codex-mcp-phase-3-agent-mode-20261226`，仅用于本报告追溯，未写入公开 Changelog 或 Token Usage。
