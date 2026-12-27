# Phase 9.1 · Webify MCP 介绍页面

## 1. 页面实现

在 [现有页面](../../app/pages/mcp.vue) 上完成升级。首次访问即可看到连接提示词和实际支持数量。用户可以先查看支持范围，再自行把提示词粘贴到智能体对话框。未创建第二个介绍页，未改动工具处理、Agent Mode、发布资格、MCP 协议或全站导航。

2026-12-27 本地开发，`main` 和 `origin/main` 均指向 `201894429da00a5135fe97fc8ecae6d89a0c23e4`。开始时已有 206 个工作区状态项。变更清单按 `.cache/p91/before.sha` 对照本次起点。已核对项目指引、页面和 SEO 规范、Remote MCP Server、Execution Recipe、工具和语言注册表、公共页面与样式。本地未发现 `PHASE_9_PRODUCTION_RELEASE_REPORT.md`。

## 2. 实际路由

| 语言 | 正式路径 | 说明 |
| --- | --- | --- |
| English | `/en/mcp` | `/mcp` 也直接返回英文，规范地址为 `/en/mcp` |
| 简体中文 | `/zh-cn/mcp` | 沿用站点语言切换及本地化普通工具地址 |
| 繁體中文 | `/zh-tw/mcp` | 同上 |
| 日本語 | `/ja/mcp` | 同上 |
| Español | `/es/mcp` | 同上 |

## 3. 页面结构

1. Hero 在唯一的 H1 中显示 Webify MCP 和本地化主标题。英文主标题为 “Your AI agent. Your browser. Your files.”。首屏包含跳往工具清单的站内链接及当前数量。
2. One-Prompt Setup 在桌面端与 Hero 并排，窄屏依次展示。按钮仅在点击时调用 `navigator.clipboard.writeText`，成功反馈约 2.2 秒后复位，失败时明确提示手动选择和复制。语言切换或离开页面会清除反馈，过期回调不能改写新页面状态。
3. How It Works 依次介绍智能体发现工具、Webify MCP 提供操作步骤、浏览器本地执行并取回结果。
4. Why Webify MCP 用四张卡片说明浏览器本地处理、无需单独运行 Webify 脚本、结构化指导和人机共用工具。
5. Supported Tools 按站点真实分类显示公开工具、各分类数量与总数。卡片展示本地化名称、描述和现有图标，链接到当前语言的普通页面。
6. 保持公共 Footer 和原有 Webify MCP 入口。未改动 Header、首页、Dockbar 或其他工具页。

## 4. 最终连接提示词

五个语言版本共用下面一行英文，页面展示、按钮写入和 LLMS 文档使用同一个值。

```text
Connect to Webify MCP at https://webify.tools/api/mcp and use its execution recipes to run tools locally in my browser.
```

## 5. MCP Endpoint 与权限

规范端点为 `https://webify.tools/api/mcp`，复用 [mcpEndpoint](../../app/i18n/mcp.ts)。复制成功仅表示剪贴板写入成功。客户端须支持 MCP、浏览器和本地文件访问，并可能独立请求连接和文件授权。页面不会自动安装、启动智能体、读取剪贴板、选择文件、写入配置或调用 MCP JSON-RPC。普通页面沿用站点现有隐私和统计策略，没有新增埋点。

## 6. 动态工具来源

[原有 Cards 生成脚本](../../scripts/generate-mcp-cards.mjs) 在服务端卡片生成后调用 [listTools(code, false)](../../server/services/mcp/catalog.ts)，按语言仅输出公开工具 ID 至 [页面清单](../../app/data/mcp-public-tools.generated.json)。由现有查询统一执行资格、可用性、卡片与 Recipe 校验。未在页面复制发布条件，页面数据不包含私有卡片、状态或 Recipe。

页面通过 `useLocalizedTools` 与 `useLocalizedCategories` 取得站点文案、图标、链接和分类顺序，过滤空分类。服务端首屏和客户端路由共用生成清单。变更发布范围时，沿用 `pnpm generate:mcp-cards`、`pnpm generate:llms` 和正常构建发布流程。生成器的 `--check`、Catalog、GEO 和 Worker 检查可发现清单偏离。

## 7. Registry 与页面一致性

