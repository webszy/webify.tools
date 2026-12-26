# Webify MCP 工具适配指南

**Discover remotely. Execute locally.** 在已有工具页面上提供可观测、可复核的本地操作。远端只发布发现信息和经审查的声明式 Recipe。新增适配前先读 [AGENTS.md](../../AGENTS.md)、[Agent Contract](AGENT_CONTRACT_SPEC.md)、[Execution Recipe](EXECUTION_RECIPE_SPEC.md)，改动查询时再读 [Remote MCP Server](REMOTE_MCP_SERVER_SPEC.md)。

## 信息来源与修改位置

| 信息 | 唯一维护位置 | 接入方式 |
| --- | --- | --- |
| 工具身份、分类、基础路由、站点资格 | [app/data/tools.ts](../../app/data/tools.ts) | 查现有 ID，确认 `ready` 和 `localOnly`。用 [buildLocalePath](../../app/utils/locale.ts) 生成语言路径，正式 URL 由 `agentPageUrl` 复核。 |
| 语言、名称及描述 | [locales.ts](../../app/config/locales.ts)、[app/i18n/](../../app/i18n/) | 运行 `pnpm generate:mcp-cards`。提交生成的 [cards.generated.json](../../server/services/mcp/cards.generated.json)，不编辑副本。 |
| 参数、文件限制、结果与有效性 | [app/processing/](../../app/processing/)、原页面和 [composables](../../app/composables/) | 处理器与 Recipe 导入同一组纯业务常量。宿主资源预算另设，取各限制中更严格者。 |
| DOM 语义与模式 | [contract.ts](../../app/agent/contract.ts)、[mode.ts](../../app/agent/mode.ts)、[useAgentMode.ts](../../app/composables/useAgentMode.ts) | 在原工作区映射真实业务状态。通过已有 FilePicker 等组件转发稳定 ID。 |
| 适配资格及版本 | [registry.ts](../../app/agent/registry.ts) | 显式登记 `agentMode`、DOM 版本、Schema、单工具版本和兼容状态。`registeredTools` 按站点顺序匹配已启用且符合条件的工具。 |
| 元数据、步骤与严格校验 | [app/agent/tools/](../../app/agent/tools/)、[steps.ts](../../app/agent/steps.ts)、[recipe.ts](../../app/agent/recipe.ts) | 工具定义负责输入、能力、参数、动作和输出。公共模块负责相同步骤、封装、按版本匹配和独立副本。英文 JSON 是审查样本。 |
| MCP 可见性 | [catalog.ts](../../server/services/mcp/catalog.ts)、[server.ts](../../server/services/mcp/server.ts) | 列表和直查都通过资格、验证状态、翻译和正式定义检查。`tools/list` 从可见结果投影 Schema。保留 `/api/mcp` 和两种只读查询。 |

## 选择适配模式

先画出一次操作的输入、触发与交付路径。选择能覆盖这条路径的最小模式。模式用于审查和测试，页面继续拥有业务状态。

| 模式 | 经过验证的流程 | 本地宿主与专属校验 |
| --- | --- | --- |
| A · 单文件转换 | 校验一个授权文件 → 读源属性 → 配置并读回有效参数 → 提交一次 → 绑定结果 → 下载 → 独立解码 | [压缩](compress-image.recipe.json)核对质量适用性与未缩小回退。[调整尺寸](resize-image.recipe.json)检查宽高联动、舍入与冲突。[转换](convert-image.recipe.json)核对格式、签名、尺寸及透明通道。 |
| B · 多文件处理 | 显式有序授权 → 核对数量和稳定编号 → 如需移动则逐次复核 → 确认最终顺序 → 提交 → 验证 → 下载和解析 | [合并 PDF](merge-pdf.recipe.json)检查每份文件与页数。禁扫目录、按文件名排序或借同名文件推断身份。增删、替换或实际重排递增输入代次，撤销旧结果。逐页验证输出。 |
| C · 数据提取 | 选择后自动读取 → 绑定当前结果 → 只读授权字段 → 本地核对 | [EXIF](exif-viewer.recipe.json)使用 `local-data`。分别报告解析失败、无元数据和字段缺失。只读固定字段节点的文本，值按不可信数据处理。无需写盘、下载、全页快照或额外执行按钮。 |
| D · 长任务 | 先检查资源 → 读输入 → 确认有效参数 → 提交一次 → 有界观察 → 完成或取消 → 独立复核 | [视频裁剪](video-trimmer.recipe.json)用整数毫秒。检查设备字节上限、解码与编码能力、实际时长和时间范围。读取 60 秒、处理 180 秒为上限。用户取消或超时后终止任务，释放资源，拒绝迟到回调。验证片段、轨道与时长。 |

