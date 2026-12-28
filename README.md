# Webify.tools

Webify 是一组面向日常工作的浏览器工具。文件转换、分析、预览及导出默认在本机完成。加载页面、静态资源和工具打开次数统计仍会发起网络请求。

[工具注册表](app/data/tools.ts) 当前有 **44 个可用工具**。图片 17、文档 10、文本 2、视频 7、隐私 5、元数据 1、开发者 2。[热门工具](app/data/tool-categories.ts) 是聚合入口。支持英语、简体中文、繁体中文、日语及西班牙语。数量变更时按注册表和 `pnpm check:llms` 输出更新。

技术栈包括 Nuxt 4、Vue 3、TypeScript、Nuxt UI、Tailwind CSS、Nitro、Cloudflare Workers 与 D1。计算密集的处理按工具使用 Web Worker、WASM、PDF.js 和 FFmpeg。敏感文本和文件脱敏可主动准备离线资源，视频音量引擎加载后尝试预热缓存。应以对应工具的就绪状态为准。缓存不保存用户输入与结果。

## 从干净检出开始

使用 Node.js 24.18.0 和 [package.json](package.json) 中 `packageManager` 指定的 pnpm 版本，与 CI 一致。保留 `pnpm-workspace.yaml` 与 `patches/`。

```sh
pnpm install --frozen-lockfile
pnpm db:deploy-local
pnpm dev
```

首次启动前，`db:deploy-local` 仅向当前工作区的本地 D1 应用迁移。缺少 `tool_stats` 时 `/api/tool-stats` 会返回 503，浏览器的控制台检查会失败。已初始化的工作区只需在迁移变化时更新。

