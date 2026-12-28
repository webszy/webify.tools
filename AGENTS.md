# Repository Instructions

## 工程范围与目录

- 先确定受影响的功能、文件、共享调用方与验收范围。沿用现有路由、产品架构、处理模块和组件，不改无关工具，不为局部问题全面重构或引入不必要的依赖。
- 页面及文件路由放在 `app/pages/`，共用 UI 放在 `app/components/`，页面状态和生命周期用 `app/composables/`。处理、校验、Web Worker 及相邻单测放在 `app/processing/<模块>/`，可提交的合成夹具沿用其 `fixtures/`、`fixtures.ts` 或 `scripts/mcp-poc/fixtures/`。不要另建平行目录。
- `app/data/tools.ts` 注册工具，`app/data/tool-categories.ts` 定义分类，`app/config/locales.ts` 定义语言，`app/i18n/` 和已有 `app/data/*-content.ts` 存放各语言内容。`public/` 放正式静态资源和两个离线 Service Worker。生成资源按对应脚本更新。
- `server/api/`、`server/routes/` 负责接口和公开路由，`server/services/` 与 `server/utils/` 复用业务和公共逻辑，`drizzle/` 管理迁移。测试入口在 `scripts/`，共享测试设施在 `scripts/lib/`，工程说明、受维护的基准与验收记录在 `docs/`。
- 运行证据用 `.cache/` 下的独立目录或系统临时目录。实际环境配置、下载件、日志、录屏和临时截图不入库。保留正式夹具与有引用的视觉证据，未知用途的资产先核实。

## 分支、推送与生产部署

- `main` 是集成主分支和生产部署来源。可以在子分支开发。需求完成后，先同步远端 `main`，将子分支合并到本地 `main`，解决冲突，并在合并结果上复测受影响的功能。
- 推送和生产部署前都要确认本次需求的提交已合并到 `main`。获得推送授权后，推送合并后的 `main` 到 `origin/main`。不得直接推送已完成需求的子分支或从子分支部署生产环境。
- 获得生产部署授权后，从干净的 `main` 构建。确认本地 `main`、`origin/main`、通过发布检查的提交和构建产物的 Git SHA 一致。上线后核对生产版本与该 SHA，并复验受影响的功能。
- Git push、生产部署和生产数据库迁移分别需要明确授权。不得自动发布、改线上数据或更改仓库保护策略。

## 本地处理、验证与权限

