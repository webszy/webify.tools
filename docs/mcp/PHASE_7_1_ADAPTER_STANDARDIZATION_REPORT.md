# Webify MCP Phase 7.1 · 工具适配标准化

2026-12-27，北京时间。**本地验收 PASS。** 六项适配的实际执行与输出通过 Chrome 回归。五种语言的 30 份正式 Recipe 序列化内容与阶段开始时一致。回环 MCP 可发现六项，生产范围仍只允许 Compress Image。未新增工具、执行接口或运行时。

[工具适配指南](TOOL_ADAPTATION_GUIDE.md) · [验收清单](TOOL_ADAPTATION_GUIDE.md#checklist) · [Phase 7 证据](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)

## A. Git 基线与前置验收

- 分支 `main`，本地 HEAD 和 `origin/main` 均为 [a02e0c5](https://github.com/webszy/webify.tools/commit/a02e0c5afecaf9a84dfd3abd9179a69c8dd1f1ef)。起点包含 Phase 7 复验留下的 15 个已修改文件和 1 个未跟踪测试。以开始时的工作区为对照，保留 `.cache/p71/before.json`、`phase7.diff` 和 `untracked`。L 节只计本阶段增量。
- 核对 [Phase 7 报告](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)、六个真实页面、处理器、适配定义和本机证据。`.cache/p7-check/` 下 `sdk3`、`worker`、`agent1`、`independent`、`build`、`lint-final`、`base-types`、`dev-final` 的退出码均为 0。`.cache/e2e/multi-tool-wNlQkP/results.json` 记录五项的 12 个场景和压缩最小回归。合并、EXIF、视频另有三份真实会话的独立验证记录。未发现阻断本阶段的 MCP 问题。
- 基线 [远程 CI 51947358978](https://github.com/webszy/webify.tools/actions/runs/51947358978) 为 FAIL，原因是 `llms-full.txt` 过期。上阶段已在本地按流程生成并复核，尚无该工作区的远程结果。本阶段远程 CI、生产验证和部署均为 NOT RUN。
- [Phase 6](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 的真实生产证据仅限压缩 JPEG。另五项均无生产验收。Phase 7 真实 Agent 只抽样了 Merge PDF、EXIF Viewer 和 Video Trimmer。本阶段所有真实 Agent 会话均为 NOT RUN。

## B. Tool Capability Matrix

以下为各工具当前经审查的 MCP 子集。ID 链接指向英文审查样本，路由取自 [站点注册表](../../app/data/tools.ts)。所有工具使用 DOM Contract 1 和单工具 Recipe 1.0.0，压缩用 Schema 1，其他五项用 Schema 2。

| 工具与输入 | 参数及条件 | 触发、主要状态和取消 | 结果、下载与额外宿主能力 |
| --- | --- | --- | --- |
| Compress Image [compress-image](compress-image.recipe.json)，1 张静态 JPEG / PNG / WebP | JPEG、WebP 整数质量 40–100，默认 82。PNG 固定无损且无质量参数 | 读取就绪后手动提交，处理可取消。有效质量变化使结果失效 | `file`，同格式同尺寸。下载后解码，核对 PNG 像素、压缩或原件回退。回退可能保留原元数据 |
| Resize Image [resize-image](resize-image.recipe.json)，同上 | 宽高整数像素 1–32767，乘积 ≤ 67,108,864。默认锁定，原比例联动，冲突停止。解锁需两边 | 手动提交，可取消。仅锁变化且有效尺寸未变时可保留结果 | `local-file`，同格式。核对锁、输入框和最终宽高再下载，解码验证实际尺寸 |
| Image Converter [convert-image](convert-image.recipe.json)，同上 | JPEG / PNG / WebP 枚举。JPEG 白底，PNG、WebP 保留透明通道。JPEG、WebP 固定编码提示 0.92，无可编辑质量 | 手动提交，可取消。改格式使结果失效 | `local-file`，同尺寸。核对选项、签名、MIME、解码尺寸和透明行为 |
| Merge PDF [merge-pdf](merge-pdf.recipe.json)，显式有序列表 ≥ 2 份 | 非空、非加密且每份至少一页。无标量参数。宿主限制份数、总字节、总页数 | 读取后核对编号、位置和页数，手动合并，可取消。增删重排销毁旧结果 | `local-file`，单 PDF。需有序选取、逐页解析与来源对照。不得扫目录、依文件名重排或上传列表 |
| EXIF Viewer [exif-viewer](exif-viewer.recipe.json)，1 张 JPEG / PNG / WebP | 八项固定键中明确授权的非空去重子集。缺字段不推测 | 选择自动触发，`reading → completed / error`。替换撤销旧读取，无提交或下载按钮 | `local-data`，区分有元数据、无数据、缺字段和失败。宿主按键读局部文本，禁止整页快照、属性写值或回传完整 EXIF |
| Video Trimmer [video-trimmer](video-trimmer.recipe.json)，1 个 MP4 H.264 或 WebM VP8 / VP9 | 字节上限 100 / 50 MiB，取设备与宿主较严者。≤ 8,294,400 像素，1–120 fps。整数毫秒，0 ≤ 起点 < 终点 ≤ 实际时长。固定 free / keep / precise | 探测 60 秒，手动一次提交，处理上限 180 秒。忙时可取消，宿主预算可更短 | `local-file`，MP4 H.264，有音频时默认或首轨 AAC。需视频解码、轨道、实际片段和时长核验。容差 100 ms，无逐帧保证 |

**所有工具共有。** 宿主先获得本地文件授权，启用网络隔离，核对规范来源、唯一文档工作区、版本、模式和稳定 ID。挂载前不可执行，读取、成功与错误可观测。文件内容、路径、Blob URL、凭据及敏感值不进入契约属性或 MCP。浏览器本地处理与模型提供方可见的任务上下文须分别授权。

**同类共有。** 五个手动工具在读取就绪后才允许操作。提交前记录最终输入代次 R 和编号 E，处理成功要求 `completed`、无错误、输入与执行代次均为 R、编号 E + 1。先复核根、结果与下载绑定，再监听下载、独占保存、读盘、解析和检查原件。压缩及两个图像转换有失效预览或 `stale` 保护。PDF 可在变更后直接回到 `ready`。视频保留单独的处理阶段。

**工具专属的结果保护。** 压缩按 `isResultValid` 和实际质量复核。两个转换共用 `current`，比对任务、尺寸、格式和有效 Blob。PDF 的选择编号不复用，每批增删或实际重排都会推进 R，提交锁定顺序和总页数。EXIF 选择一次即推进 R 和 E，替换会额外推进 R 并中止旧解析，读取前后检查绑定。视频比较任务对象和参数快照，代次、中止信号与引擎销毁共同阻止旧 Worker 结果、失败或清理回调覆盖新任务。改回原值不能恢复旧交付。

**未实现或未验证。** 不为 EXIF 提供任意字段、全量读取或额外导出。视频快切、移除片段及其他页面模式未纳入 Recipe。无跨工具编排、通用宿主或第七项适配。Resize Image 和 Image Converter 只有 SDK 证据，其他客户端与五个新工具的生产环境未验证。

## C. 重复实现与工程成本

用起点文件哈希和实际行数对照，按职责统计，表中各行单独计量。生成数据与测试不计入运行时模块。

| 范围 | 标准化前 | 标准化后 | 变化 |
| --- | ---: | ---: | --- |
| Agent 公共模块，含两项图像转换共享定义 | 5 个，273 行 | 6 个，290 行 | 入口、提交与下载的相同步骤集中在一个纯数据模块 |
| 单工具元数据与定义 | 6 个，191 行 | 6 个，195 行 | 继续独立维护各自输入、参数和输出，新增常量导入 |
| 涉及的图像压缩、图像转换、合并 PDF、视频裁剪四个业务目录下的 `constraints.ts` | 1 个 | 4 个 | 新增三份纯业务常量，供实际处理和定义共用 |
| 五个 Schema 2 工具的浏览器测试和公共辅助文件 | 5 个，1,175 行 | 6 个，1,123 行 | 含新增公共文件共减少 52 行，场景断言仍在各自脚本 |
| 发现映射 `catalog.ts` | 97 行，手抄 30 张卡片 | 49 行，手抄 0 张 | 增加 22 行生成脚本和 134 行生成数据，翻译只在原语言目录维护 |
| 专项漂移检查 | 原有版本、样本与 HTTP 断言 | 增加 2 个测试文件 | 覆盖可信模板本身和 Vue 控件声明，补充原有反篡改测试 |

新增适配仍需维护业务子集、授权、稳定控件、动作顺序、结果判据、宿主能力、失败边界、版本和验收记录。工具 URL、语言数组、发现清单、卡片翻译及完整浏览器启动流程不需要另抄。没有根据行数推算工时或 Token 节省比例。

## D. 公共模块调整

- `registeredTools` 集中站点就绪、本地处理、显式登记、模式开关和禁用过滤，供 Mode、进程内查询和发现共用。保留原 SSR、路由跨文档、GA、广告、计数、Recent Tools、缓存、精简布局和 SEO 隔离。页面未添加第二套模式判断。
- [steps.ts](../../app/agent/steps.ts) 将五个定义位置重复的导航与初始等待合一。图像权限、单文件选择、确认参数后单击、下载分别按相同语义复用。合并仍显式要求确认顺序。两种 Schema 共用停止清理策略，压缩保留专属错误码。
- 处理器继续执行原算法。画布限制和质量提示、合并最少份数、视频源约束与精确模式输出判据均由业务模块导出。PDF 页面只将合并条件中的字面量改为同值常量。
- 沿用 `contract.ts`、原工作区和各工具有效性逻辑。DOM 状态、取消和错误优先级有实际差异，未合并状态机。浏览器测试复用 `local-session.mjs`、`multi-tool.e2e.mjs`，提取属性断言、无结果判断和有界等待。文件与数据交付共用 `binding()`，前后检查原工作区、唯一控件、任务与结果。保留原压缩宿主及各类合成输入、授权和解析判断。

## E. 四种适配模式

| 模式 | 复用边界 | 保留在工具内的部分 |
| --- | --- | --- |
| A 单文件转换 | 单文件、本机参数绑定、读回、单次执行和独立解码 | 质量分支、比例联动、格式及透明条件 |
| B 多文件处理 | 有序授权、清单复核、提交和结果绑定 | 稳定选择编号、页数、重排和逐页标识 |
| C 数据提取 | 自动触发、限时等待、绑定前后检查 | 明确字段、缺失语义、纯文本和敏感数据最小化 |
| D 长任务 | 宿主资源预算、有限状态等待、取消和清理 | 毫秒范围、编码能力、轨道与片段验证 |

可执行的接入步骤、停止条件和选型依据见[适配指南](TOOL_ADAPTATION_GUIDE.md)。上述分类仅描述现有六项的可复用部分。

## F. Tool Registry 与 Recipe Registry 一致性

站点工具表负责 ID、分类、路由和页面资格。语言表及站点翻译提供本地化名称、描述。生成脚本只抽取两个字段。适配表是模式、验收与版本来源，正式定义由 `recipe.ts` 显式绑定，类型检查约束新增分支的 ID 集合。存在页面、JSON 示例或生成卡片都不会自动开放 MCP。

| 状态 | 合格页面的 Agent Mode 与进程内 Lookup | 回环列表与直查 | 生产范围列表与直查 |
| --- | --- | --- | --- |
| `implemented` | 允许候选测试 | 拒绝 | 拒绝 |
| `locally_verified` | 允许 | 允许 | 拒绝 |
| `production_verified` | 允许 | 允许 | 允许 |
| `disabled` 或未适配 | 拒绝 | 拒绝 | 拒绝 |

当前压缩为 `production_verified`，另五项为 `locally_verified`。发现数量为回环 6、模拟生产范围 1。仍仅有 `webify_list_tools` 和 `webify_get_execution_recipe`，输入不接受业务参数或文件列表。其余站点工具逐项验证拒绝，未知 ID 和已知但未开放的工具保留不同的 MCP 错误码。

## G. Recipe Drift Prevention

`pnpm test:mcp` 统一运行 Agent、Recipe、MCP 服务以及下列专项检查。现有 [CI](../../.github/workflows/ci.yml) 的 [scripts/ci.mjs](../../scripts/ci.mjs) 通过 `app/**/*.test.ts`、`server/**/*.test.ts`、`scripts/**/*.test.mjs` 收集它们。无需新增工作流。

- [drift.test.mjs](../../scripts/mcp-poc/drift.test.mjs) 独立审查可信定义。验证 ID 唯一且存在、规范路由及固定来源、版本、语言、受支持动作、输入权限、有界等待、任务关联、输出类型、下载或字段读取和停止策略。对照图像、PDF 与视频业务限制。反例覆盖未知动作、缺失执行关联、删去文件或解码复核、错误输出及停止后交付。
- [contract.test.mjs](../../scripts/mcp-poc/contract.test.mjs) 通过注册路由读取 Vue 模板语法树，核对唯一工作区、选择器原生映射、多选、控件、枚举值、动态行前缀、取消及结果字段。重命名、重复 ID 与按位置编号的反例均必须失败。模板检查只验证声明，运行时是否出现、可点击及绑定正确仍由 Chrome 检查。
- [recipe.test.ts](../../app/agent/recipe.test.ts) 保留完整示例、封闭结构、版本与安全负例。对外来 JSON 的逐字段、顺序与原型检查保持原样。[发现测试](../../server/services/mcp/catalog.test.ts) 逐语核对卡片、原始翻译、分类与规范 URL。[HTTP 测试](../../server/services/mcp/http.test.ts) 核对按环境公开的确切分支和直查拒绝。生产单工具的断言独立保留。

## H. 接入流程与标准文件清单

按[指南](TOOL_ADAPTATION_GUIDE.md)执行 01 读实际实现 → 02 选择模式 → 03 确认输入参数、触发与交付 → 04 接入 DOM → 05 登记候选模式 → 06 维护元数据 → 07 编写正式定义 → 08 校验与反例 → 09 Chrome 候选执行 → 10 输出和隐私复核 → 11 按证据晋级并经回环 MCP 复验 → 12 关联回归和报告。每一步的验收条件见指南表格。

| 后续一个适配所需文件 | 操作 |
| --- | --- |
| `app/data/tools.ts`、`app/config/locales.ts`、`app/i18n/` | 先读取已有记录。仅原始站点信息有变化时修改 |
| `app/pages/<原路由>.vue`、相应 `app/composables/`、`app/processing/<模块>/` | 添加稳定属性和有效性复核。按需导出已有约束、补边界测试 |
| `app/agent/registry.ts`、`app/agent/tools/<id>.ts`、`app/agent/recipe.ts` | 登记候选，定义元数据与步骤，绑定正式查询。仅新公共语义才调整共享类型或步骤 |
| `server/services/mcp/cards.generated.json`、`docs/mcp/<id>.recipe.json` | 由翻译与正式 Lookup 生成，审查差异。通常无需改服务端处理逻辑 |
| `scripts/mcp-poc/`、相关 `*.test.ts`、现有夹具目录 | 新增或复用专属场景，接入多工具入口及结果断言。补充漂移反例与独立输出核验 |
| `docs/mcp/` 内规范、验收报告 | 写明版本、实际适配范围、限制、失败和证据，验证后才更新状态 |

## I. AGENTS.md 与文档

[AGENTS.md](../../AGENTS.md) 新增三个必读入口及现有目录分工。[Agent Contract](AGENT_CONTRACT_SPEC.md) 引用统一 Checklist。[Execution Recipe](EXECUTION_RECIPE_SPEC.md) 说明共用步骤与校验入口。[Remote MCP Server](REMOTE_MCP_SERVER_SPEC.md) 说明卡片生成及开放边界。保留原六份样本、历史验收报告和面向公众的介绍页面。

## J. 兼容性与传输成本

从 Git 导出基线定义及其依赖，先确认文件哈希与 Phase 7 工作区一致，再让临时副本的别名指向该副本。用同一 Node 进程逐项对照两套实现的 `JSON.stringify` 结果。五种语言 × 六项定义、两种范围 × 五组列表、两种范围 × 五种语言 × 六次直查全部相等，含拒绝响应。英文格式化样本也逐字节一致。证据为 `.cache/p71/compare-isolated.log`。

| ID | 步数 | 紧凑 UTF-8 字节，前 → 后 | SHA-256 前 12 位 |
| --- | ---: | ---: | --- |
| compress-image | 12 | 3,206 → 3,206 | `3a806799e591` |
| resize-image | 14 | 3,675 → 3,675 | `db7a727f22f5` |
| convert-image | 12 | 3,575 → 3,575 | `b4f6a6cc6672` |
| merge-pdf | 11 | 3,182 → 3,182 | `56ff61c7014c` |
| exif-viewer | 7 | 2,405 → 2,405 | `1082a7dbd525` |
| video-trimmer | 17 | 4,045 → 4,045 | `baa3f81a242e` |
| 合计 | 73 | 20,088 → 20,088 | 逐份相同 |

回环 Worker 结构化卡片集合 2,144 字节，压缩直查 3,287 字节，均与 Phase 7 相同。无接口、版本、输入输出、错误码、必要属性、处理算法或普通页面 UI 变更。仅懂 Schema 1 的宿主可继续执行压缩，遇到 Schema 2 返回 `unsupported_schema_version`。本轮没有测量模型处理这些应答的 Token 数。

## K. 验证结果

以下命令均退出 0。日志及同名 `.exit` 位于 `.cache/p71/`，构建使用项目本地环境，未连接生产数据。

| 命令或检查 | 结果 | 证据 |
| --- | --- | --- |
| `pnpm generate:mcp-cards --check`、`pnpm test:mcp` | PASS，最终 38/38，跳过 0 | `business.log`、`mcp-final.log` |
| `pnpm test:images`、`pnpm test:video-trimmer` | PASS，图像 9 + 7，视频 11。含帧率、像素、编解码器、时长容差、迟到成功与失败 | `business.log` |
| Node 原测试入口执行 `app/processing/pdf/{pdf,pages,processors}.test.ts` | PASS，24/24，含共享 PDF、顺序、错误与取消恢复 | `pdf.log` |
| `node scripts/ci.mjs plan` | PASS，现有机制发现 105 个测试文件。只检查收集计划 | `plan.log` |
| `pnpm lint`、`pnpm typecheck`、`git diff --check` | PASS | `lint-final.log`、`types-final.log`、工作区检查 |
| `pnpm build` | PASS，存在大于 500 kB 的分块及插件耗时提示 | `build.log`、`local-build/` |
| `pnpm test:mcp:worker` | PASS，2025-11-25 与 2026-07-28，44 个负向请求，访问计数未变 | `worker.log`、`worker.json` |
| `pnpm test:mcp:multi` | PASS，正式回环查询，Chrome 159.0.8154.113 与 Playwright SDK | `chrome.log`、`.cache/e2e/multi-tool-Zm6UHG/results.json` |

**浏览器与输出。** `candidate=false`。五项共 7 个 Agent 场景和 5 个普通模式对照，另有压缩最小回归。只使用合成文件。普通 Resize 对照检查无效值与最小联动，普通 Merge 对照检查读取、重排和移除。文件交付与独立解析由 Agent 场景覆盖。

| 工具 | 本轮 Playwright SDK | 独立核对及失效保护 |
| --- | --- | --- |
| Compress Image | PASS | JPEG 320×192，质量 65，166,372 → 25,904 字节。原件保留，改回参数仍失效 |
| Resize Image | PASS | 联动 161×97，解锁 120×80，只指定高 117×73。拒绝无效值，换图恢复，旧结果不复活 |
| Image Converter | PASS | 经签名、MIME 和解码核对 JPEG / WebP 均为 256×160。5,120 个半透明源像素按格式白底或保留。拒绝无关质量与非法格式 |
| Merge PDF | PASS | 3 个原件、6 页。R/E 从 1/1 变为 2/2。输出从 C1 C2 C3 A1 A2 B1 改为 A1 A2 C1 C2 C3 B1，旧结果失效，另测移除重选及坏输入 |
| EXIF Viewer | PASS | 仅核对 Model、DateTimeOriginal 和缺失的 LensModel。替换及错误恢复后确认无元数据，下载 0 |
| Video Trimmer | PASS | 请求 1,000–3,000 ms，测得 1,000–2,991 ms。输出 2,000 ms、60 帧、H.264 + AAC。实际取消和 100 ms 宿主预算超时均关闭 Worker，可重选，均无下载 |

**隔离。** Agent 场景含压缩共 575 次 HTTP 尝试，全部本机。上传、非必要统计、广告、计数、意外请求、敏感标记命中及错误均为 0。检查 SSR、挂载后模式、规范地址、noindex、禁止缓存、近期工具记录、Sitemap 和普通模式对照。普通页的分析请求用测试环境模拟，打开像素被拦截。该结果仅覆盖本机构建。

**异常和范围。** 补充字节对比时首次用 `node --input-type=module` 加载别名钩子报 `ERR_INPUT_TYPE_NOT_ALLOWED`，退出 1。改用临时 `.mjs` 文件以项目标准方式运行，普通和隔离依赖对比均退出 0。正式专项检查无失败。未重复 Phase 6 实际 Agent、Phase 7 全部矩阵、Recovery 或其他工具全量测试。既有 `.output` 和 Phase 7 Worker 证据均已恢复。

## L. 文件变更清单

相对 Phase 7 工作区共修改 33 个文件、新增 11 个。下列花括号表示同目录的各个文件。

| 范围 | 修改 | 新增 |
| --- | --- | --- |
| 仓库与文档 | `AGENTS.md`、`package.json`、`docs/mcp/{AGENT_CONTRACT_SPEC,EXECUTION_RECIPE_SPEC,REMOTE_MCP_SERVER_SPEC}.md` | `docs/mcp/{TOOL_ADAPTATION_GUIDE,PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT}.md` |
| Agent 公共层 | `app/agent/{registry,mode,mode.test,recipe,recipe.test}.ts` | `app/agent/steps.ts` |
| 适配定义 | `app/agent/tools/{compress-image,image-transform,resize-image,convert-image,merge-pdf,exif-viewer,video-trimmer}.ts` | 无 |
| 图像与 PDF | `app/processing/image-transform/processor.ts`、`app/processing/merge-pdf/{merge,processor}.ts`、`app/pages/document-tools/merge-pdf.vue` | `app/processing/{image-transform,merge-pdf}/constraints.ts` |
| 视频 | `app/processing/video-trimmer/{commands,processor,trimmer.test}.ts` | `app/processing/video-trimmer/constraints.ts` |
| 发现 | `server/services/mcp/{catalog,catalog.test,http.test}.ts`、`scripts/mcp-worker.mjs` | `scripts/generate-mcp-cards.mjs`、`server/services/mcp/cards.generated.json` |
| 浏览器与一致性 | `scripts/mcp-poc/{multi-tool.e2e,image-recipes,merge-recipe,exif-recipe,video-recipe}.mjs` | `scripts/mcp-poc/{recipe-dom,contract.test,drift.test}.mjs` |

未改动的 Phase 7 复验文件，如 `public/llms-full.txt`、EXIF 页面、历史报告和已有未跟踪的视频测试，不计入本阶段清单。两阶段共同编辑的文件以起点哈希区分变更。

## M. Phase 8 准备情况

可以按指南逐项评估候选工具。当前静态控件检查面向这六项已有的模板结构。出现不同的组件转发、列表身份或数据读取方式时，应补对应声明检查及真实状态测试，避免把例外当成全局规则。需要新动作或输出语义时先评审严格宿主兼容性。远程 CI、生产启用和真实 Agent 兼容性各自需要独立证据。本阶段未启动下一批适配，未提交、推送、部署或登记 Changelog。

## N. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，均由开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase71-adapter-standardization-20261227`。

Source 为主会话本轮与三个直属协作会话的 `token_usage_record`。逐响应去重，合计与各自的 `turn_token_usage` 一致，主会话另与任务开始前后的线程增量复核。截止北京时间 2026-12-27 00:31:39，不含 Phase 7、此后填表与最终回复。Input 包含 Cached，Total 为 Input 加 Output。未写入 Changelog 或站点 Token 表。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话本轮 | 6,917,781 | 37,461 | 6,749,044 | 6,955,242 |
| 三份协作会话合计 | 5,314,574 | 21,908 | 5,153,342 | 5,336,482 |
| 本阶段合计 | 12,232,355 | 59,369 | 11,902,386 | 12,291,724 |
