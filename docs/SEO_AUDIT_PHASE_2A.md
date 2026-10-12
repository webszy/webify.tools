# Webify.tools — Technical SEO Audit & Fix (Phase 2A)

审计日期：2026-10-12（Asia/Shanghai）。本轮代码修复已完成，**未部署、未提交 Google/Bing 站长平台**。

## 验证范围与环境

- Nuxt 4.5.2、Vue 3.5.40、Nitro 2.13.4；使用 SSR 与 `cloudflare-module`，沿用现有 `useSeoMeta` / `useHead`，没有安装 SEO 模块。
- 支持 en、zh-cn、zh-tw、ja、es；HTML/hreflang 代码分别为 en、zh-CN、zh-TW、ja、es。默认语言为 en。
- 本轮开始时共有 11 个已上线工具、6 个待上线工具。可索引集合为首页、About、Privacy、Terms、6 个分类与 11 个工具：21 个路径 × 5 种语言 = 105 个 URL。
- 先读取线上 HTTP 响应和源码，再输出审计清单，随后修改确认存在的问题。线上与本地结果在下文分别标明。
- 用户确认另一项任务同时修改工作区，包含 JSON-LD、Facts、FAQ 等内容。本轮保留这些改动，不把它们计入 Phase 2A。
- 最终 Phase 2A 验证在 `/tmp/webify-phase2a-verification-01a12fe4` 完成：Git 基线 + 保存的 Phase 1 修改 + 本轮修复。副本排除了并行任务加入的 JSON-LD 调用、FAQ 配置与相关测试，复用现有依赖，未安装新依赖。
- 本地生产预览使用 Wrangler 4.114.0，仅监听 `127.0.0.1:8788`，所有绑定均为 local；通过 `NUXT_PUBLIC_SITE_URL=https://webify.tools` 核对正式 URL。检查服务端原始 HTML，不依赖浏览器执行 JavaScript 后的 DOM。

## A. SEO 审计结果

| 检查项 | 原始状态 | 修改情况 | 验证结果 |
|---|---|---|---|
| Sitemap | 正常。线上 200、合法 XML、正式 HTTPS 域名、105 个唯一 URL。按 ready + indexable 过滤工具，排除 Coming Soon、退款占位页、旧地址及参数 URL；没有 lastmod | 保留 XML 生成方式、响应格式、缓存与 URL 集合。将索引资格判断抽到现有公共路径工具，供 Sitemap 和 Head 共用 | 本地逐一请求全部 105 个原始 URL：均为 200，单一自引用 canonical、index/follow，无冲突 X-Robots-Tag；Sitemap 与页面语言关联一致 |
| Robots | 正常。线上返回 `text/plain`、200，`User-agent: *` / `Allow: /`，Sitemap 声明正确；没有 HTML 回退 | 无修改。保留当前抓取及 AI 爬虫策略 | 线上与 Phase 2A 生产预览内容一致；无全站 Disallow。Cloudflare 控制台规则仍需人工确认 |
| Canonical | 每页已有正确的绝对 HTTPS、自语言 canonical；参数已剔除且没有重复标签。首页 `/en` 和工具尾斜杠变体仍为 200 | 沿用现有 canonical 生成器。按现有策略补齐路径 301：首页保留尾斜杠，其余公开页面去掉尾斜杠；保留参数与 hash | 140 个页面语言组合通过单一 canonical 检查；267 个尾斜杠及旧路径跳转用例直接到达正确页面。线上 HTTP→HTTPS、www 问题列入 E |
| Hreflang | 正式页面关联正常，包含自身、五种语言及英文 x-default；但 6 个待上线工具和未发布退款页仍生成指向 noindex 页的语言关联 | Head 与 Sitemap 使用同一索引资格判断；移除这些 noindex 页面上的 hreflang 与 OG locale alternates，保留自引用 canonical 和 noindex | 105 个可索引页面均有 6 个正确且互相对应的链接；35 个 noindex 页面均无 hreflang/OG alternate；无 404 或重定向目标 |
| Meta | 主要页面的 Title、Description、H1、HTML lang 已由 SSR 输出。线上仍是 Phase 1 之前的首页/分类文案；5 个预留工具页面仅有空白占位内容 | 保留正确 Meta 与页面 UI。Phase 1 文案修改继续保留。校验脚本增加唯一 Title/H1、翻译对应及 X-Robots-Tag 检查；空白 noindex 预留路由不强行增加可见标题 | 140 个组合均通过：主要页面标题/描述对应主题，五种语言匹配，无重复或冲突 Head；25 个空白预留语言页面维持 noindex、无 H1，不作为主要索引页面 |
| Indexability | 正式页面为 200 + index/follow；Coming Soon 与退款占位页为 200 + noindex，已排除 Sitemap；404 正常。部分未加语言前缀的旧工具地址需要两次跳转 | 保留工具状态、预留路由与 404 行为。旧抽帧/元数据地址先解析正式工具目标再添加默认语言；旧 PDF 地址直接跳到对应语言的 Document Tools，包括带尾斜杠的已注册工具旧地址 | 140/140 页面组合、267/267 直接 301、14/14 无效路径检查通过；无测试发现的重定向循环。未验证搜索引擎实际收录状态 |

