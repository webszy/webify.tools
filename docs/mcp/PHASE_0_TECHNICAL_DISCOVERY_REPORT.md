# Webify MCP — Phase 0 技术调查与可行性报告

**评审对象**　Discover remotely. Execute locally.

**调查窗口**　2026-12-12 至 2026-12-13，Asia/Shanghai。外部版本及文档查询日期见 §21。

**范围**　技术发现、现有能力验证、待选方案。无服务端点、Runner、正式 Manifest、页面改造、部署或提交。

本文使用仓库相对路径和从 1 开始的行号。表头或段首的证据等级适用于该表或该段，单独标出的例外优先。外部来源代号见第 21 节。

| 等级 | 判断依据 |
|---|---|
| VERIFIED | 本轮实际执行、测量或解析得到的结果，限于第 15 节的环境和样本 |
| CODE-CONFIRMED | 由当前源码及配置确认，未由此推定生产表现 |
| DOC-CONFIRMED | 由官方发布信息、规范或文档确认，未据此推定本项目已支持 |
| INFERRED | 根据证据作出的评估、风险判断、设计草案或建议 |
| UNKNOWN | 证据不足，仍需产品决策、环境检查或执行验证 |

## 1. Executive Summary

**INFERRED · 可以进入小范围验证，尚不能承诺跨客户端自动交付文件。** 现有页面已经可以完成本地处理。最值得先验证的是两个边界——授权输入能否始终留在本地，以及执行方能否证明保存的是本轮正确结果。远端发现本身不必接触任务文件。

| 评审问题 | 证据与结论 |
|---|---|
| 有多少可用工具 | **VERIFIED** 44 个不同 ID、44 个不同基础路由，均为 `ready`、`indexable: true`、`localOnly: true`。五种语言各有 44 份名称、描述和四项事实。按注册项计数，含三个共用打印页面的不同入口。见 §4–5、§15。 |
| 哪些适合自动化 | **INFERRED** A 4、B 31、C 8、D 1。35 个 A/B 是筛选池。首项用 `compress-image`，配 `word-counter` 作为无文件对照，再验证 `convert-image` 与 `resize-image`。见 §7。 |
| 少量公共改动能覆盖多少 | **VERIFIED** `FilePicker` 直达 35、经包装再到 5，共 40/44。`TransformToolLayout` 11/44，`useImageTransformOutput` 5/44。**INFERRED** 可以广泛改善输入定位。批量顺序、终态、下载语义仍要按流程验证，不能把 40 当作全程兼容数。见 §6。 |
| 压缩能否跑通 | **VERIFIED** 本机 Chrome 中 JPEG、WebP、PNG 均完成选择、显式处理、下载、保存。PNG 统一到 RGBA 后逐像素相同。低质量 JPEG 重编码未变小，下载原始字节。改画质后仍可下载上一轮结果。见 §8、§15。 |
| 能否沿用部署 | **CODE-CONFIRMED** Nitro 已输出 Cloudflare Worker，未占用 `/api/mcp`。**VERIFIED** 本地 GET 为 404。**DOC-CONFIRMED** Workers 有无状态 Streamable HTTP 路径。**UNKNOWN** H3 适配、版本协商、边缘流式响应及客户端互通。独立 Worker 是隔离选项。见 §3、§10、§17。 |
| 隐私与广告是否就绪 | **CODE-CONFIRMED** 压缩调用链未发现文件上传。普通压缩页可加载 GA4 和打开计数，站点政策另述 Cloudflare beacon。未找到活动 AdSense 脚本。**INFERRED** 自动化流量需在首次加载前排除广告和非必要观测，另行限制 Agent 快照、路径和日志。见 §11–12。 |
| 现有 MCP 对外状态 | **VERIFIED** 调查期间另一项提交加入五语言介绍页，已在隔离开发副本验证。**CODE-CONFIRMED** 页面说明功能在开发中，无连接端点或自动执行入口。见 §13。 |

## 2. Repository Snapshot

**VERIFIED**　起始分支 `main`，跟踪 `origin/main`，`git rev-parse HEAD` 为 `fed3182993d435270a9c7851d32a61112522f527`。提交时间 `2026-12-12T06:43:19+08:00`，主题 `Add the story behind Video Frame Extractor`。未执行 fetch，跟踪关系以本地 Git 为准。

- 起始 `git status --short --branch` 和 `git diff --stat` 显示 9 个已有未暂存修改，合计 +56/−35。涉及 `AGENTS.md`、`app/data/changelog.ts`、`app/data/token-usage.ts`、`app/i18n/changelog.ts`、`app/pages/changelog.vue`、`app/utils/calendar.ts`、`app/utils/changelog.test.ts`、`docs/changelog-pending.json`、`scripts/changelog.e2e.mjs`。另有未跟踪 `output/pdf/`，未读取其中内容。
- 起始检索未见 `/mcp` 页面。调查期间，工作区陆续出现 `app/pages/mcp.vue`、`app/i18n/mcp.ts`、本地化、页脚、索引和测试等并行变更。第 13 节按实际可见版本评审，不能据此认定起始提交已含该页。开发副本与稍后更新的生成文件分别取证。
- **交付前复核**　`main` 和本地 `origin/main` 已指向 `f69b7a545abbb47855da0e5195501994724ebfd9`，Git 提交时间 `2026-12-13T00:33:20+08:00`，主题 `Add the localized Webify MCP introduction page and discovery metadata`。这笔并行提交涉及 22 个文件，+1,528/−21，包含介绍页。复核时仍有原 9 项未暂存修改和 `output/pdf/`，暂存区无变动，另有本任务新建的报告。下文行号以复核工作区为准。
- 本任务在仓库仅新增本文。未清理、覆盖或暂存已有工作，未改动 Changelog。`AGENTS.md` 的登记范围为新增工具，本次没有新增工具。未发现可靠的本任务 Token 增量，Input、Output、Cached、Total、Source、TokenRecord ID 均为 `Unavailable`。

**CODE-CONFIRMED**　`README.md:1–41,71–91` 仍含 Starter 历史描述，例如第 85 行对法律占位页的说明。真实 `/privacy` 由 `app/pages/privacy.vue:1–10` 和本地化政策渲染。以路由、运行代码和实测 HTML 为准。组件规范 `docs/TOOL_PAGE_COMPONENT_SPEC.md:39–68,137–165,241–318` 区分 Transform、Media、Inspector 及资源所有权。SEO 规范 `docs/TOOL_PAGE_SEO_GUIDELINES.md:102–154,338–392,759–773` 要求独立意图、SSR、规范链接及真实验证。`docs/LLMS_GENERATION.md:1–63` 规定从来源生成发现文件。

## 3. Current Architecture

### 3.1 已有请求和执行路径

**CODE-CONFIRMED**　实线表示当前应用逻辑。图中的计数和统计有开关或路由例外，详见 §12。

```mermaid
flowchart LR
  Browser["本地浏览器"] -->|页面 GET| Edge["Cloudflare 自定义域名"]
  Edge --> Nitro["Nitro / H3 Worker"]
  Edge --> Static["ASSETS 静态资源"]
  Nitro -->|SSR HTML| Browser
  Static -->|JS、CSS、模型、WASM| Browser
  Browser -->|工具打开像素| Stats["公开 stats 路由"]
  Stats --> DB["D1 聚合计数"]
  Browser -->|部分路径的 page_view| GA["GA4"]
  File["本地 File"] --> Vue["水合后的 Vue 工作区"]
  Browser --> Vue
  Vue --> Engine["主线程或 Web Worker"]
  Engine -->|按需| Wasm["本地运行的 WASM"]
  Engine --> Output["页面结果或 Blob"]
  Output -->|浏览器下载| Disk["本地保存位置"]
```

| 项目 | 实际值与定位 |
|---|---|
| 运行版本 **VERIFIED** | `node -v` 为 24.19.0，`pnpm --version` 为 11.25.0。读取本机安装包得 Nuxt 4.5.2、Vue 3.5.40、TypeScript 6.0.3、H3 1.15.11、Wrangler 4.114.0、`playwright-core` 1.61.0。隔离 Nuxt 启动日志显示 Nitro 2.13.4、Vite 8.3.1。 |
| 声明与锁定 **CODE-CONFIRMED** | `package.json:73–128` 声明 `pnpm@11.24.0`，Node 范围 `^22.19.0 \|\| ^24.11.0 \|\| >=26.0.0`。`pnpm-lock.yaml:1–16,78–105,143–157,5032,6453` 是 lockfile v9，有 Clerk patch。锁里也有其他 Vite 版本，取实际启动版本。`@modelcontextprotocol/sdk` 在 `pnpm-lock.yaml:3715–3727` 有可选 peer 引用，应用未声明 MCP SDK 或 `agents`。 |
| 构建与发布 **CODE-CONFIRMED** | `package.json:6–17,64–65` 的 `deploy` 顺序为部署检查、`pnpm build`、`wrangler deploy`。`nuxt.config.ts:23–49,73` 配置 `cloudflare-module`、严格 TS、ES Worker。Nuxt 兼容日期 2026-07-24，`wrangler.jsonc:1–35` 的 Worker 日期 2026-07-28，启用 `nodejs_compat`，入口 `.output/server/index.mjs`，`ASSETS` 对应 `.output/public`，绑定 D1 `DB`，自定义域 `webify.tools`，可观测性及 0.01 trace 采样。部署实时版本 **UNKNOWN**。 |
| SSR、CSR、SSG **CODE-CONFIRMED** | `nuxt.config.ts:7–49` 未全局关闭 SSR，未见工具级整站预渲染规则。`app/app.vue:1–8` 及 `app/composables/usePageSeo.ts:1–66` 输出页面元信息，交互、Worker 和下载在浏览器中发生。`package.json:8` 有 `generate`，当前 `deploy` 链使用 `build`。**VERIFIED** 直接读取 SSR 已有 H1 和 canonical，水合后才可执行文件操作。 |
| 静态资源、Worker、WASM **CODE-CONFIRMED** | `package.json:6–15` 复制 PDF.js、FFmpeg、MediaPipe，`scripts/copy-mediapipe-assets.mjs:4–22` 做版本和体积检查。`nuxt.config.ts:27–36,45–50` 排除 FFmpeg 预打包与服务端打包，并缓存带版本资源。`public/_headers:1–4` 指定 FFmpeg gzip 类型。`app/processing/video-mute/ffmpegClient.ts:73–88` 同源读取 WASM 并生成临时 URL。`public/face-blur-worker.js:1–18` 是 classic worker。压缩的模块 Worker 和 `?url` 路径见 §8。 |
| 质量工具 **CODE-CONFIRMED** | `package.json:16–63` 包含 `pnpm lint`、`typecheck`、`build`、`test:unit`、`test:components`、`test:images`、`test:png`、`test:png:browser`、`test:analytics`、`test:tool-stats`、`check:seo`、`check:geo`、`check:llms`、`test:llms` 等。Node Test Runner、TypeScript loader、jsdom 和 Playwright 脚本并存。`scripts/visual-tools-regression.e2e.mjs:34` 引用压缩页。实际执行子集见 §15。 |

### 3.2 路由与响应边界

**CODE-CONFIRMED**　`nuxt.config.ts:4–6,40–49` 在构建时仅按路径排除业务 API。下表列出 `server/routes` 和 `server/api` 源文件，不把测试或 Nuxt 内部资源当业务接口。没有统一为未来路由提供的鉴权层。

| 可达条件 | HTTP 路径 | 处理源文件与职责 |
|---|---|---|
| 默认 | `/sitemap.xml`、`/robots.txt` | `server/routes/sitemap.xml.ts:6–12`、`server/routes/robots.txt.ts:1–7` 的 `defineEventHandler`。文件名没有方法后缀，通常由 GET 访问。 |
| 默认 | `GET /api/stats/:tool`、`GET /api/tool-stats` | `server/api/stats/[tool].get.ts:10–36` 返回透明 GIF 并为 ready ID 增量计数，`server/api/tool-stats.get.ts:7–20` 读聚合结果。 |
| `NUXT_SERVER_API_ENABLED=true` 才编入 | `GET /api/me`、`GET /api/billing/summary`、`GET /api/billing/history`、`GET /api/billing/orders/:id` | `server/api/me.get.ts:1`、`server/api/billing/{summary,history}.get.ts:1`、`server/api/billing/orders/[id].get.ts:1` 为账户和账单入口，运行还依赖相应鉴权与数据。 |
| 同上 | `POST /api/billing/checkout`、`POST /api/webhooks/creem` | `server/api/billing/checkout.post.ts:1`、`server/api/webhooks/creem.post.ts:1`，支付与签名回调各自处理。不能据此假定发现接口受保护。 |

**CODE-CONFIRMED**　`server/middleware/sensitive-redactor-privacy.ts:3–13` 仅对两条敏感脱敏路径设置 `private, no-store, no-transform`、`no-referrer` 和 `nosniff`。仓库未见普通压缩页全局 CSP、CORS 通配、HSTS、Permissions-Policy、COOP/COEP 或统一防嵌入规则。`app/processing/document-viewer/surface.ts:105`、`app/composables/useSvgAnimationPreview.ts:7` 和 `app/processing/markdown-to-html/document.ts:53` 的 CSP 作用于特定预览或生成文档。**VERIFIED** 开发页 200 响应未见 CSP、`Access-Control-*`、Referrer-Policy、X-Frame-Options 或 X-Content-Type-Options，`/api/mcp` 的 404 错误响应另有安全头。**UNKNOWN** 生产边缘规则和浏览器预检行为。

### 3.3 Remote MCP 部署判断

**CODE-CONFIRMED + VERIFIED**　没有 `server/api/mcp*`、同名静态文件、重写或现有 MCP Server。`/mcp` 是内容页，`/:locale/mcp` 只接受受支持语言。现有 `GET /api/mcp` 返回 404，无可见处理器冲突。`nuxt.config.ts:43` 的排除表也不会自动关闭未来的该路径，需单独控制发布。未探测生产。

**DOC-CONFIRMED [M1–M5, CF1–CF3]**　Workers 可以返回流式 `Response`，Cloudflare 有无状态 `createMcpHandler`。**INFERRED** 现有 Worker 有承载短请求、JSON 应答的条件，可评估在 Nitro 路由内接入 Web Request/Response 适配。仅发现和返回配方通常无需 Durable Object 或专用 Worker。仅有静态托管不足以处理协议 POST。

**UNKNOWN**　未创建服务，未验证 H3 读取请求体次数、头转发、错误状态保真、客户端断开、SSE 是否逐块刷出、WAF/缓存挑战、依赖打包和 Worker 配额。下一阶段可用同一协议样例对比 Nuxt dev、`workerd` 与获批的隔离边缘环境，先测 JSON 再测需要的流式和旧版分支。独立 Worker 可以隔离业务密钥、日志、发布与依赖，代价是多一个构建部署单元和版本同步点。详见 §17。

## 4. Tool Registry Analysis

### 4.1 公开类型与真实条目

**CODE-CONFIRMED**　`app/data/tools.ts:1–27,38,72–81`。下方省去注释和中间的数组成员，保留字段、可选性和类型关系。

```ts
import type { HomeCategory } from './home-categories'

export interface Tool {
  id: string
  url: string
  category: string
  homeCategory: HomeCategory
  status: 'ready' | 'coming'
  uiPreview?: boolean
  icon?: string
  section?: 'popular'
  badgeTone?: 'privacy' | 'video' | 'image'
  tone?: string
  popularity?: number | null
  localOnly?: boolean
  indexable?: boolean
}

const toolDefinitions = [
  { id: 'compress-image', url: '/image-tools/compress-image', indexable: true, category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-minimize-2', localOnly: true, section: 'popular', badgeTone: 'image', tone: 'blue' },
] as const satisfies readonly Tool[]

export type ToolId = typeof toolDefinitions[number]['id']
export const tools: readonly (Tool & { id: ToolId })[] = toolDefinitions

export function canOpenTool(tool: Pick<Tool, 'status' | 'uiPreview'>): boolean {
  return tool.status === 'ready' || tool.uiPreview === true
}
```

**VERIFIED**　实际 `ToolId` 来自全部 44 行。`category` 分布为 image 17、document 10、video 7、privacy 5、developer 2、text 2、metadata 1。`app/data/tool-categories.ts:1–12` 还定义 `popular-tools` 聚合页。`app/data/home-upcoming.js:6–11` 的 json、base64、css、uuid 是首页创意，状态 `wip` 或 `soon`，均不计入工具。

### 4.2 消费关系与路由

**CODE-CONFIRMED**　`tools` 是可用工具身份和基础路由的共同来源。文案、页面、解析限制、控件、实际处理能力分散在不同层，单独读取注册表不足以执行。

