# Phase 9.2 · MCP Ready 工具徽章

## 1. 本地交付结论

普通工具页面在 H1 与简介之间展示 MCP Ready 站内链接。按当前仓库的生产 Discovery 筛选结果，**1 个工具符合条件，即 Compress Image**。五种语言均可进入对应的 Webify MCP 介绍页。32 个仅本地验收的工具不显示徽章。Agent Mode 在服务端和客户端均不显示。

2026-12-27 开始时，`main` 和本地的 `origin/main` 均为 `201894429da00a5135fe97fc8ecae6d89a0c23e4`。工作区已有 228 个状态项，包含 Phase 9.1。按改动前文件摘要区分本阶段范围。已核对 AGENTS.md、工具页面组件规范、适配指南、[Phase 9.1 报告](PHASE_9_1_LANDING_PAGE_REPORT.md)、工具与 MCP 注册表及路由。仓库中未找到 `PHASE_9_PRODUCTION_RELEASE_REPORT.md`。本报告的公开数量来自本地生产规则，未复验线上服务开关或已部署版本。未改发布状态、CI 门禁或 Changelog，未推送、部署或触发远程 CI。

## 2. 标题接入与交互

- [ToolsPageTitle](../../app/components/tools/PageTitle.vue) 保留页面原生 H1 插槽及 scoped 样式，在插槽后统一判断是否渲染徽章。项目有一个共享的 TransformToolPage 和 16 处独立工具标题。它们只接入同一个标题组件，无额外布局容器。全站仅此组件引用徽章，页面不传支持标志。
- [McpReadyBadge](../../app/components/McpReadyBadge.vue) 复用 NuxtLink、UBadge、Lucide 插头图标及品牌色变量。可见部分为淡紫色胶囊，悬停加深底色和边框，键盘聚焦时显示 2px 外框。桌面点击区高 32px，手机或粗指针环境至少 44px。现有站点未启用独立的暗色切换，徽章沿用主题变量。
- 使用 `localePath('/mcp')` 和 `no-prefetch`。同标签页跳转，不携带 mode、查询或文件信息，不复制 Prompt，不执行安装。标识统一为 MCP Ready，五种语言的 title 和 aria-label 均说明链接用途。
- 首轮截图发现 UBadge 自带圆角仍显示为圆角矩形。已让可见背景继承链接的胶囊圆角，增加实际圆角与悬停边框断言并复测。Chrome 实测文字与背景对比度为默认 6.09∶1、悬停 5.39∶1。

## 3. 公开范围与隔离

[现有生成器](../../scripts/generate-mcp-cards.mjs) 按语言调用生产口径 `listTools(code, false)`，将公开 ID 写入 [生成数据](../../app/data/mcp-public-tools.generated.json)。[共享查询](../../app/utils/public-mcp-tools.ts) 供 [介绍页](../../app/pages/mcp.vue) 与标题组件使用。标题按现有工具表匹配移除语言前缀和末尾斜线的路由。Registry 变更随原有生成、构建和发布流程生效，无需维护另一份清单，也不向浏览器提供内部资格数据。

| 场景 | 实测行为 |
| --- | --- |
| Compress Image 普通模式 | SSR 和水合后各有一个徽章，H1 不含徽章文字，保持 index、follow |
| Merge PDF、Video Contact Sheet、Word Counter | 仅 locally_verified，普通模式不显示 |
| Document Viewer | 未注册，普通模式不显示 |
| Compress Image Agent Mode | useAgentMode 在文档初始化时判定，SSR 和水合后均无徽章或 /mcp 导航。保留 noindex、nofollow 及 private、no-store、no-transform |
| 隔离副本内调整 Registry | 模拟新增生产资格、同时禁用两项、候选仅实现、候选仅本地验收，五语言的公开数量分别为 2、0、1、1。生成器、查询与 Discovery 一致。未修改项目注册表 |

徽章只渲染本地化静态文案和站内路径。未新增依赖、请求、事件上报、Agent Contract 节点、Recipe 步骤或文件访问。浏览器测试记录中没有 /api/mcp 请求、剪贴板访问、弹窗、页面报错或水合不一致。普通站点原有请求策略保持不变。

## 4. 本地验证

使用 Google Chrome 159.0.8154.113 和项目 Playwright 设施。下表检查均通过，命令退出码均为 0。