五语清单与生产查询逐项一致。SSR 和客户端均核对 ID、数量和普通路由，SSR 另核对分类、名称及描述。没有页面端 MCP 请求。隔离副本中模拟状态变化，重新执行同一生成器，分别得到 2 项公开、全部禁用后 0 项、另一个候选处于 implemented 或 locally_verified 时仅原有 1 项。五语均随生产查询变化，最终恢复原始快照。工程实际注册表、状态和服务端卡片没有内容改动。见 `.cache/p91/simulation.log`。

## 8. 当前实际展示

**1 个工具、1 个分类。** Image Tools 中的 [Compress Image](../../app/pages/image-tools/compress-image.vue) 对应 `compress-image`。另外 32 项仅具本地资格。总数由本次仓库的生产 Discovery 口径确定。没有按预估的 34 项补齐，也没有根据本机测试可见性扩大范围。

## 9. 国际化

英文、简中、繁中、日语和西班牙语均覆盖页面标题、摘要、提示词使用方法、兼容性与授权提醒、复制反馈、三步流程、四项特点和清单标题。工具文案来自原站点字典。端点的纯文本 GET 使用独立保留的原文，避免页面删去开发者安装教程时影响旧客户端。五语响应头和文本与修改前快照逐字节相同。

## 10. SEO 与 GEO

- 英文 Title 为 “Webify MCP – Local Browser Tools for AI Agents”。
- 英文 Description 为 “Connect your AI agent to Webify and process images, videos, PDFs, and more locally in your browser using MCP execution recipes.”。
- 沿用 `usePageSeo` 的 canonical、五种语言 hreflang、x-default、OG、Twitter 和 `index, follow`。WebPage JSON-LD 名称与完整 H1 一致。主文案、提示词和支持列表均在 SSR HTML 中。
- Sitemap 继续收录五个规范语言地址，排除英文短路径和 Agent URL。实际访问对应工具的 Agent Mode，五语均保留 `noindex, nofollow` 及 `private, no-store, no-transform`。
- 通过生成器更新 `llms.txt` 与 `llms-full.txt`。完整文档使用同一生产查询取得普通页面链接。开发服务返回的两个 UTF-8 文档与生成文件一致。

## 11. 页面截图

真实 Google Chrome 159.0.8154.113。响应式检查视口高度为 900 px。全页留档时按页面实际高度扩展视口，使固定 Dock 位于底部，保留站点布局。只隐藏开发工具悬浮控件。

[英文桌面 1440 px](../audits/mcp-landing-2026-12-27/en-1440.png) · [英文移动 390 px](../audits/mcp-landing-2026-12-27/en-390.png) · [简中移动 390 px](../audits/mcp-landing-2026-12-27/zh-cn-390.png)

![Webify MCP 桌面页面](../audits/mcp-landing-2026-12-27/en-1440.png)

![Webify MCP 简体中文移动页面](../audits/mcp-landing-2026-12-27/zh-cn-390.png)

## 12. 公共组件与边界

复用默认布局、SiteHeader、SiteFooter、HomeDockbar、ContentPageCard、UButton、UIcon、NuxtLink、站点字体和语义色。紧凑工具链接沿用 `tool-card`、`tool-icon` 和 `tool-count`，无需额外热度或徽章。原有复制按钮绑定其他工具专属提示文案，因此采用相同 Clipboard API，在本页处理定时反馈。项目配置关闭独立色彩模式，本次没有引入新的主题或 UI 依赖。

## 13. 文件变更清单

| 范围 | 文件 |
| --- | --- |
| 页面与公开数据 | `app/pages/mcp.vue`、`app/data/mcp-public-tools.generated.json`、`app/utils/structured-data.ts` |
| 国际化 | `app/i18n/` 下的 `en.ts`、`zh-cn.ts`、`zh-tw.ts`、`ja.ts`、`es.ts`、`mcp.ts`、`catalog.test.ts` |
| 端点说明与目录测试 | `server/services/mcp/guide.ts` 仅调整文案导入，另更新 `server/services/mcp/catalog.test.ts` |
| 生成及验收 | `scripts/generate-mcp-cards.mjs`、`scripts/check-seo.mjs`、`scripts/check-geo.mjs`、`scripts/lib/llms.mjs`、`scripts/llms.test.mjs`、`scripts/mcp-worker.mjs`、`scripts/mcp-poc/landing-page.e2e.mjs` |
| 文档与证据 | `docs/LLMS_GENERATION.md`、`public/llms.txt`、`public/llms-full.txt`、本报告和第 11 节所列 3 张截图 |