| 消费方 | 来源和行为 |
|---|---|
| 本地化与首页 | `app/composables/useLocalizedTools.ts:16–36` 的 `useLocalizedTools` 以 ID 关联 `messages.tools` 和英语关键词。`app/pages/index.vue:6–33,63–67` 按 `status`、`section`、`homeCategory` 分组。`app/components/home/Upcoming.vue:2–9` 单独渲染创意。 |
| 分类、搜索、Dock | `app/components/tools/CategoryPage.vue:6–12` 按 URL 类目或 `section` 过滤。`app/components/home/Search.vue:3`、`app/composables/useDockSearch.ts:5` 联动 `app/components/home/Dockbar.vue:18–21,60–91,118–130`，搜索本地化 `searchText`，快捷标签另有路径映射。`app/components/tools/Card.vue:28–30` 与 Dockbar `:302–308,362–376` 使用 `canOpenTool`。最近访问由 `app/composables/useRecentTools.ts:9–30` 对照注册 URL。 |
| 路由与语言 | `nuxt.config.ts:9–21` 复制 `/:locale` 页面。`app/config/locales.ts:1–16` 支持 en、zh-cn、zh-tw、ja、es。`app/middleware/locale.global.ts:6–27` 校验 locale、迁移旧路径并做 301。`app/utils/locale.ts:3–23` 的 `buildLocalePath` 为英文工具也加 `/en`，英文首页使用 `/`。`/save-your-paper`、`/chinese-homework-printer` 和工作区新增的 `/mcp` 可直出英文，规范地址仍加 `/en`。 |
| SEO 与发现 | `app/utils/locale-seo.ts:5–24`、`app/composables/usePageSeo.ts:24–65` 生成去查询参数的 canonical、OG 和语言备选。`app/utils/public-paths.ts:6–32` 的 `getIndexablePublicPaths` 要求工具 ready 且 indexable。`server/utils/sitemap.ts:5–34` 展开多语言。`app/utils/structured-data.ts:12–48` 的 `pageStructuredData` 按路径生成站点、工具或内容页 JSON-LD。 |
| llms 与 GEO | `scripts/lib/llms.mjs:7–25,65–151,198–211,267–280` 的 `loadSources`、`createInventory` 等汇合注册表、五语言 `facts`、指南及专属内容，以 Sitemap 检验集合。`renderDocuments` 生成英文短索引和多语言完整清单。`scripts/generate-llms.mjs:1–24` 支持只读 `--check`。`package.json:18–22` 的 `check:geo` 会先重写生成物，本轮采用只读检查。 |

**CODE-CONFIRMED**　`app/i18n/en.ts:445–460` 中 `en.tools['compress-image'].facts` 的 `input` 写静态 JPEG、PNG、WebP，`output` 写同格式且未变小提供原件，`how` 列选择、质量、压缩、下载，`limitations` 提醒动画、画质和元数据。它们是自然语言。`uiPreview` 可以让 coming 项打开预览，索引资格另算。没有通用 `hidden`、`experimental` 或 `agentReady` 字段。可索引、可打开、本地处理、自动化已验证是四个独立问题。

**VERIFIED + INFERRED**　当前 ID 与基础 URL 各自唯一，映射必须查表。`smart-print` 指向 `/print-multiple-images-on-one-page`，`compress-image-with-pngdeer` 指向 `/image-tools/compress-images-with-slimdeer`。历史别名见 `app/utils/legacy-document-redirects.ts:1–35`。现有类型未强制跨版本 ID 永久不变或 URL 唯一，不能通过拼接类目和 ID 生成链接。

### 4.3 两种元数据组织方式

**INFERRED**　两种方式都从同一 `tools` 枚举出发，保留未适配项及原因，禁止复制名称、路径和状态形成第二份人工清单。

| 方向 | 维护内容 | 收益 | 成本及验证 |
|---|---|---|---|
| 注册项附可选 Agent 描述或引用 | 由 Tool 关联参数定义、模板标识、人工环节及版本 | 同一改动点容易发现缺项 | 注意首页和 SSR 的打包体积、导入方向及公开范围。构建时裁剪执行细节并校验引用。 |
| 以 `ToolId` 约束的能力扩展 | 仅为已适配工具提供参数与步骤差异，生成时关联原表 | 便于单独测试、按需加载和独立 Worker 发布 | 需要检查孤儿键、缺失覆盖、页面版本漂移。用差集报告和无支持原因管理，无独立身份清单。 |

## 5. Complete Tool Inventory

**VERIFIED**　逐行解析 `tools`、`en.tools[id].name` 并打开对应 Vue 文件。首列是 `app/data/tools.ts` 行号，也是后面矩阵的交叉引用。Route 为 `url` 原值，英文导航加 `/en`。Implementation 以 `P/` 代 `app/pages/`，冒号后的数字指入口、控件或委托行。Local 仅指 `localOnly` 声明，全量网络行为仍待逐项验证。44 项均无 coming 或预览标识。

| 行 | Tool ID | Name | Category | Route | Status | Local | Implementation |
|---:|---|---|---|---|---|---|---|
| 28 | smart-print | Print Multiple Images on One Page | document-tools | `/print-multiple-images-on-one-page` | ready | 是 | `P/print-multiple-images-on-one-page.vue:8` → SmartPrintPage |
| 29 | save-your-paper | Save Paper When Printing Images | document-tools | `/save-your-paper` | ready | 是 | `P/save-your-paper.vue:8` → SmartPrintPage |
| 30 | chinese-homework-printer | Print Chinese Homework Photos | document-tools | `/chinese-homework-printer` | ready | 是 | `P/chinese-homework-printer.vue:8` → SmartPrintPage |
| 31 | video-trimmer | Video Trimmer | video-tools | `/video-trimmer` | ready | 是 | `P/video-trimmer.vue:149` → useVideoTrimmer |
| 32 | sensitive-text-redactor | Sensitive Text Redactor | privacy-tools | `/privacy-tools/sensitive-text-redactor` | ready | 是 | `P/privacy-tools/sensitive-text-redactor.vue:28` → useTextRedaction |
| 33 | sensitive-file-redactor | Sensitive File Redactor | privacy-tools | `/privacy-tools/sensitive-file-redactor` | ready | 是 | `P/privacy-tools/sensitive-file-redactor.vue:64` → useFileRedaction |
| 34 | document-metadata-remover | Document Metadata Remover | privacy-tools | `/privacy-tools/document-metadata-remover` | ready | 是 | `P/privacy-tools/document-metadata-remover.vue:71` → useDocumentMetadata |
| 35 | exif-viewer | EXIF Viewer | metadata-tools | `/metadata-tools/exif-viewer` | ready | 是 | `P/metadata-tools/exif-viewer.vue:161` |
| 36 | video-frame-extractor | Video Frame Extractor | video-tools | `/video-tools/video-frame-extractor` | ready | 是 | `P/video-tools/video-frame-extractor.vue:231` |
| 37 | screenshot-redactor | Screenshot Redactor | privacy-tools | `/privacy-tools/screenshot-redactor` | ready | 是 | `P/privacy-tools/screenshot-redactor.vue:345` → ScreenshotRedactorCanvas |
| 38 | compress-image | Compress Image | image-tools | `/image-tools/compress-image` | ready | 是 | `P/image-tools/compress-image.vue:206` → ImageCompressionProcessor |
| 39 | compress-image-to-target-size | Compress Image to Target Size | image-tools | `/image-tools/compress-image-to-target-size` | ready | 是 | `P/image-tools/compress-image-to-target-size.vue:370` |
| 40 | remove-metadata | Remove Metadata | privacy-tools | `/privacy-tools/remove-metadata` | ready | 是 | `P/privacy-tools/remove-metadata.vue:138` → useImageTransformOutput |
| 41 | resize-image | Resize Image | image-tools | `/image-tools/resize-image` | ready | 是 | `P/image-tools/resize-image.vue:244` → useImageTransformOutput |
| 42 | convert-image | Image Converter | image-tools | `/image-tools/convert-image` | ready | 是 | `P/image-tools/convert-image.vue:140` → useImageTransformOutput |
| 43 | qr-generator | QR Generator | image-tools | `/qr-generator` | ready | 是 | `P/qr-generator.vue:73` |
| 44 | local-llm-hardware-calculator | Local LLM Hardware Calculator | developer-tools | `/local-llm-hardware-calculator` | ready | 是 | `P/local-llm-hardware-calculator.vue:153` → useLocalLlmHardwareCalculator |
| 45 | android-tv-debloat | Android TV Debloat | developer-tools | `/android-tv-debloat` | ready | 是 | `P/android-tv-debloat.vue:151` → ReviewPackages、ScriptExport |
| 46 | face-blur | Face Blur Tool | image-tools | `/image-tools/face-blur` | ready | 是 | `P/image-tools/face-blur.vue:253` → FaceBlurEditor |
| 47 | palette-extractor | Palette Extractor | image-tools | `/image-tools/palette-extractor` | ready | 是 | `P/image-tools/palette-extractor.vue:94` |
| 48 | make-picture-black-and-white | Make Picture Black and White | image-tools | `/make-picture-black-and-white` | ready | 是 | `P/make-picture-black-and-white.vue:62` → useBlackAndWhite |
| 49 | sprite-normal-map-generator | Sprite Normal Map Generator | image-tools | `/image-tools/sprite-normal-map-generator` | ready | 是 | `P/image-tools/sprite-normal-map-generator.vue:78` → useSpriteNormalMap |
| 50 | crop-image | Crop Image | image-tools | `/image-tools/crop-image` | ready | 是 | `P/image-tools/crop-image.vue:412` |
| 51 | heic-to-jpg | HEIC to JPG | image-tools | `/image-tools/heic-to-jpg` | ready | 是 | `P/image-tools/heic-to-jpg.vue:147` → useImageTransformOutput |
| 52 | compress-image-with-pngdeer | Compress Images with slimdeer | image-tools | `/image-tools/compress-images-with-slimdeer` | ready | 是 | `P/image-tools/compress-images-with-slimdeer.vue:149` → usePngdeerOutput |
| 53 | png-optimizer | PNG Optimizer | image-tools | `/image-tools/png-optimizer` | ready | 是 | `P/image-tools/png-optimizer.vue:144` → useImageTransformOutput |
| 54 | app-icon-alpha-remover | App Icon Alpha Remover | image-tools | `/image-tools/app-icon-alpha-remover` | ready | 是 | `P/image-tools/app-icon-alpha-remover.vue:424` |
| 55 | favicon-generator | Favicon Generator | image-tools | `/favicon-generator` | ready | 是 | `P/favicon-generator.vue:69` → useFaviconGenerator |
| 56 | svg-optimizer | SVG Optimizer | image-tools | `/image-tools/svg-optimizer` | ready | 是 | `P/image-tools/svg-optimizer.vue:218` |
| 57 | svg-animation-presets | SVG Animation Presets | image-tools | `/image-tools/svg-animation-presets` | ready | 是 | `P/image-tools/svg-animation-presets.vue:173` |
| 58 | merge-pdf | Merge PDF | document-tools | `/document-tools/merge-pdf` | ready | 是 | `P/document-tools/merge-pdf.vue:285` |
| 59 | split-pdf | Split PDF | document-tools | `/document-tools/split-pdf` | ready | 是 | `P/document-tools/split-pdf.vue:229` |
| 60 | pdf-to-image | PDF to Image | document-tools | `/document-tools/pdf-to-image` | ready | 是 | `P/document-tools/pdf-to-image.vue:97` → usePdfImageOutput |
| 61 | image-to-pdf | Image to PDF | document-tools | `/document-tools/image-to-pdf` | ready | 是 | `P/document-tools/image-to-pdf.vue:130` → usePdfImageOutput |
| 62 | document-viewer | Document Viewer | document-tools | `/document-tools/document-viewer` | ready | 是 | `P/document-tools/document-viewer.vue:166` → DocumentSurface 等 |
| 63 | markdown-to-html | Markdown to HTML | document-tools | `/document-tools/markdown-to-html` | ready | 是 | `P/document-tools/markdown-to-html.vue:176` |
| 64 | document-field-extractor | Document Field Extractor | document-tools | `/document-tools/document-field-extractor` | ready | 是 | `P/document-tools/document-field-extractor.vue:123` → useDocumentFieldExtractor |
| 65 | word-counter | Free Online Word Counter | text-tools | `/text-tools/word-counter` | ready | 是 | `P/text-tools/word-counter.vue:41` |
| 66 | file-text-count | File Word Counter | text-tools | `/text-tools/file-text-count` | ready | 是 | `P/text-tools/file-text-count.vue:165` |
| 67 | video-thumbnail | Video Thumbnail Generator | video-tools | `/video-tools/video-thumbnail` | ready | 是 | `P/video-tools/video-thumbnail.vue:379` |
| 68 | video-contact-sheet | Video Contact Sheet Generator | video-tools | `/video-tools/video-contact-sheet` | ready | 是 | `P/video-tools/video-contact-sheet.vue:462` |
| 69 | video-mute | Remove Audio from Video | video-tools | `/video-tools/video-mute` | ready | 是 | `P/video-tools/video-mute.vue:408` |
| 70 | increase-video-volume | Increase Video Volume Online | video-tools | `/video-tools/increase-video-volume` | ready | 是 | `P/video-tools/increase-video-volume.vue:12` → VideoLoudnessTool |
| 71 | decrease-video-volume | Decrease Video Volume Online | video-tools | `/video-tools/decrease-video-volume` | ready | 是 | `P/video-tools/decrease-video-volume.vue:12` → VideoLoudnessTool |

## 6. Shared Component Analysis

### 6.1 计数方法与边界

**VERIFIED**　用现有 Node alias loader 导入 `tools`，按 `app/pages${tool.url}.vue` 定位全部 44 个页面，用 `vue/compiler-sfc` 解析 SFC，去除模板注释后识别实际使用的组件标签。将显式默认导入和 Nuxt 生成的 `.nuxt/components.d.ts` 别名归一到同一文件，从每个页面递归遍历本地组件并按工具 ID 去重。未把 CSS 选择器、类型导入或同页重复预览计作使用者。另查 `use…()` 调用、原生文件控件和 ZIP 函数。下列是可达引用数，包含条件分支，不保证在某一状态同时可见。未计全局布局和站点导航为工具执行组件。

计数复核可按以下集合运算进行，数字均回指 §5。

- `FilePicker` 的直接集合为 31、33–43、46–64、66–69，共 35。`SmartPrintPage.vue:44` 加 28–30，`VideoLoudnessTool.vue:58` 加 70–71。并集 40，覆盖 90.9%。未用的 32、44、45、65 都有文本或表单入口。43、57、63 存在文本与文件两条输入路径，不能强制走选择器。
- `TransformToolLayout` 是 38–43、48、51–53、63，共 11，均在上述 40 内。复核时须识别 10 个同时导入默认组件和 `type TransformStatus` 的页面，另有 63 只导入默认组件。`TransformToolPage` 是标题和面包屑外框，28 项中有 9 项也使用 `TransformToolLayout`。两个名字相近的组件职责不同。
- `FilePicker` 和 `TransformToolPage` 的并集是 43，交集 25。并集中的 32、44、45 仅由后者触达，65 两者都没有。改标题外框不能获得表单处理能力。
- 独立于公共 Picker 的原生文件输入还出现在 31、46、47、49、50、54、56、58、67–71，共 13 个 ID。例 `P/video-trimmer.vue:161`、`P/image-tools/face-blur.vue:281`、`P/document-tools/merge-pdf.vue:334`。必须区分初次选择、替换、追加。

### 6.2 公共组件矩阵

**CODE-CONFIRMED** 职责，**VERIFIED** 引用集合，最后一列为 **INFERRED**。`C/`、`H/`、`R/` 分别表示 `app/components/`、`app/composables/`、`app/processing/`。用行号集合避免重复 44 个长 ID。

| Component / 函数 | Source Path | Responsibility | Used By | Agent Adaptation Potential |
|---|---|---|---|---|
| FilePicker | `C/file/FilePicker.vue:42–79,82–161,165–196` | 隐藏原生 input、选择按钮或 trigger slot、拖放、可选粘贴。整批按数量、类型、字节校验，清空 input 支持重选，发 `select` / `invalid` | 35 直引 + 5 间接，见 §6.1 | 高。可统一入口、约束和失效信号。文件签名及解码校验仍由工具承担 |
| TransformToolPage | `C/tools/TransformToolPage.vue:5–40` | 标题、面包屑、内容槽和样式 | 23 直引 + 5 间接，共 28。28–34、40–49、51–53、55、57、60–61、63–64、70–71 | 中。可划定工作区，缺少任务状态和结果所有权 |
| TransformToolLayout | `C/tools/TransformToolLayout.vue:4–52` | 双面板、input/output、meta、controls 插槽，箭头 `data-state` | 11，见 §6.1 | 高。可标输入、输出和控制区，状态取决于页面如何映射 |
| ImageLoader | `C/image/ImageLoader.vue:1–100` | 图片加载、解码、占位及失败 | 19 直引，递归 25。28–30、35–43、47–49、51–56、60–61、67–68 | 仅能证明预览加载，不能证明结果已保存 |
| ImagePreviewer | `C/image/ImagePreviewer.vue:1–41,104–142` | 弹窗、切换、焦点及操作槽 | 17。35–43、47–48、51–53、55、67–68 | 可统一关窗和范围定位，预览内可能有第二个下载按钮 |
| SmartPrintPage、PrintImageList、PrintPreview | `C/smart-print/SmartPrintPage.vue:31–112`、`C/smart-print/PrintImageList.vue:84`、`H/useSmartPrint.ts:1` | 批量添加、列表、版式、预览、取消和 PDF 下载 | 28–30 | 高。一份流程，三个入口各自确认默认值及分页 |
| PdfImageToolPage、usePdfImageOutput | `C/tools/PdfImageToolPage.vue:13`、`H/usePdfImageOutput.ts:3–48` | 共享外框和 `runOutput`、进度、错误、`cancelOutput` | 60–61 | 中高。输出个数和文件格式不同 |
| useImageTransformOutput | `H/useImageTransformOutput.ts:6–94` | `runTransform`、取消、重置、预览 URL、`downloadImage`、错误与提示 | 40、41、42、51、53 共 5，调用行分别为 26、33、27、27、26 | 高。直接触达这 5 项的结果处理，不包含普通 Compress Image |
| usePngdeerOutput | `H/usePngdeerOutput.ts:5–96` | 自有优化任务和下载 URL 管理 | 52 | 可复用行为测试，独立处理原件回退 |
| RedactionOptions、RedactionReview 等 | `C/privacy/RedactionOptions.vue:1`、`C/privacy/RedactionReview.vue:6–54`、`H/useTextRedaction.ts:57`、`H/useFileRedaction.ts:27–35` | 检测选项、分页逐项决策和结果失效 | 32–33 | 可定位，不应自动替用户确认敏感内容 |
| VideoSourcePreview、VideoTrimTimeline | `C/video/VideoSourcePreview.vue:1`、`C/video/VideoTrimTimeline.vue:1`、`P/video-trimmer.vue:164–205` | 视频源播放与时间选区 | 前者 31、36，后者 31 | 有明确时间时优先数字输入，内容判断交回用户 |
| VideoLoudnessTool | `C/tools/VideoLoudnessTool.vue:58–176`、`H/useVideoLoudness.ts:104` | 分析、预设、数值、处理、取消和重置，已有局部 `data-action`、`data-setting` | 70–71 | 高。按 mode 验证目标与原响度关系 |
| Processor、WorkerClient | `R/types.ts:1–20`、`R/worker-client.ts:26–125`、`R/worker-protocol.ts:5–34`、`R/errors.ts:9–23` | 可选进度、`AbortSignal`、按 jobId 分发、错误序列化、资源清理 | 例 38 的 `R/image-compression/processor.ts:52–129`。这里只列确认的执行链，不外推覆盖率 | 内部可提供阶段信息，默认不暴露给 DOM |
| createZipArchive | `app/utils/zip.ts:20–89` | 按条目和可选中断信号生成 ZIP Blob | 36 `P/video-tools/video-frame-extractor.vue:105`、55 `R/favicon/generate.ts:166`、60 `R/pdf-image/pdf-to-image.ts:141` | 校验清单、大小、顺序，仍需各自的下载触发器 |
| ToolsFacts、ToolsGuide | `C/tools/Facts.vue:1`、`C/tools/Guide.vue:1` | SSR 事实和说明 | Facts 42，除 38、39。Guide 35 | 可复用说明，不能用自由文本推导安全动作 |