| 检查 | 结果 |
| --- | --- |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 通过。最终本地生产构建 ID 为 `93770dca-c49f-42ca-a8b4-48d38d092bd7`。构建提示部分分包超过 500 kB 及插件耗时 |
| `pnpm generate:mcp-cards --check` | 生成文件一致，五语言公开清单无变化 |
| 国际化目录、MCP catalog 与静态 DOM 契约 | 48 项通过、0 失败、0 跳过。逐语言对照站点工具表、生产 Discovery、共享查询和未知 ID |
| [徽章浏览器测试](../../scripts/mcp-poc/tool-badge.e2e.mjs) | 15 次 SSR 和水合检查。五语言各测 1440、768、390、320px，共 20 组布局，均无横向溢出，点击区域可用 |
| 导航 | 点击分别到达 /en/mcp、/zh-cn/mcp、/zh-tw/mcp、/ja/mcp、/es/mcp 并找到对应工具。另测英文 Tab 聚焦、Enter 跳转，共 6 次 |
| 本地 Worker 构建前后对比 | 两种宽度下共 16 组，核对标题文字、位置、字号、简介、Title、Description、Canonical、robots、JSON-LD 及 data-agent-id。仅 Compress Image 普通页新增徽章，简介随正常文档流下移 35px 和 36px，H1 仍为 42px 和 34px |
| `git diff --check` | 通过 |

对比涉及 Compress Image、Image to PDF、Video Frame Extractor、Word Counter、QR Generator、Document Viewer 普通页，以及前两项的 Agent Mode。测试仅覆盖标题、发现入口及直接受影响的公共行为。未重跑处理算法、完整 Recipe、真实 Agent 或 Recovery 矩阵。

可复用的专项命令如下。Chrome 测试使用本地 dev 服务，站点规范地址设为 https://webify.tools。

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/i18n/catalog.test.ts server/services/mcp/catalog.test.ts scripts/mcp-poc/contract.test.mjs
NUXT_PUBLIC_SITE_URL=https://webify.tools pnpm dev --host 127.0.0.1 --port 3020
# 在另一终端执行
WEBIFY_TEST_CANONICAL=https://webify.tools node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/tool-badge.e2e.mjs http://127.0.0.1:3020 .cache/p92/screens2
```

## 5. 实际页面截图

Compress Image 英文普通页，桌面 1440 × 900 与手机 390 × 900。截图时仅隐藏开发调试面板。

![桌面标题、徽章和上传区域](../audits/mcp-badge-2026-12-27/en-1440.png)

![手机标题、徽章和上传区域](../audits/mcp-badge-2026-12-27/en-390.png)

## 6. 本阶段文件清单

以下为相对于本阶段开始时的 31 个文件，包含本报告和两张截图。

| 位置 | 文件 |
| --- | --- |
| app/components | McpReadyBadge.vue、tools/PageTitle.vue、tools/TransformToolPage.vue |
| app/utils 与介绍页 | app/utils/public-mcp-tools.ts、app/pages/mcp.vue |
| app/i18n | en.ts、zh-cn.ts、zh-tw.ts、ja.ts、es.ts |
| app/pages/document-tools | document-viewer.vue、merge-pdf.vue、split-pdf.vue |
| app/pages/image-tools | app-icon-alpha-remover.vue、compress-image-to-target-size.vue、compress-image.vue、crop-image.vue、svg-optimizer.vue |
| app/pages/metadata-tools 与 privacy-tools | metadata-tools/exif-viewer.vue、privacy-tools/screenshot-redactor.vue |
| app/pages/text-tools | file-text-count.vue、word-counter.vue |
| app/pages/video-tools | video-contact-sheet.vue、video-frame-extractor.vue、video-mute.vue、video-thumbnail.vue |
| 测试 | server/services/mcp/catalog.test.ts、scripts/mcp-poc/tool-badge.e2e.mjs |
| 文档和证据 | docs/mcp/PHASE_9_2_TOOL_BADGE_REPORT.md、docs/audits/mcp-badge-2026-12-27 下的 en-1440.png 与 en-390.png |

## 7. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase92-tool-badge-20261227`。

Source 为主会话本任务和两个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 14:13:07，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 8,692,111 | 18,848 | 8,580,135 | 8,710,959 |
| 两份协作会话合计 | 3,627,476 | 5,223 | 3,598,174 | 3,632,699 |
| 本阶段合计 | 12,319,587 | 24,071 | 12,178,309 | 12,343,658 |