## 14. 执行的测试与结果

开发地址为 `http://127.0.0.1:3019`，规范源设为 `https://webify.tools`。以下验收命令均退出 0，日志和退出码保存在本机 `.cache/p91/`。SEO 与 GEO 使用项目原有站点检查，未重跑各工具的业务功能矩阵。

| 检查 | 结果 | 本机证据 |
| --- | --- | --- |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 通过，最终构建编号 `d5bcff3f-5f01-446a-86de-74138928d55d` | `lintFinal`、`typeFinal`、`buildFinal` |
| `pnpm generate:mcp-cards` 及 `--check` | 公开 ID 生成和一致性检查通过，服务端卡片内容不变 | `cards`、`cardscheck` |
| Node 定向测试 `app/i18n/catalog.test.ts`、`server/services/mcp/catalog.test.ts`、`server/utils/sitemap.test.ts`、`app/utils/structured-data.test.ts` | 翻译 7/7，目录、Sitemap 和 JSON-LD 共 16/16 | `translateFinal`、`units` |
| HTTP GET 指引测试、历史正文和响应头对照 | 2/2 通过，五语原文未变 | `copy-http`、`copy-get` |
| `pnpm test:mcp:worker` | 本地 Worker 开关、协议兼容性和介绍页 SSR 检查通过 | `workerFinal.json` |
| `pnpm dev` 和 [Chrome 验收脚本](../../scripts/mcp-poc/landing-page.e2e.mjs) | 6 个 SSR 入口、5 语 × 1440/768/390/320 px 共 20 例通过。零横向溢出、页面异常或浏览器端 MCP 请求 | `screens/results.json`、`chrome2` |
| 复制与手动选择 | 每种语言均核对完整英文、成功提示、定时恢复、拒绝反馈及三击选中原文。测试拦截 Clipboard API，未读写用户真实剪贴板 | `screens/results.json` |
| 导航和隔离 | 五语实际点击清单跳转、普通工具链接及 Footer 返回。对照 Agent SSR 禁索引及禁缓存，实际获取两份 LLMS 文档并核对内容 | `routes` |
| `pnpm check:seo` | 303/303 页面语言组合、512/512 重定向、295 个 Sitemap URL、14/14 无效路由均通过 | `seo.json` |
| `pnpm check:geo`、`pnpm check:llms`、`pnpm test:llms` | 300/300 渲染组合通过，生成文件一致，LLMS 测试 9/9 | `geoFinal.json`、`llmsFinal`、`llmsTestFinal` |

可用下列命令在已启动的本机开发服务上复查页面。命令行参数只接受回环地址。

```sh
WEBIFY_TEST_CANONICAL=https://webify.tools node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/landing-page.e2e.mjs http://127.0.0.1:3019
```

前置诊断中，标准输入方式启动的 Node 脚本与 alias loader 子线程组合触发 `ERR_INPUT_TYPE_NOT_ALLOWED`，退出 1。改用独立模块或去掉该参数后，快照对照和查询正常。首轮截图显示全页捕获会把固定 Dock 留在原视口底部，遮挡长图中段，已调整截图视口并复查。另优化了日语标题折行，补充粘贴位置提醒。没有修改 Dock 或降低断言。

## 15. 限制与发布状态

页面显示构建时的生产支持清单，不探测线上服务健康度。正式 Worker 的 MCP 总开关独立于注册资格，仓库默认关闭，实际启用由部署配置决定。当前清单只有 Compress Image，Hero 中的文件类型描述站点能力，具体可用工具以清单为准。没有进行线上连接、完整智能体安装或真实系统剪贴板授权测试。第三方智能体本身的访问权限和数据处理策略由其客户端决定。

构建保留已有的大分块和插件耗时提示。未修改现有 CI 门禁、执行远程 CI、推送 Git、部署或更改 Changelog。按要求未重复 MCP Recipe 全量、工具业务、真实智能体及 Recovery 矩阵。

## 16. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase91-landing-page-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 14:04:03，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 10,339,165 | 24,288 | 10,199,864 | 10,363,453 |
| 三份协作会话合计 | 8,157,526 | 18,619 | 7,974,162 | 8,176,145 |
| 本阶段合计 | 18,496,691 | 42,907 | 18,174,026 | 18,539,598 |