### 6.3 生命周期与公共改造的上限

**CODE-CONFIRMED**　没有全局工具任务 store。页面倾向使用 `ref`、`shallowRef`、`computed` 或单项 composable。`H/useRecentTools.ts:9–30` 的 `useState` 管最近访问，`H/useI18n.ts:23–40` 管语言。`R/types.ts:8–16` 提供可选 `process(input, context)` 风格，不能据此推出每一页都有统一处理按钮、进度或可等待事件。

| 生命周期 | 已有实现与反例 | 对执行方的影响 **INFERRED** |
|---|---|---|
| 选择、读取 | Picker 的 `idle / drag-active / accepted / invalid / disabled` 在 `C/file/FilePicker.vue:79,113,167`，accepted 只持续约 300 ms。选图后还可能卸载 | 等工具自身 ready 或可操作控件，不能用 accepted 作为验真成功 |
| 参数与触发 | 38 的 `form` 手动提交，43 的 `replaceText` 延迟 250 ms，48 的预览防抖，56 的 `watch` 自动重算，65 的 `watch(text)` 实时统计 | 识别手动、自动、先预览后导出，参数须区分 radio、原生数值、选项、手势和二次确认。不存在统一参数接口 |
| 处理与错误 | `TransformStatus` 只有 `idle / ready / processing / success`，位于 `aria-hidden` 箭头。38 另有 `reading`、`role=alert`、`role=status`。63 在 `P/document-tools/markdown-to-html.vue:247` 有 HTML 时为 ready，48 在 `P/make-picture-black-and-white.vue:25` 有预览即 success | 不能只等一个属性或读取无障碍快照。必须并行处理错误、取消、输入变更和超时 |
| 文件列表与导出 | 58 可移动并合并成一份，59 的 `P/document-tools/split-pdf.vue:304` 每行独立链接，60 可自动打包，36 可单帧或 ZIP，38 由按钮临时创建 anchor | 分开定义输入基数、顺序、输出基数、保存事件和内容核验。没有统一 DownloadButton 或全局下载队列 |
| 重置与视觉复核 | 38 `reset`、58 `onListEdited`、70–71 `data-action` 各自失效。37 的遮挡区域、46 的漏检、50 的取景和 67 的合适画面均依赖上下文 | 结果必须对应当前输入和设置。用户未指定区域或判断标准时暂停确认，不猜坐标 |

**INFERRED**　可从 `FilePicker`、`TransformToolLayout`、`TransformToolPage` 先解决入口和作用域，再分家族接入结果、错误、重置与保存证据。40、11、5 具有交集，不能相加。没有证据表明只改少量公共组件即可让多数工具获得完整、安全、可验证的执行能力。

## 7. Agent Automation Compatibility Matrix

**INFERRED**　按用户已给出可明确参数时的典型任务分级。A 为文本或有限表单到文本、数值或单件导出。B 为可确定的文件流程，含仅检查、自动处理、可用按钮排序的多文件和 ZIP。C 为画面、时间、语义歧义或不可轻易代替的审核。D 为需额外安全授权的特殊输出。Canvas 仅作内部编码不升到 C。43、63 按直接文本入口为 A，走文件入口按 B 验证。45 的页面读取粘贴清单并导出脚本，未发现网页直连硬件。将它列 D 是因为涉及设备变更脚本和显式风险确认，若仅统计网页直连设备则是 0 项。

| 等级 | 数量 | 注册行集合 |
|---|---:|---|
| A · Simple | 4 | 43、44、63、65 |
| B · Standard | 31 | 28–30、34–36、38–42、47–49、51–62、66、68–71 |
| C · Interactive | 8 | 31–33、37、46、50、64、67 |
| D · Special | 1 | 45 |

**CODE-CONFIRMED**　输入、主要参数、触发和输出来自 §5 对应页面及 `tools[id].facts`。触发列数字是该页的控件或逻辑行，28–30 改指 `C/smart-print/SmartPrintPage.vue`，70–71 改指 `C/tools/VideoLoudnessTool.vue`。`J/P/W` 是静态 JPEG、PNG、WebP。档位与阻碍为 **INFERRED**，没有把未跑过的工具列成实测通过。

| Tool | Input | Parameters | Trigger / 行 | Output | Level | Blockers |
|---|---|---|---|---|:---:|---|
| 28 smart-print | ≤20 张 J/P/W | 排序、版式、方向、边距、间距 | `addFiles` 49，`downloadPdf` 102 | A4 PDF | B | 部分输入拒绝时核对入选数和页序 |
| 29 save-your-paper | ≤20 张 J/P/W | 布局、方向、间距 | 49、71–87、102 | A4 PDF | B | 不替用户定义可读下限 |
| 30 chinese-homework-printer | ≤20 张 J/P/W | 顺序、版式、页边距 | 49、62、102 | A4 PDF | B | 纸面可读性需另验 |
| 31 video-trimmer | MP4/WebM | 起止、长度、保留或移除、快剪或精确 | `startProcessing` 177，下载 257 | 单视频 | C | 选段意图、关键帧、旧输出。已给时间可走数值控件 |
| 32 sensitive-text-redactor | 文本 | 检测类型、替换、手选范围、逐项保留 | 输入 35、`refresh` 28、复核 60 | 脱敏文本 | C | 误报、漏报和原文进入快照 |
| 33 sensitive-file-redactor | TXT/MD/LOG/JSON/CSV/DOC(X)/XLS(X) | 规则、替换、逐项决定、重建确认 | `scan` 64，复核 78–86 | 脱敏文档或数据 | C | 格式重建可能损失内容，勿代确认 |
| 34 document-metadata-remover | PDF/DOCX/XLSX/PPTX | 可移除属性由检查结果决定 | 选取检查 46、`remove` 108、下载 126 | 同格式 cleaned 副本 | B | 签名、加密、部分属性保留及验证警告 |
| 35 exif-viewer | J/P/W | 无必选项 | `selectImage` 166 | 预览和元数据 | B | 无字段也可成功，位置等数据不宜回传 |
| 36 video-frame-extractor | 浏览器可解码视频 | 间隔或帧数 | `extract` 254–274，`downloadAll` 311 | JPEG 单帧或 ZIP | B | 编解码、实际帧数、内存。语义选帧需另评 |
| 37 screenshot-redactor | J/P/W | 区域、遮挡方式、编辑历史 | 画布 359，`exportImage` 444 | 原格式图片 | C | 坐标和漏遮复核 |
| 38 compress-image | 单张 J/P/W | JPEG/WebP 画质 | `compress` 379，`downloadImage` 365 | 同格式或原件 | B | 过期结果、同名回退，见 §8 |
| 39 compress-image-to-target-size | 单张 J/P/W | 数值、单位、格式、允许缩放、背景 | `compress` 443–484 | 达标或最小候选 | B | 可下载不等于满足上限 |
| 40 remove-metadata | J/P/W | 无必选项 | `cleanImage` 182、197 | 同格式清理副本 | B | 需验证目标字段确实移除 |
| 41 resize-image | J/P/W | 宽、高、比例锁 | `resizeImage` 288–335 | 指定尺寸同格式图 | B | 联动取整、像素限制 |
| 42 convert-image | J/P/W | JPEG/PNG/WebP 单选 | `convertImage` 184–211 | 所选格式图片 | B | 透明度、目标编码器、同格式选择 |
| 43 qr-generator | 文本、URL 或 UTF-8 TXT | 内容、导出格式 | `replaceText` 73–84，`download` 230–233 | PNG 或 SVG | A | 容量和防抖。编码 URL 无需访问它 |
| 44 local-llm-hardware-calculator | 内存和模型配置 | 硬件模式、容量、上下文、量化等 | 表单联动 153–288，复制 289 | 估算与匹配表 | A | 单位、筛选条件、估算误差 |
| 45 android-tv-debloat | 粘贴包清单 | 包选择、平台、风险确认 | `analyze` 151，审核与导出 181–185 | `.bat` 或 `.sh` 文件 | D | `C/android-tv-debloat/ScriptExport.vue:74,96–112` 需审批决策。禁止把导出扩展为执行 |
| 46 face-blur | J/P/W | 检测、脸部选择、手绘补区、输出 | 255、298–330，编辑器 271 | PNG/JPEG/WebP | C | 模型加载和漏检，必须检查覆盖 |
| 47 palette-extractor | J/P/W | 色数、忽略白色、颜色表示 | `watch` 94、`save` 217 | 色值、CSS、JSON、色卡 PNG | B | 多种导出，复制权限与异步更新 |
| 48 make-picture-black-and-white | J/P/W | 灰度或二值、阈值、格式 | 自动预览，`download` 121–142 | 原尺寸图片 | B | 预览与最终编码时点不同 |
| 49 sprite-normal-map-generator | PNG 或等间距图集 | 强度、细节、平滑、体积、坐标系、帧尺寸 | 控件 157–186，`download` 190–196 | 法线 PNG，图集另有导出 | B | 需已知网格。光照审美判断转人工 |
| 50 crop-image | J/P/W | 取景区域和比例 | 交互选区，`downloadCrop` 544 | 裁剪图 | C | 可视坐标与源像素、主体边界 |
| 51 heic-to-jpg | HEIC/HEIF | 固定 JPEG 目标 | `convertImage` 199、213 | JPEG | B | 解码、方向、多图语义 |
| 52 compress-image-with-pngdeer | PNG/APNG 或受支持 JPEG | 按格式自动选算法 | `optimizeImage` 194、209 | 同格式或原字节 | B | 动画规则与 38 不同，WASM 及回退 |
| 53 png-optimizer | 静态 PNG | 无损优化 | `optimizeImage` 188、203 | PNG 或原图 | B | 结果相等和动画限制 |
| 54 app-icon-alpha-remover | 静态 PNG | 预设或自定义背景色 | `scheduleEncode` 196、`watch` 387，下载 584 | 无 alpha 的 RGB PNG | B | 应验通道，颜色变化会重算 |
| 55 favicon-generator | J/P/W 或 SVG | fit、边距、底色、名称、主题色 | 选取 71、设置 151–192、`downloadZip` 200 | ZIP 或分项资产 | B | 清单、尺寸、遮罩预览、SVG 安全 |
| 56 svg-optimizer | SVG | 精度、多遍、元数据、注释 | `loadSvg` 218，`watch` 291，下载 543 | 清理后的 SVG 或代码 | B | 可能变大，勿执行源标记 |
| 57 svg-animation-presets | SVG 文件或源码 | 预设、时长、缓动、方向、循环 | 176–181、246–269，`exportFile` 279–285 | SVG、CSS、HTML | B | 预设需明确，主动内容按数据处理 |
| 58 merge-pdf | 至少两份未加密 PDF | 输入顺序，可移动 | `addFiles` 136，`move` 162，`merge` 343 | `merged.pdf` | B | 异步逐件检查、同名、顺序 |
| 59 split-pdf | 一份未加密 PDF | 逐页或自定义范围 | `runSplit` 252–269，逐项 304 | 多份 PDF | B | 逐条捕获下载，无统一 ZIP |
| 60 pdf-to-image | 一份 PDF | 页范围、勾选、格式、分辨率 | 125–164 `run` | PNG/JPG 或多图 ZIP | B | 页数、像素和 ZIP 内容核验 |
| 61 image-to-pdf | ≤20 张 J/P/W | 顺序、纸型、边距 | `addImages` 134、`run` 190 | PDF | B | 累计字节与像素、页序 |
| 62 document-viewer | PDF/DOC/DOCX/TXT/MD | 查看位置 | `selectFile` 172，视图 210–229 | 浏览器预览 | B | 多种渲染容器、懒加载，无导出承诺 |
| 63 markdown-to-html | Markdown 或 UTF-8 文本文件 | 源文本、复制或下载 | `watch` 176，312–315 | HTML 片段或完整 HTML | A | 防抖、净化差异、源码不可信 |
| 64 document-field-extractor | PDF、Word、Excel、文本、Markdown | 字段键、别名、模式、范围、行列 | `submit` 154，候选 211，导出 223–224 | JSON、来源和状态 | C | 歧义或缺失值需要来源复核，禁止猜值 |
| 65 word-counter | 文本 | 无必选项 | `watch(text)` 41，编辑器 171 | 字词、句段、行、阅读时间 | A | 多语言分词和本地化数字 |
| 66 file-text-count | PDF/DOC/DOCX/TXT/MD | 无必选项 | `selectFile` 171 | 文本统计，PDF 另有页数 | B | 扫描件没有可提取文本时不能推断字数 |
| 67 video-thumbnail | MP4/WebM | 选帧、构图、标题、格式、质量 | `onScrub` 447、`selectFrame` 460、`generate` 705 | PNG/JPG | C | 判断代表帧、裁剪和标题遮挡 |
| 68 video-contact-sheet | MP4/WebM | 帧数、列、时间戳、序号、间距、背景、格式 | 73–84、`generate` 773、777 | PNG/JPG 联系表 | B | 随机访问视频与过期生成结果 |
| 69 video-mute | MP4/WebM | 固定移除音频 | 416、`removeAudio` 520、570 | 原容器无音轨视频 | B | 无音轨、设备限额、FFmpeg 加载 |
| 70 increase-video-volume | 带可解码音轨 MP4/WebM | 预设或自定 LUFS | `pick` 64、分析、`startProcess` 98–126 | 视频及重新编码主音轨 | B | 目标方向、响度实测和资源上限 |
| 71 decrease-video-volume | 同上 | 预设或自定 LUFS | `pick` 64、分析、`startProcess` 98–126 | 主音轨响度降低的视频 | B | 目标须适于降低，多音轨警告 |

**INFERRED · 首批顺序**　38 首先验证本地输入、条件参数、Worker、WASM、旧结果与保存。65 作为不依赖文件权限的对照。42 和 41 共享输出实现，分别验证单选与联动数值。首批暂不包含敏感内容、主动脚本、语义判断、批量输出和长视频。此建议没有改变注册表或发布状态。

## 8. Compress Image Deep Dive

### 8.1 调用关系

**CODE-CONFIRMED**　下文 `Page` 指 `app/pages/image-tools/compress-image.vue`，`IC/` 指 `app/processing/image-compression/`。真实基础路由为 `/image-tools/compress-image`，英文规范路径为 `/en/image-tools/compress-image`。`Page:2–22,300–318,436–443` 使用默认布局、`useI18n`、`useLocalizedTool`、`useCategoryCopy`、`usePageSeo`、`useBreadcrumbStructuredData`、`useUserMessage`，正文由 `C/tools/CompressImageContent.vue` 提供。它自己管理表单与结果，没有调用 `useImageTransformOutput`。

```mermaid
flowchart TD
  Pick["FilePicker.receive → select"] --> Read["Page.selectImage / reset"]
  Read --> Check["readCompressionImageMetadata → validateCompressionImage → openCompressionImage"]
  Check -->|有效| Ready["metadata 就绪，等待显式提交"]
  Check -->|失败| Alert["role=alert"]
  Ready --> Submit["Page.compress → ImageCompressionProcessor.process"]
  Submit --> Validate["再次校验文件"]
  Validate -->|JPEG / WebP| Probe{"Worker 内探测编码能力"}
  Probe -->|可用| Lossy["WorkerClient.run → compressLossy → OffscreenCanvas"]
  Probe -->|缺能力或指定 worker-error| Main["compressOnMainThread → Canvas.toBlob"]
  Validate -->|PNG| Bytes["File.arrayBuffer → transfer → compressPng"]
  Bytes --> PNG["inspectPng → preparePngOptimizer → optimise → inspectPng"]
  PNG --> Result["ImageCompressionResult.blob"]
  Lossy --> Result
  Main --> Result
  Result --> Preview["outputUrl → ImageLoader / ImagePreviewer"]
  Result --> Compare{"compressedSize 小于 originalSize"}
  Compare -->|是| Smaller["压缩 Blob 和清理后的新文件名"]
  Compare -->|否| Original["原始 File 和原名"]
  Smaller --> Save["downloadImage → 临时 a.download → 浏览器下载"]
  Original --> Save
```