默认打开 [本地开发站点](http://localhost:3001)。安装会准备 Nuxt 类型并复制 PDF.js、FFmpeg 资源，开发与构建命令会准备 MediaPipe。不要跳过安装脚本。需要本地自定义配置时，在没有同名文件的情况下复制 `.env.example` 到 `.env`。Wrangler 的本机变量示例是 `.dev.vars.example`，仅使用测试值。不要覆盖现有文件或提交真实配置。

- `NUXT_PUBLIC_*` 可进入客户端。开发服务地址与 canonical 分开，默认 canonical 为 `http://localhost:3000`。本地使用 `NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled` 可关闭应用统计标签，CI 已设置。托管层统计独立配置。
- 常规检查无需生产密钥。`NUXT_SERVER_API_ENABLED` 默认关闭业务接口，统计接口仍需 D1。开启业务 API 且构建时同时提供 Clerk 公开及服务端密钥才加载 Clerk。Creem 支付另有开关及服务端凭据。现有迁移只建工具统计表，不能据此启用账户或支付。
- 只把 `NUXT_CLERK_SECRET_KEY`、`CREEM_API_KEY`、`CREEM_WEBHOOK_SECRET` 等秘密放在受控服务端环境中。不要写入公开变量、日志、截图或构建标识。

## 目录与贡献

| 位置 | 用途 |
| --- | --- |
| `app/pages/`、`app/components/`、`app/composables/` | 文件路由、界面与交互状态 |
| `app/processing/` | 处理引擎、格式检查、独立 Worker、单测及合成样本 |
| `app/data/`、`app/config/`、`app/i18n/` | 注册、站点配置、多语言内容与发布记录 |
| `public/` | 公开资产、离线 Service Worker、生成的 LLMS 文件 |
| `server/`、`drizzle/` | Nitro 服务、接口、站点发现路由、数据库迁移 |
| `scripts/`、`scripts/lib/`、`docs/` | 构建、验收程序、共享测试设施与维护文档 |
| `.cache/`、`.output/` | 本地证据和构建产物，不纳入版本控制 |

按 [AGENTS.md](AGENTS.md) 约束修改范围。页面遵循[组件规范](docs/TOOL_PAGE_COMPONENT_SPEC.md)和 [SEO 规范](docs/TOOL_PAGE_SEO_GUIDELINES.md)。按 [LLMS 生成说明](docs/LLMS_GENERATION.md) 修改源内容后运行 `pnpm generate:llms` 并审查两份生成物。公开更新须经指定，日期采用首次成功生产发布的北京时间。未知 Token 不填 0。

## 本地测试与 CI

局部测试可用 `pnpm test:unit`、`pnpm test:document-metadata`、`pnpm test:sensitive-redaction` 等。完整命令及适用环境见 [02.4 测试清单](docs/PROJECT_RECOVERY_02_4_REPORT.md)。完整本地检查需 Google Chrome、支持 H.264、VP8/VP9、AAC 和 Opus 的 FFmpeg 及 ffprobe。Chrome 在自定义位置时设置 `CHROME_PATH`。允许回环监听和临时目录写入。

```sh
pnpm lint
pnpm typecheck
pnpm check:llms
node scripts/ci.mjs plan
node scripts/ci.mjs test
BUILD_ENVIRONMENT=local pnpm deploy:check
node scripts/ci.mjs discovery
node scripts/ci.mjs core
node scripts/measure-build.mjs
```

`deploy:check` 先执行 `pnpm build`，随后仅做 Wrangler dry run。已有新构建时，`discovery` 和 `core` 可直接运行。它们使用本地 Worker、动态回环端口和临时 D1。`plan` 核对测试入口，`test` 自动收集独立单测和集成测试，另做脱敏格式审计。`discovery` 验证版本标识、业务接口关闭、SSR、Sitemap 与 LLMS。`core` 运行生命周期和核心浏览器测试。体积脚本输出 `.cache/build-size.json`，不设体积门禁。

开发环境另开终端按顺序运行 `pnpm check:seo`、`pnpm check:geo`、`pnpm check:llms`、`pnpm test:llms`。前两项可依次传入 dev 地址、canonical origin 和报告路径。`check:geo` 会重新生成 LLMS，先检查入库版本是否过期。

[GitHub Actions](.github/workflows/ci.yml) 在 PR、main 推送及手动触发时执行常规检查。手动选择 `extended` 会在常规检查通过后追加全工具、语言、响应式、离线、视觉及已有多浏览器用例。复现扩展部分用 macOS、Chrome、sips、FFmpeg，在完成常规检查后执行 `pnpm exec playwright-core install firefox webkit` 和 `node scripts/ci.mjs extended`。外部模板比对独立可选。失败时查看对应测试日志和短期诊断产物。

## 构建与发布追踪

`pnpm build` 输出 Cloudflare Module Worker 入口 `.output/server/index.mjs` 及 `ASSETS` 目录 `.output/public/`。[Wrangler 配置](wrangler.jsonc) 声明域名、运行时及 `DB` 绑定。[唯一现有迁移](drizzle/0001_tool_opens.sql) 建立 `tool_stats`。`pnpm db:check` 只检查本地迁移文件，不能证明线上已应用。

发布前按[发布清单](docs/PROJECT_RECOVERY_03_REPORT.md#release-checklist) 核实 SHA、构建、配置、D1 及回滚方案。`BUILD_ENVIRONMENT` 仅用于标识构建，可选 `local`、`ci`、`preview`、`production`。实际产物可按需查询 `/build-info.json`，与 `/_nuxt/builds/latest.json` 的 ID 交叉核验。缺失信息标为 `Unknown`。正式发布单独记录实际发布产物、Cloudflare Deployment ID、时间、环境和验收结果。

`pnpm deploy` 会重新构建并真实发布。`pnpm db:deploy` 会对远程 D1 应用迁移。两项都需独立授权。CI 不执行这两项操作。

## MCP 状态

[2026-12-27 · Phase 9.3 生产验收](docs/mcp/PHASE_9_3_PRODUCTION_RELEASE_REPORT.md) 已完成。用户可从支持工具的 MCP Ready 徽章进入同语言的介绍页，复制连接提示词并查看正式工具清单。清单与徽章沿用公开 Discovery 范围。

[Webify MCP 实验预览](https://webify.tools/en/mcp) 的可用工具以公开的 `webify_list_tools` 清单为准。只读 [Remote MCP Server](docs/mcp/REMOTE_MCP_SERVER_SPEC.md) 提供发现和 Recipe 查询。文件操作需要独立授权的本地浏览器和受限宿主。生产配置默认关闭，获准保留预览时需在 Wrangler 发布或版本上传时显式传入 `--var NUXT_MCP_ENABLED:true`。直接按默认配置部署会关闭预览。