### 保留的正确实现

- Sitemap 工具 URL 来自工具注册表，没有另一份手工工具列表；没有添加构建时间 lastmod。
- Canonical 保持每个工具、分类和语言自己的地址，不统一指向首页或英文版本。
- 语言切换沿用现有 `switchLocalePath`；测试覆盖所有支持语言的工具路径、query 与 hash 保留。
- Sitemap、robots 路由继续使用 runtime config 的站点 URL。虽然仓库部署模板保留开发用 localhost，线上响应已正确使用 `https://webify.tools`，因此未推断线上 origin 错误，也未改写认证、数据库或支付配置。
- 公开 HTML 页面与认证/账单 API 分开；API 沿用现有身份校验，不进入 Sitemap。仓库没有公开管理页面。本轮未新增 API Disallow 或修改 AI 爬虫授权。
- Phase 1 的开源承诺移除及所有工具卡片统一显示 `🔥 -` 已保留。

## B. Phase 2A 实际文件变更

下面只列本轮写入的文件及本轮修改原因；同一文件中并行任务写入的 FAQ、JSON-LD 等内容不属于这些变更。

| 文件 | 本轮修改原因 |
|---|---|
| [app/composables/usePageSeo.ts](/Volumes/Development/Workspace/webify.tools/app/composables/usePageSeo.ts) | 根据统一索引资格输出 hreflang 和 OG locale alternates；不改 JSON-LD |
| [app/utils/public-paths.ts](/Volumes/Development/Workspace/webify.tools/app/utils/public-paths.ts) | 在现有公共路径配置中集中 ready + indexable 判断；复用旧工具别名列表 |
| [server/utils/sitemap.ts](/Volumes/Development/Workspace/webify.tools/server/utils/sitemap.ts) | 复用公共索引资格；保留原 XML 渲染方式与路由 |
| [app/middleware/locale.global.ts](/Volumes/Development/Workspace/webify.tools/app/middleware/locale.global.ts) | 合并工具别名、默认语言与路径规范化为一次 301；保留不支持语言的 404 |
| [app/utils/locale.ts](/Volumes/Development/Workspace/webify.tools/app/utils/locale.ts) | 新增与现有 canonical 尾斜杠策略一致的路径规范化，保留 query/hash |
| [app/utils/legacy-document-redirects.ts](/Volumes/Development/Workspace/webify.tools/app/utils/legacy-document-redirects.ts) | 旧 PDF 未加语言地址直接指向英文正式页；为已注册文档工具的旧地址尾斜杠补齐直接跳转；目标均复用工具注册表，保留参数 |
| [app/utils/locale.test.ts](/Volumes/Development/Workspace/webify.tools/app/utils/locale.test.ts) | 验证尾斜杠规则、首页规范路径、参数与 hash 保留 |
| [app/utils/legacy-document-redirects.test.ts](/Volumes/Development/Workspace/webify.tools/app/utils/legacy-document-redirects.test.ts) | 验证旧地址直接指向对应工具、语言与参数不丢失 |
| [server/utils/sitemap.test.ts](/Volumes/Development/Workspace/webify.tools/server/utils/sitemap.test.ts) | 验证 Sitemap/语言关联资格一致，排除 coming 和非 indexable 工具 |
| [scripts/check-seo.mjs](/Volumes/Development/Workspace/webify.tools/scripts/check-seo.mjs) | 扩展现有 HTTP 校验：Title/H1 唯一性、noindex 语言链接、X-Robots-Tag、全部 Sitemap 原始 URL、直接跳转、404，以及可选 JSON 结果输出 |
| [docs/SEO_AUDIT_PHASE_2A.md](/Volumes/Development/Workspace/webify.tools/docs/SEO_AUDIT_PHASE_2A.md) | 本报告，记录环境、证据、文件归属与人工检查项 |

