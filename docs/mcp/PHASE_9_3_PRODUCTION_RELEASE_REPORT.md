# Phase 9.3 · Webify MCP 介绍页与徽章生产发布

**已完成**。北京时间 2026-12-27 14:39:04 切换 100% 生产流量，14:39:49 完成生产 Chrome 验收。访问 [Webify MCP](https://webify.tools/mcp) 可复制提示词、了解本地处理和查看公开工具。当前公开的 **1 个工具** 为 [Compress Image](https://webify.tools/en/image-tools/compress-image)。本次没有提升任何工具的发布资格。

## Release Information

| 项目 | 实际值 |
| --- | --- |
| 生产分支与提交 | `release/mcp-9-3` · [02c0fb602a194bcb3100b61a24c0b4d500090449](https://github.com/webszy/webify.tools/commit/02c0fb602a194bcb3100b61a24c0b4d500090449) |
| 远程 CI | **PASS** · [Webify CI 52068954154](https://github.com/webszy/webify.tools/actions/runs/52068954154)，常规 Core 全部通过，未选择可选 Extended |
| 生产构建 | [build-info.json](https://webify.tools/build-info.json) 与 [Nuxt 清单](https://webify.tools/_nuxt/builds/latest.json) 一致。构建 ID `9f34794d-a0f0-48b8-9ce2-909ae4f947f4`，production，dirty=false |
| Worker | webify-tools #64 · `0f413410-8625-4405-8c78-b54a6d0895b9` |
| Deployment ID | `97176c02-5539-4d69-823f-36af1b826e2b`，Cloudflare created_on 为 `2026-12-27T06:39:04.428017Z` |
| 生产地址 | [介绍页](https://webify.tools/mcp) · [MCP Endpoint](https://webify.tools/api/mcp) |
| 切流前 | #63 · `b6c12881-0310-49da-8cf6-dd603a0968b6`，Deployment `a2b8e58f-78ca-4e72-96e0-bc07066818cd`，构建 `8a2b3936-c23a-4728-9aef-259d721b3ce9` |

使用项目 Wrangler 4.114.0 和 `versions upload`，显式沿用线上 `NUXT_MCP_ENABLED:true`。对照上传前后 11 项绑定、script_runtime、版本注释、远程 Git SHA、构建 ID 和现有流量，确认无并发切换后用 `versions deploy` 分配 100%。1,104 份构建文件通过本地 SHA-256 复核，dry run 压缩包为 2350.53 KiB。没有修改域名、密钥、限流、数据库或其他基础设施。

若出现错误制品、MCP 不可用、未开放工具曝光或 Agent Mode 隔离失效，可在核对线上未再变更后执行 `pnpm exec wrangler versions deploy b6c12881-0310-49da-8cf6-dd603a0968b6@100% --yes`，随后复核部署、构建标识和受影响路径。本次未触发回滚。[Worker 回滚范围](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) 不含外部数据或客户端缓存。

## Acceptance Results

| 项目 | 状态 | 生产证据 |
| --- | --- | --- |
| 介绍页 | PASS | /mcp 和五语规范路径均直接返回 200。SSR 有完整 Hero、连接提示词、三步说明、四项特点、权限与隐私说明、清单及页头页脚 |
| 桌面与手机 | PASS | Google Chrome 159.0.8154.113，1440 × 900 与 390 × 900，横向溢出均为 0。全页截图按内容高度扩展视口。无页面异常、控制台错误或水合错误 |
| Copy Prompt | PASS | 在生产页面点击并读取 Chrome 真实剪贴板，逐字符比对下方英文，显示 Copied! 后恢复 Copy Prompt。确认客户端、浏览器和文件授权说明 |
| 公开清单 | PASS | 一次英文 Discovery 响应复用于服务端内容和浏览器核对。ID、总数、名称、描述、分类、路由、分类计数和普通页面链接均一致，无重复或空分类 |
| MCP Ready | PASS | 普通 Compress Image 仅一个徽章，位于 H1 和简介之间。标题 42px，简介匹配卡片，上传区域无重叠。未开放样本均无徽章 |
| Agent Mode | PASS | Compress Image 的 SSR 和水合后均无徽章和介绍页链接。robots 与 X-Robots-Tag 均为 noindex, nofollow。Cache-Control 为 private, no-store, no-transform |
| 发现与返回 | PASS | 从普通压缩页点击徽章进入 /en/mcp，复制后从 Supported Tools 返回原普通页面。简中文档查看器页脚进入 /zh-cn/mcp，清单保持简中链接。无循环、开发地址或意外 mode 参数 |
| SEO | PASS | 逐入口检查 Title、Description、H1、规范链接、hreflang、robots、OG、Twitter。/mcp 的 canonical 为 /en/mcp。普通页均可索引，[Sitemap](https://webify.tools/sitemap.xml) 只列五个规范 MCP 地址及对应 alternate，无 Agent Mode URL |
| 国际化 | PASS | [English](https://webify.tools/en/mcp)、[简中](https://webify.tools/zh-cn/mcp)、[繁中](https://webify.tools/zh-tw/mcp)、[日本語](https://webify.tools/ja/mcp)、[Español](https://webify.tools/es/mcp) 的 SSR 与本地化资源逐项一致 |
| MCP 服务 | PASS | SDK 协商 2025-11-25。initialize 200、initialized 202、tools/list 200、webify_list_tools 200、webify_get_execution_recipe 200。SDK 独立 GET 流返回基线预期的 405。仅两个原有查询工具。压缩 Recipe 1.0.0、Schema 1、Contract 1，通过部署基线校验器及 URL 对照 |

```text
Connect to Webify MCP at https://webify.tools/api/mcp and use its execution recipes to run tools locally in my browser.
```

## Production Tool Coverage

公开 Discovery、各语言介绍页和徽章理论覆盖均为 **1**。该工具 ID 为 `compress-image`，分类 `image-tools`。生产浏览器实际抽查 5 个不同工具的 6 种页面状态。

| 生产样本 | 模式 | 徽章 |
| --- | --- | --- |
| Compress Image | 英文普通 | 1 |
| Merge PDF、Word Counter、Video Trimmer | 英文普通，生产清单外 | 各 0 |
| Document Viewer | 简中普通，生产清单外 | 0 |
| Compress Image | 英文 Agent Mode | 0 |

生产没有可单独抽查的 disabled 实例。禁用属于本地历史证据，生产实测确认页面集合与公开集合完全相等。没有将公共组件的覆盖范围当作逐工具验收。Chrome 验收上下文拦截统计和站外流量，未尝试浏览器端 MCP 请求。独立 SDK 仅发送握手与公开查询，未执行任何用户文件任务或智能体安装。

## 生产截图

| 场景 | 桌面或手机实测截图 |
| --- | --- |
| 介绍页 | [桌面 1440px](../audits/mcp-production-2026-12-27/landing-desktop.png) · [手机 390px](../audits/mcp-production-2026-12-27/landing-mobile.png) |
| 提示词 | [复制成功](../audits/mcp-production-2026-12-27/copy-success.png) |
| 工具页 | [已支持](../audits/mcp-production-2026-12-27/badge-supported.png) · [未支持](../audits/mcp-production-2026-12-27/badge-unsupported.png) · [Agent Mode](../audits/mcp-production-2026-12-27/agent-no-badge.png) |

## 发布范围和基线

开发工作区在 `main`，经 fetch 核对本地和远程为 [2018944](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)，[基线 CI](https://github.com/webszy/webify.tools/actions/runs/52031349536) 成功。工作区已有 241 个 Git 状态项，其中包括已在本地验收、未发布的图片、文档、文本和视频适配，以及各阶段待发布记录。工作区 Registry 中 1 项 production_verified、32 项 locally_verified。

未找到 `PHASE_9_PRODUCTION_RELEASE_REPORT.md`。依据 [Phase 6 生产报告](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md)、Cloudflare 和线上两份构建标识，实际基线仍为 [cc6be97](https://github.com/webszy/webify.tools/commit/cc6be972e03e2f020380c5014673011217f60ba2)，比当时的 main 少 7 个提交。发布分支直接从此版本检出。未把 main 上的其他适配、GET 说明接口或工作区内的后续 Recipe 一并发布。

1. [8350a6f](https://github.com/webszy/webify.tools/commit/8350a6f7c2a745075ad28ef840ebe63f22850b50) 仅移入 9.1/9.2 及必要兼容改动。生产基线的已有公开目录入口为 `listTools(locale)`，没有后来独立的 Registry 模块或本地候选开关。页面生成器直接读取此方法。公共列表与标题统一使用生成的公开 ID。重新生成 LLMS，仅五语 MCP 段落变化。复核共享标题和 16 个独立标题接入，去掉 ToolsPageTitle 包裹后与原文件逐字相同。
2. [首次 CI](https://github.com/webszy/webify.tools/actions/runs/52067796769/job/160995376078) **FAIL**，退出码 1。常规门禁在 `scripts/svg-animation.e2e.mjs:503` 检出 `es 320 ready` 下 Aceleración 和 Repeticiones 截断，与生产基线已记录的问题相同。该候选没有上线。
3. 用户明确允许该失败复现时附带现有修复。单独移植 `2018944` 的 3 行 CSS，西语且视口不超过 359px 时，SVG Animation 的控件采用单列。除这一项授权例外，其他工具只接入公共标题。未改算法、MCP 协议、Recipe、Agent Mode、数据库、Worker 配置或 CI。
4. 使用冻结锁文件安装依赖，执行生产目录生成一致性检查及目录、翻译、LLMS 专项测试，20/20 通过。部署制品由本机干净检出以 production 构建，CI 构建使用 ci 标记，二者用途分开。Cloudflare 预检、dry run、生产环境变量、兼容日期和标志、静态资源及绑定均核对。远端 D1 只读检查显示无待应用迁移。压缩 Worker 的 SHA-256 仍为 `6f9e06fbb788902376bb86ba43f5a6b21638415e6ea58652a5fbaf3404068c25`，与 #63 相同。

## 验收依据和边界

| 历史范围 | 状态 | 依据 |
| --- | --- | --- |
| 五语言多视口、复制被拒与手动选择 | REUSED EVIDENCE | [Phase 9.1](PHASE_9_1_LANDING_PAGE_REPORT.md) 的浏览器和 SEO 记录，沿用未改变的界面交互 |
| 标题、悬停、键盘、16 组标题与 SEO 对比 | REUSED EVIDENCE | [Phase 9.2](PHASE_9_2_TOOL_BADGE_REPORT.md) 的公共组件与本地布局证据 |
| Compress Image 真实智能体处理 | REUSED EVIDENCE | [Phase 6](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 的生产单工具记录，执行代码和 Recipe 保持原状 |
| 新的客户端安装、整套真实智能体集成、工具业务与算法矩阵、Recovery 扩展检查、完整离线及全站独立 SEO 审计 | NOT RUN | 本次不另行触发。常规 CI 内置的处理、浏览器和发现检查照常执行，无跳过或门禁修改 |

## 文件与发布记录

[线上完整差异](https://github.com/webszy/webify.tools/compare/cc6be972e03e2f020380c5014673011217f60ba2...02c0fb602a194bcb3100b61a24c0b4d500090449) 共 51 个文件。以下清单直接取自该 Git 区间。

```text
app/components/McpReadyBadge.vue
app/components/tools/PageTitle.vue
app/components/tools/TransformToolPage.vue
app/data/mcp-public-tools.generated.json
app/i18n/catalog.test.ts
app/i18n/en.ts
app/i18n/es.ts
app/i18n/ja.ts
app/i18n/mcp.ts
app/i18n/zh-cn.ts
app/i18n/zh-tw.ts
app/pages/document-tools/document-viewer.vue
app/pages/document-tools/merge-pdf.vue
app/pages/document-tools/split-pdf.vue
app/pages/image-tools/app-icon-alpha-remover.vue
app/pages/image-tools/compress-image-to-target-size.vue
app/pages/image-tools/compress-image.vue
app/pages/image-tools/crop-image.vue
app/pages/image-tools/svg-animation-presets.vue
app/pages/image-tools/svg-optimizer.vue
app/pages/mcp.vue
app/pages/metadata-tools/exif-viewer.vue
app/pages/privacy-tools/screenshot-redactor.vue
app/pages/text-tools/file-text-count.vue
app/pages/text-tools/word-counter.vue
app/pages/video-tools/video-contact-sheet.vue
app/pages/video-tools/video-frame-extractor.vue
app/pages/video-tools/video-mute.vue
app/pages/video-tools/video-thumbnail.vue
app/utils/public-mcp-tools.ts
app/utils/structured-data.ts
docs/LLMS_GENERATION.md
docs/audits/mcp-badge-2026-12-27/en-1440.png
docs/audits/mcp-badge-2026-12-27/en-390.png
docs/audits/mcp-landing-2026-12-27/en-1440.png
docs/audits/mcp-landing-2026-12-27/en-390.png
docs/audits/mcp-landing-2026-12-27/zh-cn-390.png
docs/mcp/PHASE_9_1_LANDING_PAGE_REPORT.md
docs/mcp/PHASE_9_2_TOOL_BADGE_REPORT.md
package.json
public/llms-full.txt
public/llms.txt
scripts/check-geo.mjs
scripts/check-seo.mjs
scripts/generate-mcp-cards.mjs
scripts/lib/llms.mjs
scripts/llms.test.mjs
scripts/mcp-poc/landing-page.e2e.mjs
scripts/mcp-poc/tool-badge.e2e.mjs
scripts/mcp-worker.mjs
server/services/mcp/catalog.test.ts
```

主分支以 [08a5255](https://github.com/webszy/webify.tools/commit/08a52559edff880b59c416f7bbfbfcda5bf2c216) 同步 9.1 和 9.2，沿用 main 已有的 `listTools(locale, false)`、卡片生成器和 GET 指引。混合修改按 9.1 起点摘要拆分，保留其他阶段未提交内容。主分支集成提交与线上 SHA 分开记录。

验收后更新 README.md 的 MCP 进度、app/data/changelog.ts、app/data/token-usage.ts、app/i18n/changelog.ts、本报告及六张生产截图。按北京时间 2026-12-27 记入 9.1、9.2 两项，分别沿用原开发用量，Changelog 与翻译测试 18/18 通过。本地 docs/changelog-pending.json 只移除已发布的徽章记录和对应 Token，其余待发布项未随版提交。登记发生于切流后，线上 #64 不包含事后生成的记录，未为此再次部署。

没有遗留的本次生产阻塞项。生产仅公开一个工具，线上 GET 流与主分支较新的 GET 文本指引有版本差异，服务访问使用 POST。后续发布仍需核对实际生产基线、保留服务开关并单独验收候选工具。本阶段到此结束。

## Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase93-production-release-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。最终统计截至北京时间 2026-12-27 14:53:19，包含[主分支 CI](https://github.com/webszy/webify.tools/actions/runs/52070429567) 通过后的收尾核对，不含后续登记用量。Input 已含 Cached，Total 为 Input 加 Output。9.3 的发布用量通过一条共享记录关联介绍页与徽章，当日只计一次，9.1 和 9.2 的原开发用量保持不变。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 17,474,574 | 27,431 | 17,344,573 | 17,502,005 |
| 三份协作会话合计 | 4,420,075 | 12,615 | 4,317,190 | 4,432,690 |
| 本阶段合计 | 21,894,649 | 40,046 | 21,661,763 | 21,934,695 |