### 所有模式的边界

- 先核准目标来源、规范路径、语言与版本，再在全新上下文导航。拒绝跳转和意外请求。只在本机测试时允许将已验证路径映射至指定回环 Worker。授权文件、参数、顺序、EXIF 值和输出路径都留在本地。
- 在唯一根节点记录工作区、输入代次 R 和上次执行编号 E。手动任务在所有输入调整后重新确定 R。提交后要求输入代次和执行代次均为 R，编号为 E + 1。自动读取从选取前计数，本次选择使 R 与 E 各加一。重置等独立操作另计。文档或根节点更换即停止。
- 按[结果有效性规范](../TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency)接入现有快照、任务代次与中止逻辑。输入、有效参数或顺序改变立即撤销交付，改回原值也不能复活。每次异步完成、错误和清理都要确认所属任务。取消后不能发布结果。
- 交付前后复核 `completed`、无错误、代次、编号、结果分类和适用的已应用参数。文件先监听 Download Event 再点击，隔离目录独占写入，磁盘读回并确认原件不变。数据只读明确请求的字段并再次检查绑定。异常时不重试、不交付，关闭上下文，释放对象 URL、Worker 和临时文件。
- 上述规则约束宿主的交付决定。页面可直接清空结果并回到 `ready`，也可保留失效预览并标记 `stale`。不能只凭文件名、界面文案、状态字符串或下载事件判断成功。

## 十二步适配流程

| 步骤 | 要做的事 | 验收条件 |
| --- | --- | --- |
| Step 01 · 阅读实际实现 | 追踪注册项、页面、组件、composable、处理器、Worker 及已有测试。核对共享调用方与历史证据。 | 可从源码定位真实格式、上限、参数联动、异步回调和每个交付入口。阻断项已记录。 |
| Step 02 · 选择模式 | 对照 A–D，写明支持的业务子集和不支持的路径。 | 每一条路径有明确的触发、结束条件和独立验证办法。 |
| Step 03 · 定义输入输出 | 列出授权单位、数量、顺序、参数类型与单位、默认值、条件、错误、取消、输出和资源预算。 | 能在执行前拒绝非法、冲突、越权或无法验证的请求，业务常量可追溯。 |
| Step 04 · 接入 DOM 契约 | 在原工作区映射身份、模式、版本、状态、代次、编号、错误与结果。给实际控件和预览交付入口稳定 ID。 | SSR 挂载前不可执行。必要目标唯一，所有交付入口使用同一有效性判断，属性不含敏感值。 |
| Step 05 · 接入 Agent Mode | 在注册表登记为 `implemented`，复用模式识别、精简布局和文档离开清理。与后续定义一起完成类型检查。 | 规范语言路径仅在唯一 `mode=agent` 时启用。SSR 与挂载后相符，普通页面和未适配工具行为保持原样。 |
| Step 06 · 维护元数据 | 在 `app/agent/tools/<id>.ts` 绑定业务限制、宿主能力及交付要求，生成短摘要。 | 卡片逐语言对应原文，分类和 URL 来自站点注册项。缺失宿主能力时停止。 |
| Step 07 · 编写正式 Recipe | 在 `recipe.ts` 绑定对应定义。从成功的 `getExecutionRecipe(id, 'en').recipe` 生成 `docs/mcp/<id>.recipe.json`，两空格缩进加末尾换行，人工审查差异。 | 只有已批准的有限动作、唯一目标、有限时限和明确停止条件。无动态代码、CSS 路径、用户实参或文件路径。 |
| Step 08 · 校验 | 补充业务边界、篡改、旧版宿主及控件漂移反例。运行 `pnpm generate:mcp-cards --check` 和 `pnpm test:mcp`。 | 正式定义通过，错版本、多余字段、缺失验证、重复目标与未适配 ID 均被拒绝。候选无法经 MCP 直取。 |
| Step 09 · 执行真实浏览器 | 按仓库配置构建，使用合成夹具在 Chrome 执行 `pnpm test:mcp:multi --candidate <id>`。加入实际工具分支和输出断言。 | 进程内 Lookup、序列化、校验、原页面操作、处理器、正常模式对照及适用的失败恢复均有证据。 |
| Step 10 · 验证输出和隐私 | 独立解码或解析，测试替换、改回、取消、迟到回调和错误恢复。导航前开始网络审计。 | 目标和本地实物或字段一致，原件完整，旧结果不能交付。无非必要统计、广告、上传、缓存或敏感属性。 |
| Step 11 · 登记支持状态 | 有本机证据后改为 `locally_verified`，重新构建，执行 `pnpm test:mcp:worker` 和 `pnpm test:mcp:multi <id>`。失败时撤回晋级。 | 回环列表、直查、Schema、真实页面和输出一致。生产范围仍拒绝本地项。只有另行授权且有生产复验证据才能标记 `production_verified`。 |
| Step 12 · 完成回归和报告 | 按改动范围跑关联单测、lint、typecheck、构建和共享调用方回归。更新规范、样本、验收报告及用量。 | 记录首次失败、实际退出码、证据路径与限制。分开标记 SDK、真实 Agent、远程 CI 和生产状态。 |