未修改工具处理/转换/导出逻辑、工具状态、正式工具 URL、首页布局、Dock、语言 URL 策略、分析或支付系统。未开发工具、SEO 落地页、FAQ 或 JSON-LD。共享工作区中的 FAQ、Facts、JSON-LD 与其翻译由用户确认的另一任务写入。

本轮独立代码 diff：[Phase 2A patch](/tmp/webify-phase2a-only.patch)，用于区分共享文件中的并行修改；不包含 Phase 1、FAQ 或 JSON-LD 改动。

## C. URL 验证

### C1. 修复后的本地生产预览

以下 URL 为核对的正式地址，**实际 HTTP 请求发送到本地 `127.0.0.1:8788`，不是线上修复已生效的证明**。

“6 个关联”表示 en、zh-CN、zh-TW、ja、es 和 x-default；各语言 URL 对应相同语义页面，x-default 指向英文版本。“允许索引”仅指响应具备索引资格，不代表已经被 Google/Bing 收录。

| 核对 URL | HTTP | Canonical | Hreflang | 索引状态 |
|---|---|---|---|---|
| `https://webify.tools/en/` | 200 | `https://webify.tools/en/` | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/zh-cn/` | 200 | `https://webify.tools/zh-cn/` | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/en/image-tools/compress-image` | 200 | 同左，无参数 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/zh-cn/image-tools/compress-image` | 200 | 同左，中文自身地址 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/en/video-tools` | 200 | 同左 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/es/about` | 200 | 同左 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/zh-tw/privacy` | 200 | 同左 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/ja/terms` | 200 | 同左 | 6 个关联，包含自身 | index, follow |
| `https://webify.tools/en/document-tools/document-viewer` | 200 | 同左，保留预留路由 | 无 | noindex；不进入 Sitemap |
| `https://webify.tools/en/refund-policy` | 200 | 同左 | 无 | noindex；不进入 Sitemap |
| `https://webify.tools/en/image-tools/seo-audit-missing-tool` | 404 | 不适用 | 不适用 | 404，不可索引 |
| `https://webify.tools/fr/image-tools/compress-image` | 404 | 不适用 | 不适用 | 不支持语言，404 |
| `https://webify.tools/sitemap.xml` | 200，application/xml | 不适用 | 每条记录 6 个关联 | 105 个规范 URL |
| `https://webify.tools/robots.txt` | 200，text/plain | 不适用 | 不适用 | 允许抓取，指向正式 Sitemap |

首页、工具、分类、About、Privacy、Terms 的五种语言均核对了 Title、Description、H1、lang、canonical、hreflang 和状态码；可索引页面还核对了响应头 X-Robots-Tag。

代表性 SSR 内容：