- 文件默认由浏览器处理。不得擅自接入远程文件处理，文件、文件名、元数据和结果不得进入统计、日志、第三方请求或 Service Worker CacheStorage。离线缓存只允许约定的同源公共页面和静态资源。区分本地处理、正常站点请求、工具打开计数和可选集成，隐私说明逐项对照实际启用条件。
- 局部修改复测受影响环节，共享模块扩大至调用方。子工具遵循下方顺序。可复用同一实现、环境和条件下未受改动影响且可追溯的证据，注明来源和覆盖范围。保留首次失败和真实退出码，不以跳过、删断言、无条件重试或吞错换取通过。
- 重要发布按 [README](README.md) 和 [发布清单](docs/PROJECT_RECOVERY_03_REPORT.md#release-checklist) 核对候选版本、常规 CI、扩展矩阵、构建、dry run、迁移兼容性、回滚和生产复验。分别报告本地、远程 CI 和生产结果。CI 通过不代表已发布。

## 页面与组件样式

新建工具页面前，必须先阅读并遵循 [Tool Page Component Spec](docs/TOOL_PAGE_COMPONENT_SPEC.md)，确定页面 Pattern 并复用现有组件与基础设施。

- 当页面只有一个上传组件时，遵循规范中的宽度规则：容器最大宽度为 **960px**，水平居中。
- 优先复用现有组件；页面布局通过页面容器和局部样式实现。
- 修改已有页面的组件样式时，同样阅读并遵循上述规范。
- 新建、修改和审查工具时遵循 [Result Validity & Output Consistency](docs/TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency)。输出相关变化须立即使旧结果失效，交付前再次校验，并测试失效与重新生成。
- 新工具可按需接入 [Agent Contract](docs/mcp/AGENT_CONTRACT_SPEC.md)。修改已接入工具或相关公共组件时，须保持契约兼容并复跑对应的契约测试。

## MCP 工具适配

- 为已有工具新增 MCP 支持前，必须阅读[适配指南](docs/mcp/TOOL_ADAPTATION_GUIDE.md)、[Agent Contract](docs/mcp/AGENT_CONTRACT_SPEC.md) 和 [Execution Recipe](docs/mcp/EXECUTION_RECIPE_SPEC.md)。复用原页面与本地处理器，先验收，再按环境开放。
- `app/agent/` 维护公共契约、模式和步骤，`tools/` 放单工具元数据与定义，`registry.ts` 控制资格与验证状态，`recipe.ts` 绑定、查询和校验正式 Recipe。站点路由、语言及参数沿用原注册表、语言资源和业务模块。
- MCP 服务沿用 `server/services/mcp/` 和 `/api/mcp`，测试复用 `scripts/mcp-poc/`、`scripts/mcp-worker.mjs` 与 `pnpm test:mcp`，规范、示例和验收报告放在 `docs/mcp/`。不建平行目录。

## 页面 SEO

新建工具页面时，必须同时阅读并遵循 [Tool Page SEO Guidelines](docs/TOOL_PAGE_SEO_GUIDELINES.md)，按其中规则确定唯一的搜索意图、编写独立的 Title / Meta Description / H1，并完成上线前检查清单。

- 核心原则：**One Tool, One Primary Search Intent.**
- 先根据工具真实功能确定搜索意图，再编写 SEO 元数据；不得按显示名称自动拼接 Title 或生成通用 Description。
- 复用现有工具注册表（`app/data/tools.ts`）与 i18n SEO 配置（`app/i18n/*.ts`）及 `usePageSeo`，不另建 SEO 基础设施。
- 修改已有页面的 SEO 元数据时，同样遵循该规范。
- SEO metadata 是每个新工具 Definition of Done 的必需项；改动后必须运行 `pnpm check:seo` 校验通过。

## 子工具 Review 规则

新建、修改或 review 子工具时，必须按以下顺序执行检查。发现的问题默认在本次任务范围内自动修复，无需逐项向用户确认；每次修复后重新验证受影响的环节，继续检查和修复，直到问题解决且相关检查通过。

只有遇到确实需要用户确认、且无法根据已有指令和上下文自行决定的问题时，才中断流程并向用户提问。提问前先完成不依赖该确认的检查和修复，说明待确认事项、影响、建议方案及必须确认的原因；等待用户明确回复后，再继续受阻环节及后续流程。常规实现选择和已获授权的事项不得重复请求确认，未回复不视为同意。

1. **静态代码 review**：先审查 diff 及相关页面、组件、处理逻辑、工具注册和 i18n 配置，遵循页面组件规范；重点检查逻辑正确性、边界条件、错误与取消处理、异步竞态、资源释放及组件复用。运行 `pnpm lint`、`pnpm typecheck`、`pnpm build` 和与该工具相关的现有测试。

2. **代码安全检查**：按工具实际能力检查输入校验、文件真实格式与解析限制、XSS / 危险内容渲染、敏感信息泄漏及新增或变更依赖的风险；涉及服务端接口时检查鉴权与权限边界。确认本地处理工具的文件内容、文件名和元数据不会通过 API、日志、analytics 或第三方请求外传。

3. **dev 环境 Chrome 自动化测试**：使用 `pnpm dev` 启动或复用开发服务（默认 `http://localhost:3001`，以实际监听地址为准），在真实 Google Chrome 中执行自动化测试，优先复用仓库现有 Playwright 脚本并显式使用 Chrome。
   - 功能：覆盖主流程、参数调整、实际结果及下载内容；文件类工具还需覆盖选择、替换、同文件重选、无效或损坏文件、失败恢复，以及适用的取消、重置和预览操作。
   - 响应式：至少覆盖桌面（1440px）、平板（768px）、手机（390px）和窄屏（320px），检查横向溢出、遮挡、长文件名与长文案、控件可操作性、预览及弹窗布局；单上传组件入口遵循最大 960px 居中规则。
   - 多语言界面：逐一打开所有支持语言的工具路由，验证语言切换及初始、处理中、成功、失败等适用状态的文案；在上述各档视口检查不同语言的换行、截断、按钮宽度、溢出和遮挡。
   - 同时检查控制台错误、页面异常和非预期网络请求，保留测试结果与关键视口截图。

4. **多语言翻译检查**：以 `app/config/locales.ts` 的 `supportedLocales` 为准，逐一检查所有支持语言（当前为 `en`、`zh-cn`、`zh-tw`、`ja`、`es`），新增或修改的文案必须同步到各语言。
   - 完整性：覆盖工具名称、描述、按钮、表单标签、占位提示、文件校验、处理状态、成功与错误消息、预览与下载文案、使用说明、限制、FAQ 及无障碍标签。排查缺失或空翻译、原始 i18n key、硬编码文案、非预期英文回退及语言混用；品牌名、文件格式和约定的技术名词可保留。
   - 准确性：结合真实功能和页面上下文核对语义、术语及语气一致，使用自然的目标语言表达，注意简繁中文用语差异；保留插值变量、链接和必要格式，检查适用的复数、数字、日期及单位显示，不得增加未经实现的功能或隐私承诺。
   - 校验：复用 `app/i18n/catalog.test.ts` 检查翻译 key、占位符和必需字段（已包含在 `pnpm test:unit`）；结合上述 Chrome 逐语言验证检查实际显示，自动修复翻译问题后复查受影响语言和页面状态。

5. **SEO、GEO、Sitemap 与 llms.txt 检查**：最后完成以下检查，确认工具页面和发现入口同步更新。
   - SEO / GEO：按 SEO 规范核对独立搜索意图、Title / Description / H1、canonical、hreflang、OG 和索引状态；检查实际 SSR HTML 中的工具事实、使用说明、限制及 JSON-LD 与真实功能和各语言正文一致。
   - Sitemap：实际请求 dev 环境的 `/sitemap.xml`，确认返回 200 且 XML 有效；核对新增或修改的工具、分类及各语言 URL 与注册表和 canonical 一致，URL 无重复、重定向或 404；仅收录符合索引条件的正式页面，排除占位页、noindex 页面和别名等非 canonical 路径；确认 `/robots.txt` 中的 Sitemap 地址正确。
   - llms.txt / llms-full.txt：遵循 [LLMS Generation](docs/LLMS_GENERATION.md)，修改源数据后通过生成流程同步 `public/llms.txt` 与 `public/llms-full.txt`，不得手工修改生成文件。审查生成 diff，核对工具能力、输入输出、使用步骤、限制和多语言内容；确认 `llms-full.txt` 的完整 URL 清单与 Sitemap 一致，`llms.txt` 索引链接有效，无过期描述、占位工具的可用链接或失效 URL。实际请求 dev 环境的 `/llms.txt` 与 `/llms-full.txt`，确认返回 200、UTF-8 文本及内容为最新生成版本。
   - 校验命令：保持 dev 服务运行，依次执行 `pnpm check:seo`、`pnpm check:geo`、`pnpm check:llms` 和 `pnpm test:llms` 并确认通过；其中 `check:geo` 会先生成 llms 文件，再检查渲染页面。若 dev 地址或 canonical 站点地址不同于脚本默认值，按脚本参数显式传入。

完成上述 review、自动修复和复查后，再向用户统一汇报，按上述步骤说明已修复的问题、修改文件和验证结果，附相关文件位置、执行命令及测试证据。因环境或外部依赖限制而无法修复或验证的项目，必须说明原因、影响和剩余待办，不得标记为通过。

## Changelog & Token Usage

### 先在聊天中报告，按用户指示登记

- 每次完成修改后，先查询本次任务的真实 Token 用量，在聊天中展示改动摘要和下方的完成报告。新增工具、已有工具改进、Bug 修复、站点和文档更新均适用。
- 在完成报告末尾主动问一句「这个需要记录进 Change Log 吗？」。用户已明确表示要登记或不登记时，不重复询问。未回复时不登记。
- 只有用户明确要求把某项改动写入 Changelog 时，才登记该项。开发完成、提交、推送或部署都不触发自动登记。未获明确指示时，不写入 `app/data/changelog.ts`、`app/data/token-usage.ts` 或 `docs/changelog-pending.json`。
- 用户事后指定某条聊天记录时，沿用原任务的改动内容、开发模型、推理强度、用量、来源和记录 ID。不要把后续登记或部署的消耗算入原任务。若原用量无法核实，按下方缺失值规则处理。

### 部署与日期规则

- 本次首次上线的条目统一以**本次生产部署成功时的北京时间**（`Asia/Shanghai`）为准，按 `YYYY-MM-DD` 填写公开 Changelog 的 `date`。不得用开发完成、Git 提交或推送日期代替。预览、试部署和失败的部署不计入正式上线。
- 用户已指定登记但尚未上线的改动可暂存于 `docs/changelog-pending.json`，`date` 留为 `null`，不提前公开。
- 对用户已指定的改动，核对实际部署的 Git 版本和生产部署记录，将条目写入 `app/data/changelog.ts`，同时在 `app/data/token-usage.ts` 中通过 `entryIds` 关联用量记录。已上线的改动可直接补录。跨北京时间午夜时以部署成功时刻归日。完成登记后仅移除对应的待发布记录。
- 重复部署或回滚不重复登记，也不改写已上线条目的日期。历史补录用 Git 版本核对发布内容，用首次成功上线的生产部署记录确定日期。已登记的真实用量仅在有可靠纠错证据时修正。

### 使用量口径

- 报告 Model、Reasoning effort、Input、Output、Cached、Total、Source 和 Token Record ID。缺失值标明 Unavailable，部分日期不完整时保留已知小计并标注 Incomplete。不得用 0 代替未知数。
- 从原开发会话的实际配置核对模型 ID 和推理强度，登记时分别写入 `TokenRecord.model` 和 `TokenRecord.reasoningEffort`，按关联更新展示。不要用验收客户端的设置、当前默认配置或 Token 数量推断。无法核实的字段省略，历史记录不猜填。
- 如只取得部分轮次的可靠用量，保留已核实的小计并设置 `TokenRecord.incomplete: true`。模型信息和用量分别核实，缺少模型信息不影响用量统计。

- 尝试读取执行环境提供的真实 Input、Output 和 Cached Input。若当前会话只提供累计统计，核对本次任务边界，用报告前最近一次统计减去任务开始前的统计，并注明统计截止点。`input` 包含缓存命中部分，`output` 为全部输出，`cached` 是 `input` 的子集。总量为 `input + output`，已知缓存量时，未缓存输入为 `input - cached`。如果来源单独报告非缓存输入和缓存输入，先将两者相加得到 `input`。
- 缓存量不可取得时记为 `cached: null`，仍可计算总量。Input 或 Output 不可靠、来源口径不明确、或无法确认当前任务的消耗增量时，使用 `tokens: null`。禁止用代码行数、会话长度、耗时或会话累计值估算单次任务。会话累计值只有可确认任务增量时才按任务登记。若统计准确覆盖一组任务，可用一个共享记录关联这组更新。
- 为每份真实统计使用一个稳定、唯一且不含敏感信息的 `TokenRecord.id`，并记录实际 `agent` 和可公开的 `source`。禁止重复登记相同用量或公开私有会话数据、密钥和内部凭据。来源不可取得时填 `Unavailable`，并继续正常交付。
- 同一任务有多条用户指定的更新时，使用一条共享 Token 记录关联它们。多个独立任务可关联同一更新。同一 Changelog 日期的记录按 ID 只累计一次。跨 Changelog 日期且无法拆分的记录保留原值，相关日期标记统计不完整，该记录的用量不进入日统计或可归属总量。

### 完成报告

每次修改后在聊天中报告下列字段。`Development completed` 填开发完成时间。`Changelog recorded` 默认填 `No`，用户已指定且待上线时填 `Pending`，两份 TS 文件均已登记后填 `Yes`。`Changelog date (Asia/Shanghai)` 填首次正式部署成功的北京时间日期，待部署时填 `Pending`，未要求登记时填 `N/A`。不可获取的 Token 字段填 `Unavailable`，Input 和 Output 均可靠时才报告 Total。

```text
Changelog
- Update:
- Related tools:
- Development completed:
- Changelog date (Asia/Shanghai):
- Changelog recorded:

Token Usage
- Model:
- Reasoning effort:
- Input:
- Output:
- Cached:
- Total:
- Source:
- TokenRecord ID:
```