### 复用、扩展与停止

1. 相同的页面资格、入口步骤、确认后提交、下载前复核和等待可直接复用。图像转换共用 `tools/image-transform.ts` 和 `useImageTransformWorkspace`。新工具仅在语义、权限、超时、参数读回都相符时复用它们。排序、字段授权、编码条件和轨道校验留在工具定义与专属测试。
2. 复用 [local-session.mjs](../../scripts/mcp-poc/local-session.mjs) 的隔离上下文与网络审计、[multi-tool.e2e.mjs](../../scripts/mcp-poc/multi-tool.e2e.mjs) 的查询与输出管理、[recipe-dom.mjs](../../scripts/mcp-poc/recipe-dom.mjs) 的等待和属性断言。Schema 1 继续用原压缩宿主。解析库只用于生成合成样本或独立核验。
3. 单工具的有序步骤、限定值、适用条件或交付策略改变时评估并更新 `recipeVersion`。严格旧宿主不能理解的动作、参数结构、枚举语义或输出类型需要新 `schemaVersion`。必要属性、状态或任务身份语义发生破坏性变更时升级 `contractVersion`。三个版本分别校验，保留旧分支和反例，无法兼容则明确拒绝。不得用宽松校验接受未知数据。
4. 无稳定目标、无法观察输入与输出关系、无法验证实际结果、需要上传或只能无限等待的路径暂不开放。不可自动绕过密码、加密、损坏文件或资源限制。未适配工具不登记，暂停既有适配用 `disabled`，检查模式、进程内定义与远端查询均关闭。
5. 用户没有明确授权的文件、顺序、敏感字段、输出目录或有歧义的目标需要人工确认。涉及向模型提供方传递额外上下文时先明确范围。文件冲突时停止，请用户指定新目标，禁止覆盖。已有明确授权不重复询问。推送、生产部署与数据库操作遵循仓库单独授权规则。

## Checklist

- [ ] 已核对实际业务能力、页面、处理模块、参数边界和共享影响面。
- [ ] 选定模式，输入数量、授权、顺序、条件和本机资源限制明确。
- [ ] Agent Mode 已显式登记，SSR 与客户端一致，普通 UI、功能和统计策略未变。
- [ ] 工作区、控件与动态行标识稳定唯一，状态、错误和取消可观察。
- [ ] 有效参数读回、应用快照、任务编号、输入代次和当前结果相符。
- [ ] 改参、替换、重排、取消、改回和迟到回调均不能交付旧结果。
- [ ] 版本、正式 Recipe、生成卡片和 JSON 样本已同步，正负校验及拒绝测试通过。
- [ ] Agent 页面无非必要统计、广告、最近记录、用户文件上传或敏感缓存，noindex 且不进 Sitemap。
- [ ] 在真实浏览器验证原处理链和本地输出，确认原件完整，数据读取限于授权字段。
- [ ] 可见性与证据一致，已复核候选、回环及生产范围的列表、直查和 Schema。
- [ ] 相关回归、文档、证据路径、未验证项和 Token Usage 已记录。