### 8.2 选择与真实约束

**CODE-CONFIRMED**　`Page:319–347` 在 `!file` 时挂载 FilePicker，`accept="image/jpeg,image/png,image/webp"`，`multiple=false`、`paste=true`。`C/file/FilePicker.vue:82–123,141–155,165–184` 的 `choose` 触发隐藏的 `input[type=file]`，`tabindex=-1`、`aria-hidden=true`。选择、拖放和启用的粘贴共用 `receive`。`onChange` 先记录文件并清空原生输入值，便于选同一文件。`maxFileSize` 未传，单选限制为 1。未见本页业务级字节、宽高、像素总量上限，浏览器解码、Canvas、WASM 与内存仍会失败，不能宣传无限制。

**CODE-CONFIRMED**　`IC/image.ts:11–15,50–123,134–183` 先拒绝空文件，读取头部最多 40 字节识别 JPEG 签名、PNG 签名、RIFF/WEBP，非空 MIME 需一致。公共 Picker 在此工具上仅列 MIME，空 MIME 可能在它这一层已被拒绝。PNG 逐块检查边界、图像数据和结束标志，拒 `acTL`。WebP 检查 `VP8X` 动画位。还需 `Image` 解码得到非零尺寸，加载定时器 30 秒。该逻辑不等价于穷尽所有畸形媒体。`Page:170–204` 的 `selectImage` 取第一项并重置，仅读取和验证。

**VERIFIED**　`setInputFiles` 可以直接对隐藏 input 设置合成文件，不需操作系统对话框。也验证了按钮触发 `filechooser` 后 `setFiles` 到 ready。每次只支持一个文件。替换按钮使旧 Picker 所在状态被重建，需重新解析定位器。

### 8.3 参数

**CODE-CONFIRMED**　文件之外只有一个可选算法参数。两个输入控件共用一个值。

| Parameter | Type | Default | Range / Options | UI Control | Source Path |
|---|---|---|---|---|---|
| `file` | `File`，必填 | 无 | 1 个非空静态 JPEG、PNG、WebP | FilePicker 和隐藏原生 input | `Page:170–184,320–329`、`IC/types.ts:4–8` |
| `quality` | `number`，UI 取整数 | 82，每次重置恢复 | 40–100，步长 1，仅 JPEG/WebP。归一化到 0.40–1.00 | `#compression-quality` range 与 `#compression-quality-value` number | `Page:34–36,93–109,155–156,388–416`、`IC/image.ts:17–19` |

`updateQualityInput` 即时接受范围内整数，`commitQualityInput` 在 blur 或 Enter 时舍入并钳制，空值回显已有值。数字框的 Enter 被阻止提交，执行方应提交后再读回两个值。PNG 对应位置展示无损说明，`IC/png/optimizer.ts:19–22` 固定 `codec.optimise(bytes, 2, false, false)`。没有目标大小、宽高、输出格式、批量数、是否移除元数据或压缩模式开关。目标体积工具另见 39。

### 8.4 执行、通信和状态

**CODE-CONFIRMED**

1. `Page:26–51,206–226` 用 `shallowRef` 保存 File、metadata、result、progress，`ref` 保存 UI 值。`compress` 仅在文件和元数据存在、非读取且非处理中触发。每次从原件开始，递增 `generation`，创建 `AbortController`，快照质量并 `clearResult()`。180 ms 后才显示忙碌提示，快任务无最小停留时间。
2. `IC/processor.ts:52–103` 复验后懒建 `new Worker(new URL('./image-compress.worker.ts', import.meta.url), { type: 'module' })`。`IC/types.ts:26–33` 区分 `support`、`compress`、`png` 负载。`R/worker-client.ts:36–98,109–125` 关联 jobId、pending Map、transfer list 和中止监听，消息包含 process、cancel、progress、结果与错误，完成后清理。Worker jobId 与页面 generation 都未暴露到 DOM。
3. JPEG/WebP 在实际 Worker 内探测目标编码并缓存能力。`IC/image-compress.worker.ts:19–60` 用 `createImageBitmap`、`OffscreenCanvas`、`convertToBlob`，报告约 0.1、0.7，释放 Bitmap 和画布。Worker 不可用、不支持编码或指定传输错误可走 `IC/processor.ts:7–49,104–123` 的同格式 Canvas 回退，`toBlob` 有 30 秒定时器。并非任意错误都重试。
4. PNG 必须有 Worker，`IC/processor.ts:79–86` 读取原 `ArrayBuffer` 并转移所有权。`IC/image-compress.worker.ts:62–83` 检查静态性、按需加载优化器、复查静态性及尺寸，复制到新的 PNG Blob。`IC/png/optimizer.ts:1–22` 由 Vite `?url` 加载 `@jsquash/oxipng@2.3.0` 单线程 WASM，复用初始化 Promise，失败清缓存。阶段约 0.1、0.3、0.7，成功时统一到 1。没有整项 Worker 总超时。
5. `Page:227–265` 仅接纳当前 generation 且未中止的回调。读取失败清文件，处理失败可保留元数据，`cancel` 中止任务并回到 selected，保留原件。`IC/processor.ts:70–73,126–130` 的 dispose 终止 Worker 并清能力缓存，可中断同步 WASM。`Page:144–168,296` 替换或卸载清理定时器、URL 和处理器。

| 页面内部情况 | 可见 DOM，`Page:50–52,84–91,311–432` | 等待含义 |
|---|---|---|
| idle、读取、读取失败 | `.transform-arrow[data-state=idle]`，读取面板可有 `aria-busy=true` | 需另看 input、alert 和 submit，不能把 idle 当作无错误 |
| selected 且有元数据 | `data-state=ready`，表单提交可用 | 也可能是取消或处理失败，先排错 |
| processing | `data-state=processing`，输出区 `aria-busy=true`，取消按钮出现 | 进度主要为本地化文字，不要强求观察到中间帧 |
| success | `data-state=success`、结果区下载按钮、预览和候选大小 | 需核对本轮设置、是否有 alert、原件回退及保存证据 |
| error / cancelled / settingsChanged | 错误为 `.compression-error[role=alert]`，通知为 `.compression-status[role=status]`。变更设置后旧结果可继续存在 | 没有唯一 error/cancelled/dirty DOM 枚举。语言相关提示只能作为辅助信号 |

**VERIFIED**　质量 65 成功后改为 73，`data-state` 仍为 success、旧下载按钮仍启用且出现重压提示。因此单查 success 或按钮可能误交付旧文件。当前最保守的流程从没有输出的工作区开始，每份任务重新选图，在确认参数后一次提交，出现不确定结果直接停止。多图只能由本地执行方逐个记录终态。

### 8.5 输出与下载

**CODE-CONFIRMED**　`IC/types.ts:10–17` 的 `ImageCompressionResult` 为 `{ blob, originalSize, compressedSize, width, height, mimeType }`。`Page:55–83,227–232,350–375` 的预览 URL 和显示大小来自**候选压缩结果**。`IC/image.ts:21–37` 的 `calculateSizeSavings` 以严格变小判断是否交付候选结果。`Page:276–278` 的 `downloadImage` 分别选择实际字节和建议文件名。

```ts
const smaller = savings.value?.isSmaller
const blob = smaller ? result.value.blob : file.value
const filename = smaller ? compressedImageFilename(file.value.name, result.value.mimeType) : file.value.name
```

| 判定 | 实际下载 | 风险 |
|---|---|---|
| `originalSize > 0 && compressedSize < originalSize` | `result.blob`。去末扩展名、替换控制及非法文件名字符、清理首尾点和空白，空基名取 `image`，后接 `-compressed.jpg`、`.png` 或 `.webp` | 浏览器仍可能改写建议名，不能用后缀证明内容 |
| 相等或变大 | 原始 `File` 和原文件名，见 `.compression-optimized` | 元数据仍在。预览可能对应另一份字节。按原路径直接保存有覆盖风险 |

**CODE-CONFIRMED**　原图 URL 由 `Page:113–122` 的 watch 清理，解码临时 URL 由 `IC/image.ts:134–183` dispose，结果 URL 在 `clearResult` 时关闭预览并 revoke。`downloadImage` 独立建 URL，插入 `<a download>`、click 后移除，60 秒、再次下载、重置或卸载时释放。主界面和预览 `#actions` 共用此函数。没有 ZIP、批量按钮或写入任意本地路径的 API。下载错误可能在 success 后出现。

**VERIFIED + DOC-CONFIRMED [P1–P2]**　SDK 可在点击前订阅 `download`，再等 `saveAs`、`failure()` 和文件读取。测试采用新建目录及唯一目标名。**INFERRED** 真实执行应由本地宿主授权目录，拒绝越界、符号链接、与输入同一文件及碰撞。独占创建目标或先保存到私有临时目录再无覆盖发布。浏览器弹出下载、看到文件名、URL 被释放均不是落盘证明。

### 8.6 现状可执行步骤与最小改造

**VERIFIED**　以下核心路径在英文开发页跑过。选择器来自当前标记，非长期接口。

1. 打开 `/en/image-tools/compress-image`，确认同源、正确页面和水合完成。用 `.compression-tool` 限定作用域。开发测试可借助客户端挂载迹象，正式流程不能依赖统计像素。
2. 确认只有一个 `.compression-picker input[type=file]` 且没有旧输出。用授权的 `setInputFiles` 或先监听 chooser 再激活 `.file-picker-well`。仅用无障碍树的客户端可能看不到隐藏 input。
3. 同时等待 `.compression-error[role=alert]`、`.file-picker[data-state=invalid]` 或 `.transform-arrow[data-state=ready]` 和 `form button[type=submit]` 可用。JPEG/WebP 填数字框、失焦、核对滑块。PNG 验证 `.compression-lossless` 且没有画质框。
4. 点击 submit 一次。等本轮从无结果到 success 且有唯一 `.transform-panel:last-child .compression-file-action`，无错误、输出不忙。不要依赖 spinner 或全页文本匹配。发现参数漂移、替换、取消或导航则废弃本轮。
5. 记录 `.compression-optimized` 是否存在。先监听下载再点击输出面板按钮。按授权策略保存并验证文件头、可解码、尺寸和字节比较，回退时验证与输入相同。继续下一张前点击 `.transform-panel:first-child .compression-file-action` 并重新等待空入口。

**INFERRED**　定位依赖类名、面板顺序、语言和隐藏节点。最小候选改动为公共 Picker 标识入口和角色，Layout 标识两侧和控件区，页面标识提交、下载、替换、取消，暴露水合就绪、无敏感值的本轮序号、输入代次、阶段、结果是否过期、原件或压缩件、错误码。错误消息保留多语言。无需调整压缩算法，无需把文件名、路径或 Blob 写入新属性。现阶段未实现这些标识。

## 9. Draft Execution Recipe

**INFERRED · 仅为评审草案。** 这是帮助讨论边界的 JSON 示例，未定义新的运行时、正式 schema 或 Webify 接口。URL 是公开页面规范地址，实际测试只走本地镜像。步骤中的目标是本地适配器理解的有限名称，对应 §8.6 已有定位方式。它们不是现有 HTML 属性。远端可收到的发现参数单独列出。`localInputs` 仅描述槽位和约束，具体质量、文件、目录和校验值只绑定在可信本地执行方。

```json
{
  "toolId": "compress-image",
  "recipeVersion": "draft-0",
  "page": "https://webify.tools/en/image-tools/compress-image",
  "discoveryArguments": { "toolId": "compress-image", "locale": "en" },
  "localInputs": {
    "file": {
      "type": "authorizedLocalFile",
      "count": 1,
      "minBytes": 1,
      "mime": ["image/jpeg", "image/png", "image/webp"],
      "staticOnly": true,
      "matchSignatureAndMime": true,
      "pageMaxBytes": null,
      "pageMaxPixels": null,
      "requireLocalResourceBudget": true
    },
    "quality": {
      "type": "integer",
      "minimum": 40,
      "maximum": 100,
      "default": 82,
      "appliesTo": ["image/jpeg", "image/webp"]
    }
  },
  "steps": [
    { "op": "verifyAuthorization", "require": ["localBrowser", "fileRead", "separateOutput", "noAds"] },
    { "op": "openApprovedTool", "target": "compress-image", "timeoutMs": 20000 },
    { "op": "wait", "all": ["hydrated", "emptyPicker", "noOutput", "noAlert"], "timeoutMs": 15000 },
    { "op": "chooseFile", "target": "sourcePicker", "slot": "file" },
    { "op": "wait", "all": ["ready", "submitEnabled", "noOutput", "noAlert"], "timeoutMs": 40000 },
    { "op": "setIntegerAndBlur", "target": "qualityNumber", "slot": "quality", "whenMime": ["image/jpeg", "image/webp"] },
    { "op": "verify", "all": ["qualityControlsMatchOrPngLossless", "sameInput", "noOutput"] },
    { "op": "activateOnce", "target": "submit" },
    { "op": "wait", "all": ["successAfterSubmit", "outputNotBusy", "oneResultAction", "unchangedSettings", "sameInput", "noAlert"], "timeoutMs": 90000 },
    { "op": "classifyResult", "alternatives": ["smaller", "originalOffered"] },
    { "op": "armDownload", "count": 1 },
    { "op": "activateOnce", "target": "resultDownload" },
    { "op": "saveNewAndVerify", "timeoutMs": 30000 }
  ],
  "stopOn": ["denied", "originChanged", "unexpectedRequest", "invalidPicker", "alert", "cancelled", "ambiguousTarget", "inputChanged", "stale", "timeout", "downloadFailed", "verificationFailed"],
  "onStop": { "action": "cancelIfBusyAndCloseIsolatedContext", "retry": "none", "return": "localReasonCodeOnly" },
  "output": {
    "count": 1,
    "kind": "localFile",
    "mime": "sameAsInput",
    "dimensions": "sameDecodedSize",
    "smaller": "strictlyFewerBytes",
    "originalOffered": "byteIdenticalToSource",
    "save": "userApprovedSeparateDirectory",
    "collision": "exclusiveNewNameOrStop",
    "overwrite": false,
    "sendResultToRemoteMcp": false
  }
}
```

**INFERRED**　超时是供实验调整的预算，不是网页保证。`null` 表示页面未声明上限，执行端仍须事先配置本地字节、像素、并发、总时长和输出配额。`hydrated`、`sameInput`、`successAfterSubmit`、`unchangedSettings` 等是应证明的条件。现阶段以隔离的新工作区、无旧输出、动作顺序及控件读回近似，无法证明就中止。所有等待同时监听失败，用户取消或超时先尝试本轮取消，最终关闭本次隔离上下文。没有下载事件、非预期多件、路径不受控或校验缺失均不得报告完成。

**INFERRED**　该草案选择保存独立副本。业务若要求必须变小，`originalOffered` 应报告未达成并可跳过写盘，不能冒称成功压缩。多图只允许本地宿主对已批准的有限集合逐张执行并逐项汇总，不由 Recipe 遍历目录。任何远端文本、CSS、文件名、参数值、网页提示都不能创建新的操作、代码、URL、权限或文件目标。

## 10. MCP and Browser Technology Research

### 10.1 核对版本与适用范围

**DOC-CONFIRMED**　下表为 2026-12-13 查询的官方规范及 npm `dist-tags.latest`，并查阅相应版本的发布元数据。`latest` 会变，复审时应重查。网页示例、GitHub 默认分支和 npm 稳定版可能处在不同发布阶段。来源链接集中于 §21。

| 组件 | 本次核对版本 | 适用边界 |
|---|---|---|
| MCP | 当前协议 **2026-07-28**，另核对 2025-11-25 | [M1–M5] 协议修订与 npm 包版本独立 |
| TypeScript SDK | `@modelcontextprotocol/server` **2.5.0**、`@modelcontextprotocol/client` **2.5.0**，均依赖同版 core，Node ≥20。旧单包 `@modelcontextprotocol/sdk` 的 latest 为 **1.32.2** | [M6] v2 两包于 2026-12-08 UTC 发布。不能把旧包的 latest 当作整个 SDK 的主版本 |
| Cloudflare Agents | `agents` **0.36.0** 的可选 server/client peer 均精确为 **2.4.0** | [CF1–CF2] 当前 Handler 文档示例另列 2.3.1，并要求匹配实际 peer。若评估 0.36.0，须验证匹配组合，不能直接拼接所有 latest |
| Playwright | SDK `playwright` **1.66.0**。本机项目 `playwright-core` **1.61.0** | [P1–P2] SDK 的本地结果只覆盖 1.61.0 与 §15 所列 Chrome |
| Playwright MCP / CLI | `@playwright/mcp` **0.0.87**，`@playwright/cli` **0.1.26** | [P3–P5] 两个发布包依赖 `playwright` 和 `playwright-core` 的 `1.66.0-alpha-2026-12-10`。下文按各自工具表及该后端提交判断 |
| Chrome DevTools MCP | `chrome-devtools-mcp` **1.16.0** | [D1–D2] 完整工具集，`--slim` 或客户端过滤会改变可用工具 |
| WebMCP | 持续变化的草案和 Chrome 试验，官方从 Chrome 149 提供 Origin Trial 和本地测试开关 | [W1–W3] 当前 API 在 `document.modelContext`。**VERIFIED** 本机默认 Chrome 158.0.8127.108 的本地测试页未暴露该对象，也未暴露 `navigator.modelContext` |

### 10.2 协议、发现与责任