| 路径 | lang | Title | H1 |
|---|---|---|---|
| `/en/` | en | Webify.tools — Browser Tools | Image, video & PDF tools. Right in your browser. |
| `/zh-cn/` | zh-CN | Webify.tools — 浏览器工具 | 图片、视频与 PDF 工具。就在浏览器中。 |
| `/en/image-tools/compress-image` | en | Compress Image \| Webify.tools | Compress Image |
| `/zh-cn/image-tools/compress-image` | zh-CN | 压缩图片 \| Webify.tools | 压缩图片 |
| `/en/video-tools` | en | Video Tools \| Webify.tools | Video Tools |

路径/参数抽查结果：

| 请求路径 | 本地响应与目标 |
|---|---|
| `/` | 301 → `/en/` → 200 |
| `/en?utm_source=seo-audit` | 301 → `/en/?utm_source=seo-audit` → 200 |
| `/en/image-tools/compress-image/?utm_source=seo-audit` | 301 → 无尾斜杠、保留 query 的工具页 → 200 |
| `/en/image-tools/compress-image?utm_source=seo-audit` | 200；canonical 无 query |
| `/video-tools/extract-video-frames?utm_source=seo-audit` | 301 → `/en/video-tools/video-frame-extractor?utm_source=seo-audit` → 200 |
| `/metadata-tools/remove-metadata?utm_source=seo-audit` | 301 → `/en/privacy-tools/remove-metadata?utm_source=seo-audit` → 200 |
| `/pdf-tools/merge-pdf?utm_source=seo-audit` | 301 → `/en/document-tools/merge-pdf?utm_source=seo-audit` → 200 |
| `/en/pdf-tools/merge-pdf/?utm_source=seo-audit` | 301 → `/en/document-tools/merge-pdf?utm_source=seo-audit` → 200 |
| `/zh-cn/pdf-tools/split-pdf?utm_source=seo-audit` | 301 → `/zh-cn/document-tools/split-pdf?utm_source=seo-audit` → 200 |

跳转用例覆盖未加语言的公开页、旧工具别名、所有语言的尾斜杠变体、旧 PDF 分类与已注册文档工具地址，并覆盖旧地址与尾斜杠同时出现的组合。每个用例检查一次 301 后目标直接返回 200；不把任意不存在的旧通配路径承诺为有效工具。

### C2. 线上审计时实际观察

- `https://webify.tools/sitemap.xml`：200、有效 XML、105 个 URL，全部使用正式 HTTPS 域名；`robots.txt`：200、有效纯文本、正式 Sitemap 声明。
- 原有线上全量校验：115/140 页面语言组合通过、40/40 原有跳转通过、105 个 Sitemap 条目通过。25 个失败均为尚未部署的 Phase 1 分类 Title/Description 与工作区文案不同，没有出现该次校验中的 HTTP 状态失败。
- 英文/简体中文首页、同语言的 Compress Image、Video 分类、日文抽帧、西班牙语 About、繁体中文 Privacy、日文 Terms 均抽查到 200、正确 HTTPS 自语言 canonical、6 个 hreflang 和 index/follow。
- 线上 Document Viewer 与退款占位页仍为 200 + noindex，并仍有 6 个 hreflang；尾斜杠变体仍为 200；旧未加语言的工具地址仍存在跳转链。这些修复未部署，不能表述为线上已修好。
- 线上不存在的工具、分类、随机路径、不支持语言路径抽查均为 404。
- `http://webify.tools` 返回相对地址 `/en/` 的 301；`http://webify.tools/en/image-tools/compress-image?utm_source=seo-audit` 返回 200、canonical 为 HTTPS，没有强制跳到 HTTPS。
- 两次 `https://www.webify.tools` 路径请求均在 TLS 握手阶段失败（curl 35），没有可核验的 HTTP 重定向响应。原因需要从 DNS、证书和边缘规则确认。

## D. 实际测试结果

### Phase 2A 副本最终结果

直接执行 `package.json` 中现有脚本的同等命令，避免 pnpm 为临时副本触发安装；依赖仍使用项目现有版本。

