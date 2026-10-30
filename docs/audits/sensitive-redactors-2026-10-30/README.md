# Sensitive Redactor UI Phase — 2026-10-30

本次仅实现两个工具的 UI / UX，没有接入检测、文件解析、脱敏或导出。
沿用请求开头指定的分类路由与现有 locale 路由机制：

- 文本：[英文预览](http://localhost:3001/en/privacy-tools/sensitive-text-redactor)、[简体中文预览](http://localhost:3001/zh-cn/privacy-tools/sensitive-text-redactor)。
- 文件：[英文预览](http://localhost:3001/en/privacy-tools/sensitive-file-redactor)、[简体中文预览](http://localhost:3001/zh-cn/privacy-tools/sensitive-file-redactor)。
- 未带语言的 `/privacy-tools/sensitive-*-redactor` 按现有规则重定向至英文；没有添加根目录别名。

## 1. 静态 review、结构与修复

复用 `TransformToolPage` 的 Breadcrumb / H1 / 设计 Token、`FilePicker` 的选择与拖放、已有按钮和隐私文案、locale / SEO 基础设施。
文本页使用页面局部的双编辑区组合：真实处理尚未存在，且输入区需要独立标题栏、清空和字符统计，因此没有在现有图片 Transform 布局中放置虚假的变换箭头。
桌面两区等宽等高，低于 768px 上下排列；文件入口最大 960px 且水平居中。
未改全局主题、Dock 样式、公共 FilePicker 或处理引擎。

页面与组件关系：

```text
sensitive-text-redactor.vue
  TransformToolPage
  RedactionNotice(text)
  双编辑区 / 字符数 / 清空 / 不可复制的空结果
  RedactionOptions(v-model)
  RedactionContent(text)

sensitive-file-redactor.vue
  TransformToolPage
  RedactionNotice(file)
  四步流程 / FilePicker / 文件信息 / 校验错误与重试
  RedactionOptions(v-model)
  RedactionReview(state)
  导出命名预览 / 禁用下载
  RedactionContent(file)
```

已完成的交互：

- 文本输入保留空格、换行和制表符；按 Unicode code point 实时计数，包括 emoji。验证 310,000 个 UTF-16 码元（300,000 个 code point）的长文本。
- Clear 仅清空文本并恢复输入焦点；Clear All 还恢复默认五项检测类型、统一替换方式和空自定义文本。
- 两页共用五种检测类型、三种替换方式及自定义文本；未选检测类型、未填自定义替换时禁用 CTA。
- CTA 只提示功能尚未接入，不改输入、不产生假命中数、不进入虚假成功状态；复制始终禁用。
- 单文件选择、原生选择器、拖放、替换、同文件重选、移除与重置；接受九种扩展名，显示名称、格式、大小和分类图标。
- 不支持类型、空文件、多个文件、选择失败均有明确错误和恢复入口；无效替换保留之前的有效选择。
- 重置时重新创建 FilePicker，清理其内部遗留的错误或已选择反馈。
- 建议输出名 `filename.redacted.ext`；下载始终禁用，不会把原文件冒充为脱敏文件。
- 首页 All / Privacy、Privacy 分类、Dock 搜索、最近使用入口和两个页面的 Related Tools 均可访问预览。

注册保持 `status: 'coming'`，使用可选 `uiPreview` 区分可导航预览。
Card 与 Dock 仅调整入口判断和标识，未重做 Dock。
修正现有统计测试把已上线 `crop-image` 当作开发中工具的过期假设，改为从注册表获取 `coming` 工具。

## 2. 安全与范围边界

没有新增依赖、第三方 API、后端接口、Worker、WASM 或登录。
页面只持有内存状态，未加入 localStorage、sessionStorage、IndexedDB、日志或输入数据遥测。
文件页面只读取 `name` / `size` 等基本属性，不调用 Blob.text、arrayBuffer、stream 或 FileReader。
所有文件名、文本与未来审阅值均通过 Vue 文本渲染；独立审阅测试验证 HTML / script 字符串被转义。

扩展名符合要求、非空的损坏文件或伪装文件在本阶段仍可能被选择，这是不读取内容的明确限制；UI、FAQ 与元数据均说明选择成功不代表真实格式有效或可解析。
真实格式检查、解析资源限制、Office 隐藏内容检查及安全导出属于后续引擎阶段，本次未把它们标记为已实现。

Chrome 监测文件读取、剪贴板写入、Worker、Object URL、下载、页面错误及请求。
所有计数均为 0；测试内容、文件名和替换标签未进入请求或浏览器存储。
输入文本、修改选项和点击文本 CTA 不触发新网络请求。
现有可选 GA 脚本在浏览器测试中被拦截并返回空脚本；`pnpm test:analytics` 另行验证现有追踪仅使用静态页面地址与标题。
本报告不声称验证了执行第三方脚本之后的全部行为，也不宣称网站完全离线或无网络请求。

## 3. dev 环境 Chrome 验证

复用已经运行的 `pnpm dev` 服务 `http://localhost:3001`，使用真实 Google Chrome **156.0.8078.74**，由 Playwright 显式指定本机 Chrome 可执行文件。
没有部署生产环境，也没有停止用户已有的 dev 服务。

执行：

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactors.e2e.mjs
```

结果见 [chrome-report.json](chrome-report.json)：**39 项功能场景、125 组响应式／状态检查通过**。
覆盖全部五种语言，宽度 1440、1366、768、390、320px。
包含初始、配置、真实校验错误、长文件名、长替换文本、主 CTA 可操作性、双区宽高、960px 居中规则、首页和分类导航、Dock 搜索、Header 语言切换、Related Tools、reduced motion。
页面异常、控制台错误、HTTP 错误、敏感数据请求与下载均为 **0**。

22 张全页截图保留入口与配置状态，另有 6 张笔记本／手机的主 CTA 视口截图和 [dock-action-report.json](dock-action-report.json)：验证 CTA 在 Header 下方、Dock 上方，并通过实际命中测试确认无覆盖。
示例：[文本桌面入口](en-text-1440-initial.png)、[文件桌面入口](en-file-1440-initial.png)、[文本笔记本操作](en-text-1366-action.png)、[文件手机操作](en-file-390-action.png)、[西班牙语窄屏](es-file-320-configured.png)。

超长多行字符串的 Playwright `fill` 在不含 Vue 的原生 textarea 中也出现 CDP 输入超时。
长文本专项改为设置 textarea.value 并分派原生 input 事件，随后验证 Vue 状态、全文保留与计数；常规文本输入仍使用真实 `fill` 操作。

导航测试初次发现既有本地 D1 缺少 `tool_stats`，导致 `/api/tool-stats` 503。
按[Cloudflare D1 文档](https://developers.cloudflare.com/d1/wrangler-commands/#d1-migrations-apply)与项目本地 CLI help 核对后，应用已有 `drizzle/0001_tool_opens.sql`：

```sh
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.jsonc --persist-to .wrangler/state
```

仅修改被忽略的本地开发数据库，接口已恢复 200；无远端数据库或生产变更。
预览页不生成打开统计 pixel；统计测试验证两个 `coming` 工具不会创建统计行或出现在可用工具统计中。

## 4. 多语言核对

`en`、`zh-cn`、`zh-tw`、`ja`、`es` 的工具名、描述、SEO、控制项、placeholder、状态、错误、FAQ、限制与无障碍区域标签均已提供。
五个现有 catalog 通过共享翻译模块挂入同一套 `useI18n`，不另建翻译机制。
catalog key 集与插值变量检查已通过；Chrome 逐语言验证初始、选中文件、配置及错误显示。
预留的 scanning / review / completed 只在独立组件测试中使用显式数据验证，不以 Demo 或伪扫描形式与用户文件关联。

## 5. SEO、GEO、Sitemap 与 llms

文本页对应敏感文本脱敏意图，文件页对应文件脱敏意图；两者均以独立的“UI Preview” Title / Description 如实描述能力。
使用 `usePageSeo`、已有 canonical / OG 系统和 localized H1。
预览页为 `noindex`，不生成 hreflang 或 WebApplication JSON-LD，不进入 Sitemap。
可见 Breadcrumb 与其 JSON-LD 一致，使用说明和 FAQ 全部 SSR 输出。

依次执行并通过：

```sh
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-2026-10-30/seo-report.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-2026-10-30/geo-report.json
pnpm check:llms
pnpm test:llms
```

- [SEO](seo-report.json)：190/190 页面／语言组合、337/337 重定向、14/14 无效路由检查通过；175 个 Sitemap URL 与 canonical / robots / hreflang 一致。
- [GEO](geo-report.json)：185/185 SSR 页面／语言组合、115 个已完成工具事实区检查通过。
- [实际发现入口请求](discovery-report.json)：Sitemap 200、XML 有效、无重复，注册表路径集合与 llms 完整清单一致；robots 的 Sitemap 地址正确。
- `/llms.txt` 和 `/llms-full.txt` 均为 200、`text/plain; charset=utf-8`，与源文件逐字节一致。
- 两个文件通过现有生成流程同步；`llms.txt` 内容无需变化，`llms-full.txt` 增加 Coming Soon 描述和排除路径说明。未手工修改生成文件。
- llms 的生产 origin 为 `https://webify.tools`；开发服务的 canonical origin 为配置的 `http://localhost:3000`，已显式传给审计命令。
- 生产构建中两个 llms 文件与 `public/` 源文件逐字节一致。

## 构建及测试结果

| 命令 | 结果 |
| --- | --- |
| `pnpm lint` | 通过 |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过，生成 Cloudflare Nitro 产物 |
| `pnpm test:unit` | 207/207，通过，包含 catalog 与 Sitemap |
| `pnpm test:components` | 22/22，通过 |
| `pnpm test:analytics` | 4/4，通过 |
| `pnpm test:geo` | 4/4，通过 |
| `pnpm test:tool-stats` | 7/7，通过，真实本地 D1 binding |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test scripts/sensitive-redactor-ui.test.mjs` | 5/5，通过 |
| Chrome E2E | 39 场景与 125 布局／状态组合，通过 |
| SEO / GEO / llms | 全部通过；llms 单测 8/8 |

构建仅有工具链的实验性 TypeScript loader／插件耗时提示，无构建错误。
原始执行日志保存在本目录的 `*.log`，按仓库规则忽略；JSON 审计、测试脚本、截图与本报告可纳入版本控制。

## 尚未接入的接口

- `app/components/privacy/redaction.ts`：`DetectionType`、`RedactionStyle`、`RedactionOptions`、`RedactionMatch` 和 `RedactionReviewState`；只定义展示数据，不含引擎。
- `RedactionOptions`：`v-model<RedactionOptions>`；每次更新产生新的设置对象，供页面接入未来本地处理。
- `RedactionReview`：`state` / `matches` / `error` props，`update:matches` / `cancel` / `apply` / `retry` events；预留安全掩码值、位置、Keep / Redact 和已选数量。
- 文本 `requestRedaction`、文件 `requestScan` 当前只显示未接入提示。未来需由真实处理结果驱动文本输出、审阅状态和导出，当前不存在可调用的脱敏或下载接口。
- 未实现自动检测、API Key 算法、文件读取、Office 解析、文件写入、导出、Worker、WASM、批量处理及后端存储。

## 新增与修改文件清单

新增源文件：

- `app/pages/privacy-tools/sensitive-text-redactor.vue`
- `app/pages/privacy-tools/sensitive-file-redactor.vue`
- `app/components/privacy/RedactionOptions.vue`
- `app/components/privacy/RedactionNotice.vue`
- `app/components/privacy/RedactionReview.vue`
- `app/components/privacy/RedactionContent.vue`
- `app/components/privacy/redaction.ts`
- `app/i18n/sensitive-redactor.ts`
- `scripts/sensitive-redactors.e2e.mjs`
- `scripts/sensitive-redactor-ui.test.mjs`

修改源文件及生成文件：

- `app/data/tools.ts`
- `app/components/tools/Card.vue`
- `app/components/home/Dockbar.vue`
- `app/composables/useLocalizedTools.ts`
- `app/i18n/en.ts`
- `app/i18n/zh-cn.ts`
- `app/i18n/zh-tw.ts`
- `app/i18n/ja.ts`
- `app/i18n/es.ts`
- `app/utils/structured-data.test.ts`
- `scripts/check-geo.mjs`
- `scripts/tool-stats.test.mjs`
- `docs/LLMS_GENERATION.md`
- `public/llms-full.txt`

新增证据：本目录 README、`chrome-report.json`、`seo-report.json`、`geo-report.json`、`discovery-report.json`、`dock-action-report.json`、`validation-results.json` 及截图。
没有新增或修改依赖、锁文件、全局 CSS 或生产部署配置。