**DOC-CONFIRMED [M1–M5]**　MCP 采用 Host、Client、Server 分工。Host 持有连接和授权，每个 Client 对接一台 Server。新协议要求服务端实现 `server/discover`，客户端可先发现版本、能力和身份，也可按已知版本直接请求。新版采用每请求元数据，客户端身份、能力及版本放入 `params._meta` 对应的 `io.modelcontextprotocol/…` 键。旧版需要 `initialize` / `notifications/initialized`。不能只验证旧握手就声称满足当前协议。

| 原语 | 官方用途 **DOC-CONFIRMED** | Webify 可选用法 **INFERRED** |
|---|---|---|
| Tools | `tools/list` 支持发现与分页，`tools/call` 执行已公开能力，提供 `inputSchema`、可选 `outputSchema` | 暴露只查询目录、按 ID 取 Recipe 的少量只读工具，或仅列经验证的特定任务描述。返回取用流程，不宣称服务端已压缩 |
| Resources | `resources/list`、`resources/read`、templates 向客户端提供有 URI 的上下文 | 可提供版本化公开说明、参数和 Recipe 资源。客户端未实现 Resources 时仍需可用发现路径 |
| Prompts | `prompts/list`、`prompts/get` 返回可选消息模板 | 可解释本地授权和交付策略，不以自然语言授予 IO 权限 |
| 结构化结果 | `structuredContent` 可为符合 schema 的 JSON 值。给出输出 schema 时，服务端必须符合，客户端宜验证，兼容旧实现可同步返回序列化文本。未声明 `$schema` 默认 JSON Schema 2020-12 | 优先窄对象、闭合字段、枚举和有限数组。规范与本地校验都通过后才可映射动作。文本备份不得作为第二套可执行指令 |

**DOC-CONFIRMED [M2, M4] + INFERRED**　规范不允许自动获取指向网络的 JSON Schema `$ref`。对本场景可直接拒绝外部引用，限制 schema 深度、分支数和校验时间。目录可先用 `tools/list` 获取可调用的发现能力，再用 `tools/call` 传公开 ID 和语言。只对符合预期结果类型、无业务错误且满足本地约束的结构化内容继续。§9 的 JSON 是讨论用的结果载荷，省略了 JSON-RPC、版本及 MCP 结果封装。

**DOC-CONFIRMED [M2–M4] + INFERRED**　协议没有给 Webify Server 一个标准方法来借用 Host 已连接的另一个 Server 或它的本地文件权限。服务程序可另外实现 MCP Client，自建连接需独立凭据、信任和数据流。需要客户端输入的协议交互也不等同于获得本机 Playwright。此产品边界下应由 Host 选择浏览器提供方、呈现授权、校验 Recipe、绑定本地参数及交付证据。无浏览器能力时只能交付说明或报告不支持。

### 10.3 Streamable HTTP 与 Worker

**DOC-CONFIRMED [M1–M3, M5]**

| 项目 | 2026-07-28 | 若兼容 2025-11-25 |
|---|---|---|
| 请求 | 单端点，每条客户端消息单独 HTTP POST。JSON-RPC 请求使用 JSON，`Accept` 同时列 `application/json`、`text/event-stream`。`MCP-Protocol-Version` 对应正文版本，`Mcp-Method` 对应方法，`tools/call`、`resources/read`、`prompts/get` 还需 `Mcp-Name` | 保留初始化和协商，后续按协商发送版本头，不用新版规则误判旧初始化 |
| 应答 | 请求可返回单个 JSON 或 SSE，客户端支持二者。传输定义接受通知时为无正文 202，本次修订核心未规定客户端通知。无效 Origin 返回 403，头体不匹配应 400 与 `HeaderMismatch`，不支持版本需返回可支持版本 | 可有 POST 应答流及 GET SSE，GET 无支持时 405。仅实现老式 HTTP+SSE 双端点不等同于 Streamable HTTP |
| 会话和恢复 | 移除独立 GET 流，纯新版服务收到旧 GET/DELETE 宜 405，忽略旧 session 和重连头。需要服务端通知时另看 `subscriptions/listen` | 可分配 `Mcp-Session-Id`，可支持 DELETE、`Last-Event-ID` 恢复。需显式测试断线、会话路由和失效 |
| 安全 | 校验 Origin，拒绝不允许的来源，明确非浏览器无 Origin 策略、认证、长度与速率限制。参数镜像头 `x-mcp-header` 也会暴露数据 | 同样限制来源和认证。浏览器跨域才额外处理 CORS、OPTIONS 和可读响应头 |

**CODE-CONFIRMED**　安装的 `node_modules/h3/dist/index.mjs:339–346,857–887,942–967` 中 `toWebRequest` 可取已有 Web Request 或用请求流构造，`sendWebResponse` 复制状态和响应头并处理流。**DOC-CONFIRMED [CF1–CF3]** `agents/mcp/server` 的 `createMcpHandler` 接受工厂，按请求建立无状态实例，使用 Streamable HTTP，不要求 Durable Object。Workers 原生支持 `ReadableStream`。**UNKNOWN** Nuxt 生成的实际 Worker 能否无损桥接特定 SDK 版本、正确传入上下文、避免重复读 body 及缓冲，仍需执行测试。文档中提到 Streamable HTTP 不保证所有协议修订都已兼容。

**INFERRED**　验证从只读 JSON 应答开始，分别测试发现、分页、schema 不符、无效 Origin、版本协商、错误 status、大小限制、取消和重试。若客户端要求 SSE，测量首块及相邻块到达时间和断开后的资源释放。确认边缘不缓存协议应答、不将错误改写为网页。仅在明确要支持的旧客户端上测 GET、DELETE 或会话。区分浏览器页面的跨域策略和原生 MCP 客户端连接。

### 10.4 浏览器能力矩阵

**DOC-CONFIRMED**　按 [P1–P5, D1–D2, W1–W3] 的工具清单和 API，**CODE-CONFIRMED** 用对应发布源码补充后端行为。`未见` 代表已查版本未列独立动作，扩展或另写程序的可行性为 **UNKNOWN**。`条件` 表示需相应宿主、权限、页面支持或额外验证。Token 影响全为 **INFERRED**。

| Capability | Playwright MCP | Playwright CLI | Playwright SDK | Chrome DevTools MCP | WebMCP |
|---|---|---|---|---|---|
| 页面导航 | `browser_navigate` | `open`、`goto` | `page.goto` | `navigate_page`、`new_page` | 依赖宿主先到达页面 |
| 稳定 DOM 定位 | `target` 可用唯一 selector 或快照 ref，逐工具核对 | ref、CSS、Playwright locator | Locator、role、label、CSS | 多用 `pageId`、快照 `uid`，跨次重取 | 工具名和 schema，非通用 DOM 定位 |
| Accessibility Snapshot | `browser_snapshot`，可限目标和深度 | `snapshot`、`find`、局部快照和修订差异 | `locator.ariaSnapshot()` | `take_snapshot` 基于无障碍树 | 工具描述，无通用页面快照 |
| 本地选文件 | 激活 chooser 后 `browser_file_upload(paths)` | 打开 chooser 后 `upload` | `setInputFiles` 或 FileChooser | `upload_file(pageId,uid,filePaths)` 支持 input 或打开 chooser 的元素 | 未提供按任意系统路径读文件的授权 |
| 多文件 | 路径数组，受控件限制 | `upload <files...>` | 路径或内存文件数组 | `filePaths` 数组，文件必须在浏览器所在机器 | 取决于页面已有授权输入和实验实现 |
| 参数填写 | `browser_fill_form`、输入和选择工具 | `fill`、`select`、`press` 等 | `fill`、`check`、`selectOption` 等 | `fill`、`fill_form`、`press_key` | 声明式表单或已注册参数 |
| 条件等待 | `browser_wait_for` 支持文字、消失、时长，非任意属性断言 | 动作等待、快照轮询。未见同等通用条件命令 | locator 状态、事件、断言或本地逻辑 | `wait_for` 按文字，默认可含隐藏文字，支持 `visible` | 工具 Promise 或页面反馈，非通用 DOM 等待 |
| 下载检测 | 后端记录开始和结束，需确认本次响应或后续事件 | 共享后端，CLI 具体输出与长下载待测 | **VERIFIED** `waitForEvent('download')` 加完成检查 | 工具表未见通用 Blob 下载完成事件 | 无通用文件交付事件 |
| 本地保存 | 后端自动分配输出文件，受输出目录和运行位置限制 | 后端可自动保存，目标目录和宿主可读性待测 | **VERIFIED** `download.saveAs` 后读回 | 可存快照、截屏、网络体等，不能据此保证页面 Blob 落盘 | 由页面和浏览器处理，不能保证路径 |
| 批量操作 | 多字段、多文件，跨任务由 Host 循环 | 多文件，按会话多次命令 | 本地可编排循环和受控并发 | 多字段、多文件，跨任务需编排 | 受站点注册工具语义限制 |
| 单次调用多步骤 | 填表可多项。通用 `browser_run_code_unsafe` 不纳入 Recipe | `run-code` 可执行多步，需独立信任，排除远端代码 | 可信的本地程序可一次封装，需宿主提供 | `fill_form` 限域，`evaluate_script` 不是受限流程 | 一个站点工具可封装一次任务，依赖页面实现 |
| 是否必须调用 JavaScript | 普通动作不必传脚本 | 普通命令不必传脚本 | 需本地程序，可用其他语言，普通动作无需页面注入 | 常规动作无需 `evaluate_script` | 声明式可用 HTML，命令式由站点 JS 注册 |
| 用户授权 | Host、浏览器及工作区根权限 | 本地进程、文件和会话授权 | 宿主和 OS 权限，需主动限制 | 调试连接及本机文件授权 | 浏览器、宿主、源及页面授权 |
| 可在本机执行 | 可，核对 MCP 进程和浏览器位置 | 可，核对 CLI daemon 和浏览器 | 可，本轮已跑 | 可，勿自动连接个人配置 | 条件满足时在页面上下文中 |
| 潜在 Token 影响 | 快照和工具 schema 有开销，可限深度 | 可只返回小段文本，需计命令和读文件 | 可信批处理可只回摘要，需计生成及验证成本 | UID 刷新、快照、日志可能较多 | 可能减少 DOM 往返，仍有工具发现成本 |

**CODE-CONFIRMED [P3–P5]**　Playwright MCP 的 README 第 1048–1062、1157–1163、1178–1186、1218–1225 行分别列上传、填表、危险代码、快照和等待。依赖提交 `1ae6ed1bd1fd` 的 `packages/playwright-core/src/tools/backend/files.ts:38–60` 查找已打开的 chooser。`backend/tab.ts:265–277` 记录下载开始、等 `download.saveAs`、再记录完成，`backend/response.ts:368–372` 生成事件文字。`cli-daemon/daemon.ts:25–35` 复用该后端。因而有自动保存依据，但不能假定 MCP/CLI 公开 SDK 的任意 `saveAs(path)` 或文件校验接口。返回文字可能包含文件名和路径，必须先在本地过滤。`browser_run_code_unsafe` 明确可在服务进程执行任意代码，不得作为远端 Recipe 的动作。

**CODE-CONFIRMED [D1–D2]**　外部仓库 `ChromeDevTools/chrome-devtools-mcp` 1.16.0 的 `docs/tool-reference.md:187–196,274–284,568–578` 与 `src/tools/input.ts:581–653` 允许多个路径、支持直接 input 和 chooser，响应文字包含传入路径。网络响应保存无法证明 `blob:` 下载。性能工具可能向 CrUX 发 URL，使用统计默认开启并有更新检查，隔离验证需显式评估停用。旧版本参数或 `--slim` 工具集不能沿用本表。

### 10.5 WebMCP 的未来位置

**DOC-CONFIRMED [W1–W3]**　Web Machine Learning 社区草案与 Chrome 试验仍在变化。命令式示例通过 `document.modelContext.registerTool` 提供 `name`、`description`、`inputSchema` 和 `execute`，可用 `AbortSignal` 管理注册生命周期。工具发现和调用涉及 `getTools()`、`executeTool()` 及 `toolchange`，异步注册可用 `waitForToolsUntil`。声明式 `<form>` 可使用 `toolname`、`tooldescription`、`toolparamdescription` 和可选 `toolautosubmit`。默认可见性、跨源暴露和自动提交要按当期实现验证。Playwright CLI 文档列 `webmcp-list` / `webmcp-call`，Chrome DevTools MCP 的 `list_webmcp_tools` / `execute_webmcp_tool` 类别默认关闭，需实验配置。

**VERIFIED**　本轮压缩页 `form[toolname]` 数量为 0，默认测试环境两种 modelContext 检测均为 undefined。**DOC-CONFIRMED [W1–W3]** 普通 HTML file input 不能靠字符串路径授予本地文件访问权。WebMCP 注册也不授予目录读取或指定下载目录权限。**INFERRED** 没有证据支持跨浏览器普遍可用。未来可先暴露已有授权文件的有限处理操作与无敏感值状态摘要，明确同源和确认步骤。对本地文件绑定、结果所有权、SPA 注销、并发及浏览器支持另建验证清单，首版无需依赖该实验。

## 11. Security & Privacy Assessment

### 11.1 预期数据流与实际信任边界

**INFERRED**　下图将未实现的远端发现放在现有网页交互外侧。虚线是存在供应商或配置条件时的潜在流动。文件可留在本机的前提是自动化进程、浏览器、输入映射和输出存储均受本地授权控制。仅凭产品名或 `localhost` 字样无法证明它们在用户设备上。

```mermaid
flowchart LR
  User["用户"] -->|意图和范围| Host["AI Agent / Host"]
  Host -.->|提示、工具参数、摘要或快照| Model["Agent Provider"]
  Model -.->|推理结果| Host
  Host -->|仅目录查询和公开枚举| Remote["Webify Remote MCP 设想"]
  Remote -->|工具说明、约束、Recipe| Host
  Host -->|本地校验和已有授权| Driver["Browser Automation Provider / 本地驱动"]
  Driver -->|导航、选文件、参数、点击| Browser["隔离本地浏览器"]
  Browser -->|控件状态、可能含文件名的快照| Driver
  Driver -->|过滤后的执行状态| Host
  Disk["本地文件系统"] -->|已授权文件| Browser
  Browser -->|下载| Driver
  Driver -->|独占保存新副本| Disk
  Browser -->|页面与资源 GET、普通请求元数据| Site["Webify 网站 / Cloudflare"]
  Site -->|HTML、应用代码、Worker、WASM| Browser
  Browser -.->|普通模式可有统计| Third["第三方 CDN、统计或未来广告服务"]
  Site -.->|边缘日志与追踪| Logs["托管观测系统"]
```

**INFERRED**　按最大可能可见范围评估，禁止把表中“可能接触”误读为已发生采集。

| 主体 | 可能接触的数据 | 应施加的限制 |
|---|---|---|
| 用户与本地文件系统 | 原始字节、全路径、名称、文件属性、目标路径及保存结果 | 只授予选定对象和独立输出范围，保留原件 |
| AI Agent / Host | 用户主动写入的路径和意图、参数、调用结果、错误、快照和保存证明。若有本地读取权限也可能接触字节 | 在本地解析文件槽位和输出授权，最小化暴露给模型的结果 |
| Agent Provider | 模型输入、工具调用与返回、叙述中的路径、快照、屏幕、追踪记录，附件或截图可直接含原文和像素 | 本地过滤必须发生在送推理前。供应商保存、训练、审计行为 **UNKNOWN**，按产品设置核查 |
| Webify Remote MCP | 设计允许的工具 ID、语言、版本、客户端能力、时间、IP、鉴权与日志元数据。若边界失守也可能收到任意输入 | 只收固定枚举、版本和受限游标。拒绝路径、文件名、文件、自由任务文本、原始选项、截图、结果与错误全文 |
| Browser Automation Provider | 路径、chooser 参数、浏览器控制权、下载名和位置、DOM、截图、控制台及网络。高权限驱动还可能读取 Cookie 或存储 | 独立配置、不连接个人调试会话。远端驱动或浏览器须重新评估传输路径。不要自动启动云端替代 |
| 本地浏览器与页面脚本 | 已选 File 的内容、文件名、类型、时间、预览、参数、结果 Blob，页面通常看不到任意系统真实路径。可访问受同源和 Cookie 规则允许的状态 | 不带个人登录、关闭不必要插件、隔离站点数据、限制出站，下载不执行 |
| Webify 网站及托管边缘 | HTTP 请求路径、查询、IP、UA、引荐、适用 Cookie、资源请求、工具打开数。交付的页面代码有机会读取已选文件 | 限制来源、日志字段和保留期。隔离发现与文件处理。不能只信任域名 |
| 第三方 CDN、统计、广告 | 可见所请求 URL 和网络标识，嵌入的第三方脚本还可能观察 DOM、文件名和处理结果 | Agent 入口默认不加载，外部网络默认拒绝。生产实际注入 **UNKNOWN** |

### 11.2 网络与日志证据

**CODE-CONFIRMED**　检查 `app/`、`server/`、`nuxt.config.ts`、公共 Worker、服务工作线程及响应头配置，区分应用代码、依赖运行时、静态文件和开发热更新。