| 检查 | 结果 |
|---|---|
| typecheck | 通过，退出码 0 |
| lint | 通过，退出码 0 |
| build | 通过，退出码 0，Nuxt SSR / Cloudflare module 生产构建 |
| test:unit | 179/179 通过，0 跳过、0 失败 |
| test:components | 21/21 通过，0 跳过、0 失败 |
| check:seo（生产 HTTP） | 140/140 页面语言组合、267/267 跳转、105/105 Sitemap 原始 URL、14/14 404 通过 |

最终 HTTP 输出：

```text
SEO audit: 140/140 page/language combinations and 267/267 redirects passed.
Sitemap audit: 105 URLs checked against page canonicals, robots, and hreflang.
Invalid route audit: 14/14 HTTP 404 responses passed.
```

临时证据文件（供本次会话复核）：[完整 HTTP JSON](/tmp/webify-phase2a-http-results.json)、[HTTP 日志](/tmp/webify-phase2a-http.log)、[类型检查](/tmp/webify-phase2a-typecheck.log)、[Lint](/tmp/webify-phase2a-lint.log)、[Build](/tmp/webify-phase2a-build.log)、[单元测试](/tmp/webify-phase2a-unit.log)、[组件测试](/tmp/webify-phase2a-components.log)。

复核方式：启动当前项目的本地 Wrangler 生产预览并设置正式站点 URL，然后执行 `check:seo <本地预览 origin> https://webify.tools [可选 JSON 输出路径]`。共享工作区已包含另一任务的 FAQ，因此其完整 URL 数量与本报告的 Phase 2A 基线可能不同。

### 共享工作区观察与未执行项

- 已实际运行共享工作区 `pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm test:unit`、`pnpm test:components`。Facts 类型定义更新后，类型检查、Lint 和 Build 均通过；组件测试 21/21 通过。
- 最近一次共享工作区单元测试记录为 178/179，通过之外的失败是并行 FAQ 测试先于 `faq.seoTitle` 文案写入。用户已确认并行任务；没有为此删除 FAQ、测试或其他任务代码。共享工作区继续变化，**本报告不宣称其最终整仓检查已经通过**。
- 未执行线上部署、GSC/Bing 提交、Cloudflare 配置修改。未执行本轮未改动的独立视频、图片、PDF 等处理专项测试；相关工具处理逻辑不在本轮变更范围。

## E. 待人工确认项

| 项目 | 已有证据 / 尚需确认 |
|---|---|
| Cloudflare Redirect Rules / HTTPS | 已确认 HTTP 工具页仍可直接返回 200。检查 HTTPS 强制规则和重定向优先级，保证协议规范化；仓库未新增一套域名级跳转 |
| www 的 DNS / TLS / 跳转 | 本次 www TLS 请求失败。确认是否配置 DNS 与证书，再确认到正式非 www 域名的 301/308，并保留路径与参数 |
| Cloudflare Bot / WAF / Managed Rules | 普通请求可访问，但没有读取控制台；Googlebot/Bingbot 是否会被挑战或阻断需要从规则与日志确认 |
| Cloudflare 最终 robots 响应 | 本次线上内容与应用一致；控制台中是否启用托管 robots、边缘覆盖或缓存改写仍未确认 |
| Worker 部署环境 | 线上 origin 已正确；核对最终 Worker 的正式环境变量、域名路由与开发模板的区别，不把 localhost 模板直接用于正式部署 |
| Google Search Console | 未访问；核实 Sitemap 状态、抓取、实际收录、Google 选择的 canonical、多语言与 noindex 排除情况 |
| Bing Webmaster Tools | 未访问；核实 Sitemap 接收、抓取、收录和 canonical 情况 |
| 并行任务整合 | FAQ、Facts、JSON-LD 不属于 Phase 2A。另一任务结束后，应对共享工作区重新运行完整检查，再由用户决定部署 |

本轮未实施 Phase 2B/2C 内容或 GEO 改造，没有新增 llms.txt，也没有调整 AI 训练爬虫授权。