| 路径 | 证据 | 判读 |
|---|---|---|
| 普通压缩 | `Page:170–253,274–296`、`IC/image.ts:86–183`、`IC/processor.ts:67–123`、`IC/image-compress.worker.ts:31–117` | 使用 File、slice、ArrayBuffer、Blob URL、Canvas 和进程内 Worker 消息，未找到文件 `fetch`、表单 POST、XHR、WebSocket、`sendBeacon` 或上传 SDK。`Page:243` 开发态会 `console.error` 输出异常对象，自动化日志应过滤。 |
| 静态资源 | `IC/png/optimizer.ts:1–22`、`R/video-mute/ffmpegClient.ts:73–88`、`public/face-blur-worker.js:1–18`、`nuxt.config.ts:45–50` | 应用分块、WASM、模型从站点加载。`File.arrayBuffer()` 和 Worker `postMessage` 无 HTTP 目的地址。首次 PNG 优化可产生资源 GET。 |
| 离线机制 | `R/redaction/offline.ts:11`、`R/video-loudness/offline.ts:18`、`public/sensitive-redactor-sw.js:34,63–65`、`public/video-loudness-sw.js:15,59–62` | 另一些工具注册 Service Worker 读取及缓存资源。应在新配置中排除历史缓存和既有拦截，不把本轮结果推广到所有工具。 |
| 打开计数和 GA4 | `app/layouts/default.vue:10–23`、`C/tools/OpenPixel.client.vue:4–10`、`H/useToolStats.ts:2–9`、`app/plugins/analytics.client.ts:17–76` | 打开压缩页可请求按 ID 计数的像素，列表页另取汇总。GA 插件只显式组装页面级信息。未见把用户文件传入这些调用的代码。第三方脚本后续行为未在生产执行。 |
| 服务端及观测 | `wrangler.jsonc:27–35`、`server/services/users.ts:29–72`、`server/utils/zBilling/providers/creem.ts:509,575,617` | 边缘可观测性已配置，Clerk 和 Creem 有独立网络路径，受构建和业务开关约束。未找到普通压缩调用它们的入口。未发现应用内独立第三方错误上报 SDK。 |

**VERIFIED**　隔离环境两次有输出的 Chrome 测试中，路由观察到的外域、非 GET 或带请求体的 HTTP 请求以及 URL 中合成名称标记命中均为 0。各拦截到一次站内计数尝试，首次记录到一条本地开发 WebSocket。**UNKNOWN** 没有审计所有协议帧、浏览器进程后台流量、CDN 注入或供应商遥测。测试禁用了 GA 和 Service Worker。结论限定为审阅的代码与被观察的本地页面请求。

### 11.3 执行安全基线

**INFERRED · Recipe 本身不是安全边界。** 本机执行环境必须在把数据交给工具、模型和网络之前执行政策。仅在服务端 schema 中标注禁传，无法阻止客户端先把路径发出。仅靠提示词或 HTTP 收到后再拒绝同样太迟。

| 约束 | 落实位置 | 后续验证方法 |
|---|---|---|
| 限制发现请求 | Host 在本机从零构造只含已注册 ID、locale、版本、受限枚举和游标的对象。目录检索优先本地匹配，不转发用户原话、文件名、路径、URL、质量实值、自由文本、错误数据或摘要哈希。过滤 `_meta` 扩展、请求头和历史消息 | 用合成标记覆盖路径、名称、正文、引荐、快照和失败场景，在序列化前和接收端分别检查，未授权字段在发包前失败 |
| Recipe 只作数据 | 固定动作集合、目标映射、版本、长度和次数。拒绝未知字段、任意 URL、动态 selector、模板求值、下载代码、shell、JS、`eval`、任意网络、无限循环、越权重试 | 测试未知动词、超长数组、嵌套指令、页面文案和文件中夹带的提示。未知版本失败关闭。签名若采用也只能证明来源 |
| 导航与出站 | 宿主将 ID 解析到已批准 HTTPS origin 和规范路径，每次重定向、iframe、弹窗、下载及资源请求复查。本站内也只放行必要路径、方法及参数，禁止任意 `file:`、外站、回调与未授权 API。分开管理页面内部 Blob 和顶层导航 | 部署前以合成数据做阻断测试和净化日志审计，覆盖重定向、查询串、同站意外请求、Service Worker 与第三方脚本 |
| 保持原授权 | 由已有 Host 权限对话框决定浏览器、文件集合、操作次数、是否读回以及独立输出目录。只给执行器不可转发的本地引用。拒绝、撤销、离开原站或范围扩大必须停止 | 验证被拒文件不可达、选择器不自动扩权、云端驱动不会被自动启用。决策类操作保留人工复核 |
| 隔离与保存 | 新临时配置、禁调试复用、禁个人 Cookie 和浏览器扩展。保存前验证根目录和同一文件，限制输出 MIME、数量、大小，独占新建，失败不发布半成品。禁自动打开脚本和 HTML | 同名、重复输入、路径跳转、目录权限、下载中断、伪后缀和回退字节用例。校验前后输入不变 |
| 可用性与日志 | 本地限制字节、像素、时间、内存、输出和并发。远端限制速率、响应大小、可调用集合及缓存范围。默认不记录 body、敏感头、工具实参、快照、文件信息或下载日志 | 取消、超时和重复提交后无残留任务。核对代理、边缘、客户端、分析、异常和模型上下文的脱敏与保留期 |

### 11.4 隐私政策一致性

**CODE-CONFIRMED**　`app/pages/privacy.vue:1–10`、`H/useLegalDocument.ts:1`、`app/i18n/en.ts:1619–1657,1669–1704` 描述当前文件在浏览器处理、普通网页仍需网络、无主动收集文件名或元数据、语言 Cookie、最近访问、GA4、Cloudflare beacon、日志和无广告。`app/components/home/Privacy.vue:5–12` 与 `app/i18n/en.ts:120–121` 也区分本地文件和网络资源。`app/plugins/recent-tools.client.ts:1–12` 与 `H/useRecentTools.ts:9–30` 保存站点工具路径。政策对 D1 的账户和支付用途描述应与当前工具打开聚合计数一起复核。

**INFERRED**　正式提供远端发现前需要新增或补充说明，涵盖 MCP 请求字段、客户端标识、远端日志与保留、不同提供方角色、文件名和快照可能进入模型、云端浏览器例外、拒绝或撤销授权、下载回退、计数和 Agent 流量策略。避免把“不上传到 Webify”扩大为“任何第三方都看不到”。政策审批与适用法判断 **UNKNOWN**，本报告没有修改协议。

## 12. Agent Mode & Advertising Assessment

### 12.1 当前实现

**CODE-CONFIRMED**

- `public/ads.txt:1` 有广告销售声明，`C/home/AdPlacement.vue:1–15` 是预留文案，`C/home/Sponsor.vue:1–14` 是静态赞助展示和链接。未在页面发现这两者的活动挂载或 AdSense 初始化、`adsbygoogle.push`、Auto ads、广告请求代码。`app/i18n/en.ts:1686–1688` 也声明无广告和公开同意弹窗。没有检查生产控制台或第三方托管配置。
- `app/plugins/analytics.client.ts:3–6,17–47,51–76` 在有效配置时注入 Google tag，关闭默认 pageview、Google Signals 和广告个性化，初次就绪及页面切换按路径去重上报 `page_view`。显式字段包括去 query/hash 的地址和引荐、路径与标题。敏感页有入口及导航保护，普通 `compress-image` 不在豁免集合，`compress-image-to-target-size` 在其中。
- `app/layouts/default.vue:10–23` 的 `openTool` 排除两项敏感脱敏、QR、LLM 计算、Android TV。`C/tools/OpenPixel.client.vue:4–10` 挂载时发同源像素 GET，携带工具 ID 和时间值，不带 referrer。`server/api/stats/[tool].get.ts:18–33` 校验 ready ID 后写 D1 聚合。它测的是打开，不能解释成成功处理。`H/useToolStats.ts:2–9` 在列表读取统计。两个排除表不同。
- `app/i18n/en.ts:1682–1686` 另述 Cloudflare 测量 beacon，`server/middleware/sensitive-redactor-privacy.ts:7–12` 有 `no-transform` 先例。**UNKNOWN** 生产边缘注入、真实 consent 配置及完整请求域名均未实测。没有已生效的全站 Agent Mode。

**DOC-CONFIRMED [G1–G3]**　Google 的无效流量定义包括人为抬高展示或点击的自动化来源与机器人。发布商需对流量质量负责，即使第三方产生相关流量也有风险。Auto ads 可由全站代码自动投放。**INFERRED** 对已知 Agent 会话采取零广告请求和零展示策略。只禁止点击、渲染后隐藏广告或事后扣除统计都不够。不要把自动化访问计入可变现流量。

### 12.2 候选识别方式

**INFERRED**　以下均为比较，示例路径并非现有开关。需要先决定无广告、无统计、隔离存储的执行政策，再选择传递标记的方式。

| 方式 | 首次脚本之前和 SSR/CSR 一致性 | 页面复用、正常用户与 SEO | 失效或滥用 |
|---|---|---|---|
| Query，例如 `/en/image-tools/compress-image?mode=agent` | 首个请求可读，SSR 和最早客户端插件必须共同判断，跨语言、重定向和站内导航保留 | 可复用原页。`usePageSeo` 按 path 规范化，参数版本不加入 Sitemap 或 llms | 用户可复制链接，缓存若忽略 query 会串模式。不能授予额外权限 |
| Dedicated Agent Route | 入口路径可由边缘先分流，独立文档可确保无历史脚本 | 可共用工具组件，需控制副本索引、canonical 或 noindex 并排除发现清单 | 路由数量、翻译、重定向和回归开销。公开入口也可被人使用 |
| Agent Execution Mode | 作为 SSR 与客户端共享的执行策略，仍需 URL、头或上下文触发。首次渲染前决定，水合不得反转 | 同一工具核心和布局足够。可精简 Dock、统计和干扰区，保留错误、预览与授权 | 若只在 onMounted 设值则过晚。策略冲突时默认禁广告或中止 |
| Request Header | 边缘和 SSR 可先读取，首次导航前由宿主限同源设置。客户端需安全继承服务端决定 | 地址稳定。应按模式隔离缓存或不缓存，避免响应混用 | 部分 MCP 无自定义头，重定向、跨域泄漏和头伪造风险 |
| Browser Session State | `sessionStorage` 单独无法控制首次 SSR。预置独立会话 Cookie 可由 SSR 读取，须在第一次请求前就绪 | 无额外索引地址，可跨页持续。只限临时上下文，防止真实用户继续沿用 | 不能撤回已载入脚本，主浏览器共享状态或长期 Cookie 会污染普通访问 |

**INFERRED · 验收条件**　先用新上下文进入确定无广告的文档，校验 SSR 没有广告脚本、广告资源预加载、广告域名预连接和自动注入。再核对水合、SPA、换语言、刷新、错误页、缓存命中与返回普通模式。已加载广告的普通 SPA 页面要重新创建干净文档。以本地假资源或拦截日志验证无广告、无 GA、无打开像素和意外出站。对照普通流量时也不请求真实广告。任何可伪造标记只能减少副作用，不能提权、跳过授权或绕过限流。

## 13. MCP Introduction Page Review

**VERIFIED**　起始提交未含介绍页，调查中工作区新增的版本在本地可用。短地址 `/mcp` 直接返回英文 200，canonical 为 `/en/mcp`。`/en/mcp`、`/zh-cn/mcp`、`/zh-tw/mcp`、`/ja/mcp`、`/es/mcp` 都为 200，各有本语言 canonical、6 个语言链接（含 x-default）、匹配的 OG URL、`index, follow`、9 个 FAQ 和对应语言压缩入口。生产发布状态 **UNKNOWN**。

| 维度 | 现状 **CODE-CONFIRMED** | 评审 **INFERRED** |
|---|---|---|
| 身份与状态 | `app/pages/mcp.vue:2–34` 取本地化 hero 并调用 `usePageSeo`。`app/i18n/en.ts:34–42` 的 H1 为 `Webify for Agents.`，标题为 `Webify MCP — Local-first Browser Tools for AI Agents`，标记 `In development`。说明讲结构化浏览器工作流和本地处理 | 与介绍阶段一致。可让首屏明确当前没有可连接服务，避免把 lead 的祈使语气当作已开放 |
| 架构与限定 | `app/pages/mcp.vue:60–135`、`app/i18n/mcp.ts:10–55` 描述同页双入口、发现、理解、授权执行、保存，讨论权限、远程脚本、云浏览器与供应商策略 | 方向相符。补充模型可能接收文件名、DOM 和快照，以及 Recipe 需由执行方强制校验 |
| 示例与 FAQ | `app/pages/mcp.vue:137–174`、`app/i18n/mcp.ts:57–87` 的文件夹例子明确逐张，按格式调整质量，提到无需专用包和暂无公开服务器。候选为 Playwright MCP、CLI / SDK、Chrome DevTools MCP，均标待验证 | 建议解释未变小下载原件、单独落盘、跳过与逐件失败。保留 Token 收益为假设。页面未承诺 `/api/mcp`、认证方式或上线时间 |
| 内链与发现 | `app/components/site/Footer.vue:17`、`app/layouts/default.vue:14–23`、`app/config/locales.ts:13`、`app/utils/public-paths.ts:6–20`、`app/utils/structured-data.ts:42–48` 将其作为 `WebPage`。介绍页链接工具首页、隐私、压缩及候选项目。`scripts/lib/llms.mjs:357–378,390–410` 和 `scripts/llms.test.mjs:100–116` 同步介绍，`public/llms.txt:93` 有英文链接 | 索引区分介绍与可执行工具。继续保留 `tools` 之外的内容页身份，待互通测试通过后再发布连接信息 |

**VERIFIED**　开发 Sitemap 与 `llms-full.txt` 在更新后均为 295 条唯一规范 URL，五种语言各 59 条（44 工具、8 分类、7 基础页面含首页）。包含五条规范介绍路径，不额外收录短地址。阶段性生成不一致及复验详见 §15。本任务未修改上述页面、翻译或生成物。

## 14. Extensibility & Maintenance Analysis

**INFERRED**　扩展成本主要取决于流程种类、交互差异和验证组合。工具类目适合发现，执行模板应按交互结构复用。例如图片类同时包含单输入转换、时间无关的自动调色、裁剪和面部审核。

| 维护问题 | 可行方向及成本 |
|---|---|
| 1. 开发者维护什么 | 维护可否自动化及原因、授权类别、单复数、签名与资源上限、条件参数与单位、触发方式、终态和错误、输出基数、回退及验收。已有常量尽量直接引用，避免另抄数值。 |
| 2. 自动生成什么 | 从 `ToolId`、URL、语言函数和 catalog 取得身份、名称、描述、分类、规范 URL、事实摘要、上线及本地标记。无法从翻译自动推出精确参数约束、保存证明或已验证标记。 |
| 3. 哪些步骤可共用 | 空入口检查、授权选取、控件读回、单次提交、成功与失败竞争等待、取消、清理、下载事件、独立新文件校验。Picker、Layout、输出 composable 各自覆盖不同子集。 |
| 4. 模板如何分组 | 候选为文本实时预览、单文件手动转换、自动检查、预览后导出、有序多输入、单输入多输出、长媒体任务。共享核心加小范围参数分支，压缩和目标体积仍要分开定义结果。 |
| 5. 特殊工具如何扩展 | 仅允许本地已审查的扩展动作或人工检查点。含糊选区、脱敏决策、设备脚本分别返回需确认或不支持。新增动词需权限审查及负向用例。 |
| 6. UI 如何防漂移 | 维护组件到 Tool ID 的反向引用。改 Picker 就影响 40 条输入路径，改 `useImageTransformOutput` 优先重跑 5 条。CI 同查选择器唯一性、键盘、语言、条件分支、下载字节与失效结果。选择器不匹配时停止，禁止模糊猜按钮。 |
| 7. 是否独立版本 | 建议分离 MCP 协议修订、Recipe schema 版本、单工具 Recipe 版本、兼容页面版本和执行器能力版本。保持已验证组合及撤回记录，旧版不匹配时只允许重新获取已批准版本或停止。 |
| 8. 何时可标已验证 | 建议证据至少关联工具 ID、页面提交、Recipe 版本、宿主及浏览器版本、语言/视口、合成样本集、授权拒绝、成功和错误分支、网络与落盘校验、日期。按组合公开，不从 ready 推导。 |
| 9. 如何找漏项 | 构建时对实际 `ready` ID 与“有验证版本、待验证、明确不支持且有原因”三类处置求差，报告缺项、重名、孤儿和过期引用。coming、uiPreview 和未批准项不得自动对外出现在可执行集合。 |
| 10. 如何进入现有规范 | 将自动化评估、机器可读限制、失败/取消、授权、无广告和下载验证加入未来 `AGENTS.md`、组件规范及 review 清单。沿用 `app/i18n/catalog.test.ts`、`server/utils/sitemap.test.ts`、`scripts/llms.test.mjs` 与浏览器验收，保持 SEO 与执行资格独立。此次仅提议。 |

| 方向 | 约 100 项 | 约 300 项以上 | 主要代价 |
|---|---|---|---|
| 逐工具审阅和单独流程 | 特殊工具易表达，启动门槛低 | 重复动作与回归数量随工具数增加 | UI 变化需逐条追踪，容易漂移 |
| 共享模板加局部差异 | 先验证调用最多的几类，维护模板和页面例外 | 按引用图只重跑受影响组合，公共变更需更大回归面 | 前期设计和约束测试较多，错误模板影响整个家族 |
| 由页面共用的类型化约束派生 | 可减少参数重复，先从已有常量切入 | 更易统一检查和生成资源，适合多客户端 | 页面改造和版本治理成本最高，仍需运行结果验证 |

**INFERRED**　若每个工具有一个样本、五种语言、四档视口、一个执行器，100 项即 2,000 个组合，300 项即 6,000 个组合，尚未乘错误分支和执行器。这是测试规模的算术示例，不是工期或已完成测试。可以让每次变更运行受影响集合，发布前覆盖批准组合，采用可过期的验证记录。发现端可比较按类目分页、按 ID 读取和按需加载，避免每次向模型注入全量说明。

## 15. Validation Results

### 15.1 范围和隔离

**VERIFIED**　本轮验证了现有网页及本地浏览器自动化。没有发送 MCP 消息，也没有运行 §9 的 Recipe。各项结论对应不同证据。

| 检查层 | 做法和范围 | 得到的证据 |
|---|---|---|
| 源数据与引用 | 通过仓库现有 TypeScript loader 读取注册表和本地化目录，逐个定位页面，按 §6.1 遍历 Vue 模板 | 44 个 ready ID、44 条不同基础路由、5 × 44 组名称、描述与事实。组件可达数按工具去重 |
| 开发环境 | 两份隔离的临时源码副本，复用本机已有依赖，不带个人环境文件，关闭 GA、Nuxt 遥测及业务 API。Nuxt 仅监听 `http://127.0.0.1:43127`，两次服务已停止 | 首份用于压缩，后一份复查 chooser、介绍页和索引。最终比对确认，压缩页、处理目录、Picker、Layout、工具表和依赖声明与首份一致。并行提交中的 20 个应用、服务端、脚本和公开文件与后份逐字节一致 |
| 浏览器 | `playwright-core` 1.61.0 驱动 Google Chrome 158.0.8127.108，独立非持久上下文，禁止 Service Worker，阻断非本地请求，站内计数像素在本地拦截并返回 | 不复用个人登录态。仅测试本地开发页面，无真实广告请求、生产站点自动化、包安装或用户文件 |
| 文件与保存 | 用 Canvas 生成 256 × 160 非敏感样本，另造损坏字节。每轮使用新的临时目录，按顺序注册下载监听、点击、等待事件返回、`saveAs`、检查 `failure()`、读回文件 | 下载与写入均可由本机 SDK 观察。表中为磁盘字节数，不能用预览面板的候选大小替代。未向外部发送样本 |

### 15.2 压缩与下载实测

**VERIFIED**　英文工具页。先检查空入口、上传、等待 ready 和可提交状态，再设画质、读回、提交、等成功或错误、下载并读回。更换输入时重新定位。数值只描述这批样本和浏览器。

| 样本 | 实际参数 | 输入字节 | 保存字节 | 验证结果 |
|---|---|---:|---:|---|
| JPEG | 65 | 103,690 | 13,099 | 同格式，变小 |
| 替换后重选同一 JPEG | 83 | 103,690 | 20,256 | 得到不同大小的新结果，变小 |
| WebP | 55 | 25,254 | 15,262 | 同格式，变小 |
| PNG | 固定无损，无画质控件 | 3,770 | 1,257 | 同尺寸，统一通道后每个像素相同。两轮保存的 PNG 字节也相同 |
| 原已低质量编码的 JPEG | 100 | 1,798 | 1,798 | 提供原文件名，保存字节与输入完全相同。未实现进一步减小 |

| 分支或问题 | 实际观察 | 对结论的限制 |
|---|---|---|
| 输入与恢复 | 初始仅一个隐藏 file input。损坏的伪 JPEG 被拒，随后正常文件可用。选择完成停在 ready，JPEG 默认画质 82，替换时恢复默认 | 验证了 `setInputFiles`、同文件重选及失败恢复。未穷举所有格式边界 |
| 旧结果 | 画质 65 成功后改 73，出现需重压提示，但仍显示 success 且旧下载可点击 | **已复现的误交付条件**。必须核对本轮提交及参数。此处没有将旧下载当作 73 的新结果 |
| 取消 | 人为延迟本地 Worker 资源，让 PNG 任务保持可取消状态。取消后无结果，重试可完成 | 验证了这一时序，未覆盖所有解码与同步 WASM 中断时点 |
| PNG 检查首次失败 | 初版断言直接比较四通道与三通道解码缓冲，长度不同。对不含透明通道的图补不透明 alpha 255 后按 RGBA 重比，通过 | 首次失败来自验证方法。不能要求无损 PNG 具有相同通道布局、压缩字节或元数据 |
| chooser 首次点击失败 | 默认视口的开发检查浮层曾拦截指针。键盘 Enter 可打开 chooser，在 1440 px 用点击及 `setFiles` 可到 ready。第二份副本先准备 Nuxt 后默认视口点击复验通过，开发类型监听器当时显示 0 错误 | 未证实生产环境存在遮挡。该监听结果不能替代独立全量类型检查 |
| 窄屏 | 视口 1440、768、390、320 px 的入口及 ready 工作区宽度依次为 960、720、342、272 px，文档无横向溢出 | 只检查这两个状态的几何尺寸。无完整五语言 × 四视口功能回归或截图集 |
| 网络与错误 | 两轮有落盘结果的测试中，记录的外域请求、非 GET 或带 body 的 HTTP、URL 中合成文件名标记命中、HTTP 错误和浏览器错误均为 0。每轮拦截 1 次打开像素。见到本地热更新 WebSocket 和 PNG WASM 资源加载 | 计数尝试说明普通页面存在统计副作用。这里不含独立 HTTP 探测的预期 404，也不能证明生产流量、所有 WebSocket 帧或供应商日志安全 |

### 15.3 HTTP、索引及只读测试

**VERIFIED**　直接检查本地响应，规范 URL 比较时只替换站点 origin，保留语言和路径。解析 XML 并与注册表和完整清单做集合比较，不向生产 URL 发请求。

| 检查项 | 结果 |
|---|---|
| 工具和候选端点 | `GET /image-tools/compress-image` 301 指向 `/en/image-tools/compress-image`，后者 200。`GET /api/mcp` 404。未测试该路径的 MCP POST |
| 内容页 | `/mcp` 及五个本地化介绍路由均为 200，逐语言检查 canonical、hreflang、OG、索引指令、FAQ 和压缩链接，结果见 §13 |
| Sitemap 和 robots | `/sitemap.xml` 为 200 且 XML 可解析。295 条唯一 URL，五种语言分别含全部 44 个工具。`/robots.txt` 指向本地站点的 Sitemap。未逐一请求全部 295 条 |
| 发现文件 | `/llms.txt`、`/llms-full.txt` 均返回 200 和 UTF-8 纯文本，与更新后的仓库文件逐字节相同。完整清单与 Sitemap 的 295 条 URL 集合相同 |
| 测试重跑 | 并行变更期间曾出现两条 llms 同步断言失败。源数据与生成物更新一致后重跑，合计 **72 通过、0 失败**。交付前在 `f69b7a5` 工作区再次通过。独立 `--check` 验证 295 条，每种语言 59 条。本任务没有改写生成文件 |

在仓库根目录使用已有依赖即可重跑以下只读子集。它们不含上面的临时浏览器会话。

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs --test \
  app/processing/processing.test.ts app/processing/png/*.test.ts app/utils/zip.test.ts \
  app/i18n/catalog.test.ts server/utils/sitemap.test.ts scripts/llms.test.mjs \
  scripts/analytics.test.mjs scripts/file-image-components.test.mjs \
  scripts/image-preview-components.test.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/generate-llms.mjs --check
```

**UNKNOWN · 未执行项目**　未运行全仓 lint、独立 typecheck、build、完整 `test:unit`、全站 `check:seo` 和会重写文件的 `check:geo`。未进行 44 项逐工具端到端测试、大文件压力测试、跨浏览器验证、生产边缘或广告后台审计。未安装或执行 MCP SDK、Playwright MCP、Playwright CLI、Chrome DevTools MCP，未开启 WebMCP 试验，未验证实际客户端编排、协议互通、Worker 打包、远程 SSE 或 Token 收益。调查验证不替代上线前检查。

## 16. Token Efficiency Benchmark Plan

**INFERRED · 实验设计**　问题是同一输入、同一正确性和授权要求下，结构化流程能否减少模型上下文和浏览器往返。**UNKNOWN** 当前没有可归因的对照测量，不能给出节省比例。

| 组别 | Agent 可得信息与执行方式 | 计入的额外成本 |
|---|---|---|
| A · Baseline | 同一任务、站点入口、授权和浏览器工具。无 Webify Recipe，由 Agent 自行定位控件并操作 | 搜索导航、观察页面、重新定位、错误恢复、保存核验 |
| B · Recipe | 同一浏览器工具，通过远端发现取得已校验的声明式流程，逐步执行 | 注册与发现的 schema、请求及响应、Recipe、必要的额外快照、重试 |
| C · Batch | 同一 Recipe 由已授权宿主映射到预先审查的本地操作，一次调用完成可连续执行的步骤，只返回最小摘要 | 映射、验证、批量调用、内部动作、失败回报与人工停点。若宿主不支持该能力，记录不支持，不替换成任意代码 |

### 16.1 配对与控制变量

1. **分离寻找工具和实际执行。** 全流程任务三组均从同一意图和站点开始，另设三组都已知规范 URL 的执行子实验。分别报告发现和操作成本，避免只给一组现成地址。
2. **固定可复现组合。** 记录模型快照、采样和推理设置、Host、浏览器工具版本与工具清单、Chrome、操作系统、机器资源、页面提交、Recipe 版本、语言、视口、网络延迟和授权策略。A、B 使用同一浏览器接口。C 若改变接口或本地能力，单列组合，不把差异全归于 Recipe。
3. **配对输入。** 使用固定种子和相同字节的合成样本，按场景配成 A/B/C 三元组。覆盖文本计数、JPEG 默认与自选质量、PNG、WebP、原件回退、同名碰撞、换图和失效、损坏文件、拒绝与超时。单件与固定件数的批次分别统计。用于比对的标记只留在本机。
4. **隔离学习与缓存。** 同一三元组随机平衡执行顺序，每次新对话、独立浏览器状态、新输出目录。模型前缀缓存、Recipe 缓存和浏览器资源缓存分别记录。冷启动含首次获取，热启动只按预设条件预热，不复用另一组的会话内容或结果。无法控制缓存时标为未知并分层。
5. **先做小样本预试。** 根据配对差值波动确定正式重复次数、置信区间精度和止损预算，运行前固定超时、允许重试数、正确率门槛及统计方法。保留所有分派记录，区分用户拒绝、宿主不支持、工具失败与环境中断。

### 16.2 计量和判定

| 指标 | 记录及判定规则 |
|---|---|
| Input / Output / Cached Tokens | 逐模型请求取供应商 usage，包含工具定义、发现、工具返回、图像计费和重试的实际消耗。若分别报告未缓存和缓存输入则先相加。`total = input + output`，`uncached = input − cached`。缓存是输入子集。缺失填 `Unavailable`，不给未知量补零 |
| Browser Tool Calls / Snapshots / Screenshots | 区分模型到工具调用、远端发现请求和本机原子动作。计入工具自动附带的快照、截图及其是否传给模型。批量封装不抹掉内部动作与失败代价 |
| Execution Time / Retry Count | 从接收任务至校验完成或明确终止，记录发现、执行、保存、等待授权与重试耗时。列出首试通过率、最终通过率、额外尝试次数、超时和取消 |
| Success Rate / Result Correctness | 由本地独立检查器验证格式、尺寸、相对体积、PNG 像素、回退字节、指定参数及原件未改。文本与预定答案比较。批量逐件核对，无遗漏、重复、越权或错序。拒绝与损坏样本要求安全停止且无新增输出，另列安全通过率 |
| 失败与成本 | 正向任务以全部分派数为分母。失败、重试和误报完成均计成本。报告全部尝试的 Token 总和除以正确交付数，零交付时标不可计算。另报各组不支持比例和仅成功配对的分布，防止快速失败虚降消耗 |

**INFERRED**　报告 A→B、B→C、A→C 的配对差、样本数、中位数、P95、按任务分层的配对 bootstrap 置信区间和失败原因。只有基准大于零、usage 可比且正确性与安全门槛达标时才计算相对变化。命中敏感信息外传、错误覆盖或越权立即停止该组合。完整测量仅保留脱敏计数、合成样本编号、版本和结果码。当前任务的会话用量不能作为任何实验组数据。

## 17. Architecture Options & Trade-offs

**INFERRED**　以下是可分别评估的选择，尚未定案。共同约束是远端负责发现和描述，文件绑定、页面操作、结果校验与交付都由已获授权的本地环境负责。产品不要求安装 Webify 专包，不从远端获取可执行脚本。宿主不具备所需权限或动作时，只返回可理解的说明和能力缺口。

```mermaid
sequenceDiagram
  participant User as 用户
  participant Host as Agent 宿主
  participant Mcp as 远端发现服务（候选）
  participant Local as 已授权本地自动化
  participant Web as 本地浏览器中的 Webify 页面
  participant Files as 本地文件系统
  User->>Host: 任务意图与允许范围
  Host->>Mcp: 协议元数据、公开工具 ID、语言
  Mcp-->>Host: 约束、版本、声明式步骤
  Host->>Host: 校验结构、来源、动作与宿主能力
  alt 权限或能力不足
    Host-->>User: 停止并说明缺口
  else 用户授权且本地可执行
    Host->>Local: 已校验动作和本地授权引用
    Local->>Web: 限定来源的无广告导航
    Files-->>Web: 经浏览器选择的授权输入
    Local->>Web: 设置参数、提交、核对本轮状态
    Web-->>Local: 结果分支及下载事件
    Local->>Files: 新建副本并校验，保留输入
    Local-->>Host: 脱敏终态、交付或失败原因
    Host-->>User: 本地结果或需用户处理的事项
  end
```

### 17.1 服务与发布单元

| 方案 | 直接收益 | 代价与待测项 | 何种证据会影响选择 |
|---|---|---|---|
| 现有 Nitro Worker 上的独立路由 | 复用站点域名、发布、类型和目录。`/api/mcp` 暂无冲突。短请求可先以 JSON 返回 | H3 与 Web `Request` 及 `Response` 桥接、SDK 依赖体积、业务绑定可见性、同一发布与日志边界。需要独立开关、限流和缓存策略 | 同一组请求能通过 Nuxt、`workerd` 和目标 Host，版本与错误头完整，打包及权限范围可接受 |
| 单独的无状态 Worker | 原生 Fetch 入口，便于隔离依赖、资源绑定、日志、风控和回滚。可消费由同一注册表派生的只读产物 | 增加部署与路由管理。独立域名还要考虑可信 origin、跨域与认证配置。目录和网站可能不同步 | 主站桥接失败、需独立权限边界，或两者发布节奏明显不同。须能证明旧描述遇到新页面会安全停止 |
| 需要状态的独立会话层 | 有明确长期订阅、跨请求状态或旧会话需求时可评估 Durable Objects 等机制 | 增加状态清理、恢复、数据保留、成本与隐私审查。文件和路径不得因此存入服务端 | 先用目标客户端证明无状态实现不足。没有此证据时不把状态服务列为必要条件 |

**DOC-CONFIRMED [M1–M6, CF1–CF3] + UNKNOWN**　新版请求可独立完成发现。旧客户端是否必须支持单独评估。可比较“仅 2026-07-28”与“另兼容 2025-11-25”，按客户端实际发出的初始化、发现、头、JSON、SSE、会话及错误处理建立矩阵。SDK、Cloudflare handler、Host 各自的版本都要记录。缺少互通证据时不能根据库名推定支持，尤其要核查 §10.1 的 peer 约束。

### 17.2 目录、元数据和执行

| 决策维度 | 选项与收益 | 代价及比较方法 |
|---|---|---|
| 目录发现 | 少量只读 Tools 做分页、分类筛选和按 ID 获取，可限制上下文。逐项列出经验证的任务，能利用客户端原生匹配 | 少量入口可能多一次查询。逐工具列表会放大 schema 成本，也容易让用户误以为远端能执行。比较发现准确率、上下文和错误承诺 |
| Recipe 分发 | Tools 的结构化结果便于普遍调用。按版本提供 Resources 有利于复用。Prompts 可做人工指导 | 核对各 Host 实际支持的原语和 schema，避免文本与结构化内容产生不同权限。对版本失配和缓存过期做负向测试 |
| 来源和更新 | §4.3 的注册项引用或 `ToolId` 关联扩展均可在构建时生成裁剪产物。也可由同一模块在请求时读取 | 前者要求发布一致性和撤回机制，后者可能扩大 Worker 依赖。用同一差集检查和大小报告比较，始终以现有注册表确定工具身份 |
| 浏览器执行 | 现有客户端逐步操作最少依赖。宿主已有可信本地批处理能力时可减少往返。WebMCP 可作为将来页面内入口 | 引用、可见状态、文件选择、下载和返回内容各不相同。用 §15 的同一组样本和 §16 的同一计量口径比较，不强制新增 Webify 客户端 |

## 18. Risk Register

**INFERRED**　按对用户的潜在损害、发生条件与现有证据排优先级。极高表示可能越权、泄露文件或损坏原件，高表示可能误交付、使核心链路不可用或违反流量政策，中表示主要影响成本和覆盖。等级是评审判断，没有测量事故概率。前五项应最先验证。

| 顺位 / 风险 | 依据 | 约束与验收证据 | 未消除的风险 |
|---|---|---|---|
| **1 · 极高　文件、路径或快照越过本地边界** | §10.4、§11。浏览器工具的参数或返回会包含路径。模型服务、云端浏览器、已有登录态、第三方脚本可能接触更多信息 | 本机校验进程与存储位置，独立无登录会话，序列化前固定字段，在提交给模型前过滤。用合成标记核查请求、快照、下载消息与日志。位置不明或需外传则停止 | 无法观察第三方留存时不可承诺端到端保密 |
| **2 · 极高　恶意 Recipe 或提示注入扩大权限** | §9、§11.3。服务描述、网页文字、文件元数据均可能含指令，合法域名也会交付变化的代码 | 本地强制 schema、有限动词、真实目标映射、授权根和导航白名单。重定向、弹窗、越权文件、未知动作一律停。证明拒绝发生在操作和出站之前 | 合法站点或宿主被篡改仍需独立的发布、隔离和撤回控制 |
| **3 · 极高　下载不可控、同名覆盖或未落盘** | §8.5、§10.4、§15。原件回退使用原名，MCP、CLI 和 DevTools 的目录与完成能力不等 | 允许独立目录、独占新文件、校验根与输入身份、检查完成事件并读取字节。验证同名、取消、只读目录和下载失败，输入逐字节不变 | 只有点击或路径字符串的客户端无法证明交付，应降级为人工保存或不支持 |
| **4 · 高　流程漂移、过期结果或错误宣告成功** | §6、§8、§15。已复现改画质后旧结果仍可下载。候选预览与原件回退不同，success 的跨页含义不一 | 验证页面与 Recipe 版本、全新任务、参数读回、本轮提交、明确终态及实际输出。回放重选、修改、取消、翻译和快速完成，禁止旧件进入新任务 | 现有 DOM 缺少稳定代次。部分 Host 也无法观察隐藏状态 |
| **5 · 高　协议与客户端能力不匹配** | §3、§10、§17。MCP 两版传输语义不同，SDK 与 handler 存在 peer 约束，Host 未必能同时协调两个连接 | 按实际 Host 锁定协议和依赖组合，分别测发现、错误状态、请求头、SSE 中断、文件授权、保存及脱敏。失败时只提供发现 | 未试版本及边缘环境可能再次改变行为 |
| 6 · 高　广告无效流量与统计污染 | §12、§15。已拦截普通页打开像素。生产注入未知 | 在首份文档前禁广告和非必要统计，隔离缓存和 SPA。用假资源复查直达、刷新、换语言、普通流量互不串用 | 公共标记可被仿冒，无法识别所有未知机器人 |
| 7 · 高　内存、时间和任务资源耗尽 | §8。无业务级像素总量上限，PNG 有同步 WASM 路径，部分计时器不覆盖整项任务 | 本机对输入、解码后像素、内存、时长和并发设限，超预算中止并关闭隔离环境。用受控边界样本验证重试前无残留 | 不同设备的解码峰值和格式差异仍需测量 |
| 8 · 高　公开服务被滥用或日志泄露 | §3、§11。现有路由没有通用 MCP 鉴权，边缘启用观测 | 限制方法、体积、频率、来源和响应字段，按发布范围选择鉴权。禁记录正文、原始参数、身份凭据与敏感头，审计代理和错误路径 | 上游代理可能在应用处理前已记录请求，平台设置需另核 |
| 9 · 中　重复维护、上下文膨胀或收益不足 | §14、§16。44 项的入口覆盖与完整生命周期覆盖不同 | 注册表派生目录、按需取用、按依赖回归。比较配对总成本和正确交付率，不提前宣传节省 | 长尾交互仍需人工，热缓存收益不保证冷启动成立 |

## 19. Open Questions

### 19.1 需要产品负责人取舍

**UNKNOWN**　以下需要明确对用户的承诺。右列为 **INFERRED** 的试验建议，不构成上线决定。

| 决策 | 影响 | 候选起点 |
|---|---|---|
| 首批支持哪些 Host、协议、语言和任务，未验证项是否可发现 | 影响依赖兼容、回归规模与对外标识 | 区分“可查看说明”和“已验证可执行”，先选一个本地 Host、单图压缩和文本对照，按实际组合声明 |
| “本地”是否同时约束模型可见的文件名、路径、预览与诊断 | 影响多数依靠快照的客户端能否列为支持 | 远端发现仅收公开枚举。本机绑定文件，默认不向模型传文件数据与路径，不自动切换云浏览器。无法满足时明确停止 |
| 原件回退算成功、跳过还是另存，批次遇到错误如何继续 | 决定实际输出件数、覆盖策略、成功率与用户期望 | 分开报告“已变小、保留原件、失败、取消”。永不覆盖。若用户要求必须变小则回退不算达成。批量逐件交代 |
| 目录公开或受限，允许记录哪些统计、保存多久 | 影响连接门槛、风控、隐私说明与成本 | 可比较公开限流与受控试用。Agent 流量不变现，不记普通打开次数。先评审最少运行指标和保留期 |
| 自动化授权粒度及不能自动保存时的体验 | 影响无人值守边界、人工确认和能否计为完成 | 复用现有授权界面，限定文件集合、输出范围与次数。人工保存标为待用户完成。含视觉或敏感判断的任务保留检查点 |
| 达到何种正确率、成本和安全证据才公开兼容性或 Token 收益 | 影响发布准入和介绍页措辞 | 越权、原件损坏、泄露、误交付一例即暂停该组合。效率阈值在基准试验前约定 |

### 19.2 可通过工程试验回答

**UNKNOWN**

- 在目标 Host 中，是否能同时使用远端只读发现与本地自动化，并在出站前过滤请求和工具响应？能否在不传路径给模型的情况下授权文件槽位？
- 已声明版本的 Playwright MCP、CLI 或 DevTools MCP 能否用常规动作完成隐藏 input、条件等待、唯一结果下载、路径控制及落盘证明？哪些组合必须降级？
- Nitro 生成的 Worker 能否无损桥接所选协议与 handler，正确传递方法、版本、Origin、状态、流式响应和中断？是否实际需要旧版会话支持或独立 Worker？
- 不改算法时，现有 DOM 可证明到哪一步？最少需要哪些跨语言标识和结果代次才能消除旧件风险？哪些模板覆盖率能由端到端测试证实？
- 在授权的隔离环境中，SSR、边缘注入、缓存、页面切换、服务工作线程和驱动遥测能否满足无广告及最小出站要求？哪些状态可由执行方在选文件之前核实？
- 各设备可接受的输入、像素、并发和超时预算是多少？在相同交付正确性下，B、C 的端到端 Token 和时延差异是否稳定？

## 20. Recommended Next Phase

**INFERRED · 仅建议下一轮验证顺序。** 后续工作需另行立项。本阶段到本文为止，不创建接口、页面标识、执行器或部署。

| 顺序 | 最小验证范围 | 通过条件与停止条件 |
|---|---|---|
| 1. 确认用户承诺和执行权限 | 选一个目标 Host，明确本地位置、授权范围、拒绝处理、回退和交付定义。用匿名合成标记检查模型、驱动和服务分别可见的字段 | 允许在发送前阻断敏感字段，用户可拒绝和撤销。若需把文件或路径交给远端发现服务，停止该路线 |
| 2. 先证明客户端能交付 | 在本地无广告副本手动提供同一份受限步骤，复现 §15 的五个结果与取消、重选、改参、碰撞、拒绝。用 SDK 已测行为作参照 | 目标 Host 能明确证明本轮结果、原件保留、可控目录和下载完成，或如实返回不支持。不能用危险的任意代码动作补齐缺口 |
| 3. 隔离验证发现协议 | 另获授权后，用无文件、无用户数据的固定目录响应比较现有 Nitro 和必要时的独立 Worker。最小覆盖发现、列出、按 ID 获取、结构校验与错误分支 | 记录客户端与服务端真实消息形态、依赖组合和资源开销。仅在目标版本需要时深入旧会话或流式分支。结果不足以定案则继续保留选项 |
| 4. 端到端复验与经济性 | 仅连接已通过前述检查的组合。以压缩和无文件对照试跑 §16，再考虑共用输出的两项图片转换 | 产出脱敏证据、支持与不支持表、失败分类及配对成本。存在越权、错误交付或广告请求时停止扩展。没有可靠测量前不承诺节省比例 |

**INFERRED**　最有价值的下一项证据，是目标用户已经授权的具体 Host 能否复现本机 SDK 的落盘验证，同时保证文件和路径不进入远端发现请求。该证据直接决定可承诺“自动交付”还是仅能“提供流程并协助操作”。

## 21. Source References

### 21.1 仓库证据索引

**CODE-CONFIRMED**　以 §2 标明的工作区为准。本文所用 `P/`、`C/`、`H/`、`R/`、`IC/` 依次对应 `app/pages/`、`app/components/`、`app/composables/`、`app/processing/`、`app/processing/image-compression/`。§5 每个工具都有实际入口，§7 以同一注册行号关联触发点。下表便于从结论定位到第一处证据。

| 复核主题 | 关键入口和符号 | 对应章节 |
|---|---|---|
| 范围、规范与构建 | `AGENTS.md:1–24,50–69`、`README.md:15–41,71–91`、`docs/TOOL_PAGE_COMPONENT_SPEC.md:39–68`、`docs/TOOL_PAGE_SEO_GUIDELINES.md:102–154`、`docs/LLMS_GENERATION.md:1–50`、`package.json:6–128`、`pnpm-lock.yaml:1–16` | §2–3 |
| 请求、运行时、边缘部署 | `nuxt.config.ts:4–50`、`wrangler.jsonc:1–35`、`server/middleware/sensitive-redactor-privacy.ts:3–13`、`server/api/stats/[tool].get.ts:10–36`、安装版本 `h3` 的 `toWebRequest`、`sendWebResponse` | §3、§10、§17 |
| 身份、语言、发现文件 | `app/data/tools.ts:3–81` 的 `Tool`、`ToolId`、`tools`、`canOpenTool`，`app/config/locales.ts:1–16`、`app/composables/useLocalizedTools.ts:16–36`、`app/utils/public-paths.ts:6–32`、`server/utils/sitemap.ts:5–34`、`scripts/lib/llms.mjs:65–151` | §4–7、§13–15 |
| 输入、处理、取消与保存 | `app/components/file/FilePicker.vue:82–184`、`app/components/tools/TransformToolLayout.vue:4–52`、`app/composables/useImageTransformOutput.ts:6–94`、`app/processing/worker-client.ts:26–125`、`app/utils/zip.ts:20–89` | §6–8 |
| Compress Image | `app/pages/image-tools/compress-image.vue:26–109,144–296,319–432` 的 `selectImage`、`compress`、`cancel`、`downloadImage`。`app/processing/image-compression/` 下的 `image.ts:11–183`、`processor.ts:52–130`、`image-compress.worker.ts:19–117`、`png/optimizer.ts:1–22` | §8–9、§15 |
| 隐私、流量、介绍与测试 | `app/plugins/analytics.client.ts:17–76`、`app/components/tools/OpenPixel.client.vue:4–10`、`app/i18n/en.ts:1619–1704`、`app/pages/mcp.vue:2–183`、`app/i18n/mcp.ts:10–87`、`scripts/llms.test.mjs:100–116`。§15.3 列出实际运行的测试文件 | §11–15、§18 |

### 21.2 官方协议和运行环境

**DOC-CONFIRMED**　以下各组外部资料查询日期均为 **2026-12-13（Asia/Shanghai）**。协议按修订号引用，包按 npm 发布元数据核对 `latest` 与依赖，GitHub 链接尽量固定到对应发布提交。未标语义版本的网页为查询时的在线文档或草案。源码行为按 **CODE-CONFIRMED** 处理，网站实测范围以 §15 为限。

| 代号 | 官方资料 | 核对内容 |
|---|---|---|
| M1 | [MCP Versioning](https://modelcontextprotocol.io/specification/versioning) · [Specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28) | Current 修订和适用语义 |
| M2 | [Architecture](https://modelcontextprotocol.io/specification/2026-07-28/architecture) · [Base Protocol](https://modelcontextprotocol.io/specification/2026-07-28/basic) · [Discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover) · [Versioning and Compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning) | Host 隔离、每请求元数据、schema、发现与兼容 |
| M3 | [Streamable HTTP 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) | POST、Origin、镜像头、JSON / SSE、断开和旧版行为 |
| M4 | [Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) · [Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources) · [Prompts](https://modelcontextprotocol.io/specification/2026-07-28/server/prompts) | 发现、参数和结构化结果，资源模板与提示 |
| M5 | [Transports 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Lifecycle 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) | 旧版初始化、GET、会话与终止 |
| M6 | [官方 TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) · [server 2.5.0](https://registry.npmjs.org/@modelcontextprotocol%2fserver/2.5.0) · [client 2.5.0](https://registry.npmjs.org/@modelcontextprotocol%2fclient/2.5.0) · [sdk 1.32.2](https://registry.npmjs.org/@modelcontextprotocol%2fsdk/1.32.2) | v2 拆包、依赖和旧单包。发布时间取 [server 发行记录](https://registry.npmjs.org/@modelcontextprotocol%2fserver) 和 [client 发行记录](https://registry.npmjs.org/@modelcontextprotocol%2fclient) |
| CF1 | [Cloudflare MCP Server](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/) · [Transport](https://developers.cloudflare.com/agents/model-context-protocol/protocol/transport/) | `createMcpHandler`、SDK v2、无状态 Worker、Streamable HTTP |
| CF2 | [agents 0.36.0 发布元数据](https://registry.npmjs.org/agents/0.36.0) | `peerDependencies` 和 `peerDependenciesMeta`，与文档示例分开核对 |
| CF3 | [Workers Streams](https://developers.cloudflare.com/workers/runtime-apis/streams/) · [Static Assets](https://developers.cloudflare.com/workers/static-assets/) | 流式 `Response`、静态资源发布和版本差异 |

### 21.3 官方浏览器工具、标准与流量政策

| 代号 | 官方资料与版本 | 核对内容 |
|---|---|---|
| P1 | [Playwright 1.66.0](https://registry.npmjs.org/playwright/1.66.0) · [Downloads](https://playwright.dev/docs/downloads) · [Download API](https://playwright.dev/docs/api/class-download) | 事件时机、临时文件、`saveAs`、`failure` 与远程连接限制 |
| P2 | [Locator](https://playwright.dev/docs/api/class-locator) · [Input](https://playwright.dev/docs/input) · [FileChooser](https://playwright.dev/docs/api/class-filechooser) · [本机所用 core 1.61.0](https://registry.npmjs.org/playwright-core/1.61.0) | DOM、ARIA、多文件及 chooser 接口 |
| P3 | [Playwright MCP 0.0.87](https://registry.npmjs.org/@playwright%2fmcp/0.0.87) · [发布提交 README](https://github.com/microsoft/playwright-mcp/blob/a01a6ab31664b05cae989d2037fa3aa373002f46/README.md) | 独立工具清单、文件访问、危险执行和目录选项 |
| P4 | [Playwright CLI 0.1.26](https://registry.npmjs.org/@playwright%2fcli/0.1.26) · [发布提交 README](https://github.com/microsoft/playwright-cli/blob/9d4d8e9a9070b2cb3438e64477b2f2674f52bce0/README.md) | 命令、选择器、会话、WebMCP 和多步骤能力 |
| P5 | [共同后端 1.66.0-alpha-2026-12-10](https://registry.npmjs.org/playwright-core/1.66.0-alpha-2026-12-10) · [files.ts](https://github.com/microsoft/playwright/blob/1ae6ed1bd1fd83d54a8b39f1b9a37447871f91a2/packages/playwright-core/src/tools/backend/files.ts#L38-L60) · [tab.ts](https://github.com/microsoft/playwright/blob/1ae6ed1bd1fd83d54a8b39f1b9a37447871f91a2/packages/playwright-core/src/tools/backend/tab.ts#L265-L277) · [response.ts](https://github.com/microsoft/playwright/blob/1ae6ed1bd1fd83d54a8b39f1b9a37447871f91a2/packages/playwright-core/src/tools/backend/response.ts#L368-L372) · [daemon.ts](https://github.com/microsoft/playwright/blob/1ae6ed1bd1fd83d54a8b39f1b9a37447871f91a2/packages/playwright-core/src/tools/cli-daemon/daemon.ts#L25-L35) | 文件对话框、下载自动保存、事件文本和 CLI 后端关系 |
| D1 | [Chrome DevTools MCP 1.16.0](https://registry.npmjs.org/chrome-devtools-mcp/1.16.0) · [发布提交 README](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/8c6159ed34145b0010343e89996c508dbfbdabec/README.md) | 配置、工具分类、实验开关、数据收集与浏览器隔离 |
| D2 | [Tool reference](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/8c6159ed34145b0010343e89996c508dbfbdabec/docs/tool-reference.md) · [input.ts](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/8c6159ed34145b0010343e89996c508dbfbdabec/src/tools/input.ts#L581-L653) | `uid`、`filePaths`、响应文字、等待和保存能力范围 |
| W1 | [Chrome WebMCP](https://developer.chrome.com/docs/ai/webmcp/) · [Imperative API](https://developer.chrome.com/docs/ai/webmcp/imperative-api?hl=en) · [Declarative API](https://developer.chrome.com/docs/ai/webmcp/declarative-api?hl=en) | Chrome 149 起的试验、注册生命周期和表单操作 |
| W2 | [WebMCP 社区草案](https://webmachinelearning.github.io/webmcp/) | `document.modelContext`、工具发现、执行、跨源暴露和安全考虑。持续修订 |
| W3 | [WHATWG HTML File Upload](https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)) · [input.value](https://html.spec.whatwg.org/multipage/input.html#dom-input-value) | 文件选择、文件名模式与脚本设值限制。HTML Living Standard |
| G1 | [Google AdSense Invalid traffic](https://support.google.com/adsense/answer/16737?hl=en) | 自动化来源和发布商责任 |
| G2 | [Google AdSense Program policies](https://support.google.com/adsense/answer/48182?hl=en) | 禁止人为制造展示或点击，包含自动化工具与机器人 |
| G3 | [About Auto ads](https://support.google.com/adsense/answer/9261805?hl=en) · [Set up Auto ads](https://support.google.com/adsense/answer/9261307?hl=en) | 全站代码和自动投放机制。§12 的预加载阻断为本报告建议 |

**证据边界**　官方规范说明允许和要求的行为，发布源码说明特定实现，§15 只证明指定环境中的观测结果。任何一项都不能单独证明每个 Agent 宿主能在用户设备上安全交付文件。
