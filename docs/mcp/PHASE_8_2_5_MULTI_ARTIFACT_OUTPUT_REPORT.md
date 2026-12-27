# Phase 8.2.5 · 多产物、归档与 SVG 安全验证

**本阶段三项本地验收通过。** Sprite 在同一次计算中交付了三份相互核对的文件。Favicon 的位图包和矢量包分别通过 9 项和 10 项成员检查。SVG 对实际下载字节做惰性解析，验证了变小和大小不变两种结果。三项均已晋级 `locally_verified`，生产资格未变。

**本次构建可发现 14 项。** 从注册表、五语定义及已有验收记录能确认的前置工具为 11 项。17 项的预期依赖另外三项先完成验收。下文区分本次构建、共享工作区中并行进行的适配和生产范围。SDK 测试使用真实页面和合成输入，未执行真实 Agent 会话。

## A. Git 基线及前置状态

- 2026-12-27 北京时间，`main`，HEAD 与 `origin/main` 为 `201894429da00a5135fe97fc8ecae6d89a0c23e4`。起点工作区有未提交的 8.2.2、8.2.3 代码和生成件。早期清单见 `.cache/p825/before`。隔离开发、合并后在共享目录复查，未回退并行编辑。
- 已核对 [AGENTS.md](../../AGENTS.md)、[页面规范](../TOOL_PAGE_COMPONENT_SPEC.md)、[适配指南](TOOL_ADAPTATION_GUIDE.md)、[DOM 契约](AGENT_CONTRACT_SPEC.md)、[执行规范](EXECUTION_RECIPE_SPEC.md)、[8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)、[8.2.2](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md) 和 [8.2.3](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md)。起点工作树和可见 Git 历史未找到 8.2.1、8.2.4 报告。未凭候选名单补写通过结论。
- 起点 9 项可发现，Palette Extractor、Crop Image 为在验候选。两项经并行任务本机验收后，接入本阶段前的基线为 11 项。8.2.5 最终构建 ID 为 `0e301df0-cfe1-48db-a4d9-0a284e5dd414`，本地环境，含未提交改动。以下协议、网络和浏览器统计均绑定该构建。

## B. 三个工具的实际范围

| 工具 | 输入及业务边界 | 页面动作及实际输出 |
| --- | --- | --- |
| [Sprite](../../app/pages/image-tools/sprite-normal-map-generator.vue) | 一张静态 PNG，64 MiB，按整张图计算平滑填充后 ≤ 4,194,304 像素 | 四项小数、DirectX、分帧开关及帧宽高。自动计算法线 PNG，分帧可选颜色 PNG 和帧 JSON。 |
| [Favicon](../../app/pages/favicon-generator.vue) | 静态 JPEG、PNG、WebP 或经净化的 SVG。20 MiB、单边 8192、1600 万像素。UTF-8 SVG 另限 1 MiB、1500 元素、深度 32、样式长度 32768 | contain / cover，内边距、背景、名称与颜色。预览稳定后只选 ZIP、ICO 或 HTML。Manifest 随 ZIP 提供。 |
| [SVG Optimizer](../../app/pages/image-tools/svg-optimizer.vue) | SVG 文件和净化后内容各限 5 MiB | 保留精度或 2–5 位，三个布尔选项。自动优化，下载一份当前 SVG。 |

继续使用原生文件控件、浏览器处理器、Worker、WASM、DOMPurify、SVGO 及业务导出器。复用原页面的预览和取消能力。未改处理算法、普通模式布局、语言资源、图标尺寸、清单字段、公共路由、站点统计规则、依赖或 CI 门禁。

## C. 公共模块复用

- 延续 Pattern A、`useAgentMode`、FilePicker、[步骤定义](../../app/agent/steps.ts)和现有文档生命周期。参数变化只更新计算，替换输入更新代次 R。结果依赖 R、执行编号 E、应用值和当前工作区。错误、取消、替换、过期、超时或检查能力不足时停止。
- 沿用自动重算、防抖、条件参数、颜色规范化、分支授权、预监听单次生成及下载。沿用 Schema 4 对列表顺序、源像素和实际数量的约束思路。Sprite 只读帧网格，无需引入坐标动作。保留色板的数据与文件分支。
- 复用 [本地隔离](../../scripts/mcp-poc/local-session.mjs)、[DOM 等待](../../scripts/mcp-poc/recipe-dom.mjs)、[SDK 入口](../../scripts/mcp-poc/multi-tool.e2e.mjs)和[独占写入](../../scripts/mcp-poc/staged-download.mjs)。在 [PNG 检查](../../scripts/mcp-poc/alpha-icon.mjs)上增加有界 RGBA8 解码，覆盖 CRC、连续 IDAT、精确展开长度和多余压缩流。独立解码只核验下载物。

## D. Schema 与宿主能力

三份定义采用 **Schema 5 / Recipe 1.0.0 / Agent Contract 1**。保留 `local-file` 和既有动作。严格旧定义无法表示一组有限成员的同任务绑定、受限文本、归档配置和惰性验证。只支持 Schema 1–4 的宿主在导航前拒绝。新宿主仍须先核对具体能力、用户许可及本地预算。

| 新能力 | 实现与边界 |
| --- | --- |
| `artifactGroup`、`spriteConsistency` | 一个源文件、同一 E、显式的 1–3 件。逐件暂存验证、整组核对后独占写入。严禁任意批任务。 |
| `zipStructure`、`icoStructure` | 仅解析当前 Favicon 导出器的平坦 STORE 包与含 PNG 帧的 ICO。 |
| `inertHtml`、`manifestReferences`、`inertSvg` | 静态解析声明、清单与 XML/CSS。禁止脚本、网络读取、外部实体和指令解释。 |

验收宿主使用更小的合成样本预算，输入、输出或整组输出各限 2 MiB，源图至多 1,048,576 像素。页面上限不等于本机已执行过最大输入。例程没有通用任意文件转换命令。更多约束见 [执行规范第 12 节](EXECUTION_RECIPE_SPEC.md#12-schema-5-的交付与惰性验证)。

## E. 三份正式 Execution Recipe

从 `getExecutionRecipe(id, 'en')` 导出完整 JSON，再用回环 MCP 的 `structuredContent.recipe` 核对。下表为正式地址和紧凑 UTF-8 字节数。SDK 仅把经核准的路径映射到本轮回环 Worker。

| 正式定义和样本 | Agent Mode URL | 步骤 | Bytes |
| --- | --- | ---: | ---: |
| [Sprite](../../app/agent/tools/sprite-normal-map-generator.ts) · [JSON](sprite-normal-map-generator.recipe.json) | `https://webify.tools/en/image-tools/sprite-normal-map-generator?mode=agent` | 18 | 6,410 |
| [Favicon](../../app/agent/tools/favicon-generator.ts) · [JSON](favicon-generator.recipe.json) | `https://webify.tools/en/favicon-generator?mode=agent` | 20 | 7,390 |
| [SVG](../../app/agent/tools/svg-optimizer.ts) · [JSON](svg-optimizer.recipe.json) | `https://webify.tools/en/image-tools/svg-optimizer?mode=agent` | 14 | 4,686 |

## F. Sprite 多产物及帧信息

[业务设置](../../app/processing/sprite-normal-map/settings.ts)规定强度、细节、平滑、体积默认分别为 1.5、6、0.6、1.15。上限均为 8，平滑下限 0.6，其余为 0。无量纲，步长 0.05，最多两位小数。校验百分之一刻度往返和相对下限的步长，拒绝 0.61、1.555、非数值及越界，不舍入改变任务。按业务 f32 填充函数检查整图预算。分帧宽高为正整数源像素，须分别整除源宽高。

[Chrome 专项](../../scripts/mcp-poc/sprite.mjs)使用 32×32 明确亮度梯度及透明区，顶部两帧相同且下方邻帧不同。首次输入立即调度，改参防抖 250 ms，调度时分配 E。读回控件、有效值、实际应用值和网格。预览缩放保持原编号，光照未纳入生成参数。

| 真实页面场景 | 结果 |
| --- | --- |
| 默认参数，仅法线 | E1，1,341 B。普通模式与首次回环 Agent 均通过。 |
| 不分帧，强度 1.55 | E2，仅法线 1,346 B。核对非分帧也会重算。 |
| 强度 1.65、细节 5.95、平滑 0.75、体积 1.25、DirectX 开，16×16 帧 | R1/E9，2 列 2 行。法线 1,757 B、颜色 324 B、JSON 147 B，共 2,228 B。 |
| 失效和恢复 | 帧宽 7 拒绝，旧按钮不能下载。恢复 16 后得到新任务。强度改为 2.15 再改回 1.65，等待期间结果和三入口均消失。E12 完成后损坏替换进入 R2，无可交付组。 |

逐像素核对 Alpha、透明区中性向量、向量长度、蓝通道和正反梯度的绿色通道。分帧两块重复内容在边界处法线相同。颜色图逐通道等于源图。交换两图被拒。JSON 实际导出规则网格，没有逐帧坐标字段。核对整图、帧宽高、列数、帧数及四项 `[100,1]` 延时，按行推得 (0,0)、(16,0)、(0,16)、(16,16)，均在两张图内。

每次只点击授权成员，一件一次，先监听下载。组上限 64 MiB，验收另限 2 MiB 和共享 30 秒期限。核对原件、文档、R/E、参数、文件数与成员字节后才写盘。预检冲突，独占创建、读回并核对文件身份。验证失败不提交。模拟第二件被并发占用时，第一件已保存，报告 `saved=['normal']` 并停止，冲突文件保持原样。仅清理本任务临时件。依赖隔离目录，不承诺文件系统事务、原子提交或回滚。

## G. Favicon ZIP、ICO、Manifest 与 HTML

[页面用例](../../scripts/mcp-poc/favicon.mjs)按布局、清单修订号与当前预览确认导出。内边距范围 0–30%，默认 10%，步长 1。实色背景才接受颜色。六位 HEX 统一小写。名称与短名称只接受单行字符串，分别限 120、40 个 UTF-16 代码单元。拒绝非字符串、非法代理项、NUL 和 CR/LF，去空白后空值取页面本地化占位。清单按 UTF-8 JSON 转义。名称只读原控件和实际清单，DOM 属性不复制文本。

| 请求 | 下载结果 | 独立核验 |
| --- | --- | --- |
| 位图完整包 | E9 → E10，20,091 B，9 项，展开 19,025 B | cover、18%、实色 #dfe4bb，主题 #1b327c、背景 #234567。含多语言、引号、尖括号、& 和 emoji 的名称按纯文本往返。 |
| SVG 完整包 | E1 → E2，20,718 B，10 项，展开 19,554 B | 现有净化去除事件和外链图像。检查内层 SVG 的 viewBox、宽度、颜色和空白短名回退。 |
| 仅 ICO | E1 → E2，507 B | 只下载一次，内部三帧可解码，无 ZIP。 |
| 仅 HTML，普通模式 | E1 → E2，330 B | 仅验证 link 声明。独立片段不附带包内资源。 |

- [包验证器](../../scripts/mcp-poc/favicon-verify.mjs)从正式定义与 [model.ts](../../app/processing/favicon/model.ts) 获取清单。六份 PNG 边长为 16、32、180、192、512、512。核对中心、边缘与背景采样，检查 Apple 和 maskable 布局。ICO 逐帧验证 16/32/48 的目录字段、连续偏移、长度、位深、PNG 结构与实际解码结果。16/32 帧字节与对应 PNG 一致。
- `site.webmanifest` 核对名称、颜色、图标用途、格式及尺寸。`favicon.html` 先比对逐行声明，再用惰性片段解析核对标签、属性和包内目标。仅矢量输入包含 `favicon.svg`。另检查局部 use 和渐变链接，拒绝重复 ID、悬空、非法类型、环、深度超过 48 或重复展开成本超过 10,000 的引用。宿主把导出包装层计入预算。
- 仅在内存检查 STORE，展开量 ≤ 8 MiB，压缩比 ≤ 1，嵌套深度 0。验证结束记录、目录、本地头、UTF-8 单层白名单、连续性和各项 CRC。合成反例覆盖穿越、绝对路径、重名、伪造属性或尺寸、嵌套、压缩、越界、无效 ICO、错误引用与活动标签。无自动解包、联网打开或执行。
- 预览圆角不影响 E。修改名称再还原也撤销旧包，损坏替换 R2 禁止所有导出，同文件重选 R3 恢复到待导出态。导出只有所选按钮携带本次结果。没有剪贴板操作。

## H. SVG 结构与安全

使用[既有合成夹具](../../app/processing/svg/fixtures.ts)，[SDK](../../scripts/mcp-poc/svg.mjs)逐次确认有效参数和应用值。精度默认保留，支持 2–5。多轮、移除元数据、移除普通注释默认关闭。拒绝非法类型、任意插件和严格视觉等价任务。等待当前 Worker 完成，输入字节减实际下载字节得到有符号节省量。

| 场景 | 输入 → 输出 | 结果 |
| --- | --- | --- |
| 普通模式保留精度 | 269 → 238 B | 减少 31 B，保留长小数、元数据和注释。 |
| 最小 SVG | 41 → 41 B | `same_size`，减少 0 B。 |
| 含活动内容的样本 | 1,061 → 366 B | 减少 695 B，显示 `input_markup_changed`。脚本、事件和非法资源已去除。原有 HTTPS 锚点保留，未访问。 |
| 两位精度、多轮、移除元数据和普通注释 | 269 → 172 B | E5，减少 97 B。路径含 1.12、2.99，保留许可注释。 |

[惰性校验器](../../scripts/mcp-poc/svg-inert.mjs)严格解码 UTF-8，在无脚本、无资源加载的独立 XML 文档中校验根、命名空间、宽高与 viewBox。拒绝 DTD、外部实体、处理指令、活动元素、事件、外部图片、未知命名空间和未审查 CSS。限制 `<` 数量 8192、元素 4096、树深 64、每元素属性 128、CSS 65536 B。仅按授权原值核对 HTTP(S) 或 mailto 锚点。标记变化警告不证明恶意性。没有执行下载内容、访问链接或降低 CSP 和 Sandbox。

再改参时旧结果和下载立即消失，E6 取消，显式重试 E7，损坏替换无法交付旧结果。`larger` 保留负节省量语义，本轮浏览器未生成变大样本。结构验证不能证明视觉等价。

## I. Agent Mode 网络与隐私

以下为最终复验中三工具各自的全新隔离上下文，限 Agent Mode。HTTP 尝试均为同源回环 GET。按构建资源清单检查发起的 Worker，单独记 WASM 请求。

| 工具 | Agent 场景 | HTTP 尝试 / 允许 | Worker 启动 | WASM 请求 |
| --- | ---: | ---: | ---: | ---: |
| Sprite | 2 | 138 / 138 | 3 | 2 |
| Favicon | 3 | 241 / 241 | 0 | 0 |
| SVG Optimizer | 3 | 204 / 204 | 3 | 0 |

合计 583 次。上传、GA、广告、打开计数、意外连接、合成标记泄漏和浏览器错误均为 0。校验唯一工作区、SSR 到客户端状态、noindex、no-store、无 Set-Cookie、无最近使用。宿主阻止 Service Worker。dev 还核对 CacheStorage、IndexedDB 为空和本地存储无合成标记。普通页面按既有对照规则模拟统计请求，不计入上表。两种模式均未将输入、名字、清单或下载物传入 MCP。

## J. 既有工具兼容性

[注册表](../../app/agent/registry.ts)与[严格校验器](../../app/agent/recipe.ts)沿用旧定义，未批量升级。以接入本阶段三项工具前的快照逐字比较 11 × 5 = 55 份既有序列化结果，全部相同。更早的工作区快照中，前九项的 45 份也一致。另两项在 8.2.3 验收前收紧了文本和裁剪规则，采用其验收版做比较。

| Schema | 接入前可核对的工具 |
| --- | --- |
| 1 | Compress Image |
| 2 | Resize Image、Image Converter、Merge PDF、EXIF Viewer、Video Trimmer |
| 3 | Make Picture Black and White、App Icon Alpha Remover、Compress Image to Target Size |
| 4 | Palette Extractor、Crop Image |

共用暂存、PNG 结构与解码改动选择 App Icon Alpha Remover 做 3 个代表性浏览器回归。保留此前有效的全套证据。未取得 PNG Optimizer、HEIC 和 slimdeer 在本阶段之前已验收的三份基准，无法将 11 份兼容性证据扩大为 14 份。

## K. MCP Discovery

候选先登记 `implemented`，仅使用进程内查询和实际页面验收。候选通过后才改为 `locally_verified`，按现有脚本更新 [Discovery Cards](../../server/services/mcp/cards.generated.json) 并重建。回环 `/api/mcp` 的 `webify_list_tools` 与 `webify_get_execution_recipe` 在 `2026-07-28`、`2025-11-25` 两版协议均验证通过。各版 1 个原压缩工具及 13 个扩展工具，共 14 个。服务关闭返回 404，44 次负向及并发请求含 39 次拒绝，站点计数未变。

服务仍只有两个只读查询。生产范围模拟只允许 `production_verified` 的 Compress Image。未对公网追加测试、触发远程 CI、提交、推送、部署或迁移。未登记 Changelog。

## L. 测试、首次失败及文件变更

生产构建使用 `BUILD_ENVIRONMENT=local` 和 `NUXT_PUBLIC_SITE_URL=https://webify.tools`。开发检查使用独立副本，三个页面与验收版一致。核对页面状态、资源释放和契约后检查安全边界，再验证实际 Chrome、翻译及发现入口。以下均为本地结果。

| 检查 | 结果与证据 |
| --- | --- |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 均退出 0。候选重建、晋级后重建均完成。见 `lint3.log`、`type-final.log`、`build-candidate2.log`、`build.log`。 |
| `pnpm test:mcp` | 本阶段 65/65。含三份定义、版本拒绝、参数及能力篡改、控件、漂移、失效、文件冲突及安全负例。见 `test3.log`。 |
| `pnpm test:sprite-normals`、SVG 定向单测 | 7/7 和 5/5。真实 WASM 覆盖方向、透明、逐帧隔离与预算。SVG 使用 `node --experimental-transform-types --import ./scripts/alias-register.mjs --test --test-name-pattern='optimizes a normal\|precision shortens\|metadata and ordinary\|strips scripts\|aborts\|terminates' app/processing/svg/optimize.test.ts app/processing/svg/processor.test.ts`，见 `sprite.log`、`svg.log`。 |
| `pnpm test:mcp:multi --candidate sprite-normal-map-generator favicon-generator svg-optimizer` | 11/11。`.cache/e2e/multi-tool-EUgQtq/results.json`。 |
| `pnpm test:mcp:worker` | 两版协议、列表和直查、关闭状态、负例和计数保护通过，见 `worker.json`。 |
| `pnpm test:mcp:multi sprite-normal-map-generator favicon-generator svg-optimizer app-icon-alpha-remover` | Chrome 159.0.8154.113，新增 11 个、共享模块回归 3 个，全通过。首次 `.cache/e2e/multi-tool-YenVDl/results.json`，宿主边界修正后 `.cache/e2e/multi-tool-h8wUJB/results.json`。 |
| `pnpm generate:mcp-cards --check`、正式 JSON 与序列化比对、`git diff --check` | 通过。见 `cards-final.log`、`samples.log`、`accepted.log`。另核对并行加入两份候选后本构建 14 × 5 份定义逐字不变，`compare14.log`、`shared-cards.log` 和 `shared-tests.log` 记录当时共享工作区 MCP 70/70。 |
| `pnpm dev --port 3251` + 真实 Chrome | Agent 五语均通过实际语言切换，含首次选择、无效文件、恢复、长文件名、同文件重选及适用的弹窗、重置。1440、768、390、320px 共 200 次 Agent 状态检查，普通模式英文 28 次。无横向溢出或越界控件，入口居中且 ≤ 960px。观察到 15 页读取和处理状态。 |
| `app/i18n/catalog.test.ts` | 7/7。en、zh-cn、zh-tw、ja、es 沿用现有文案和无障碍标签，无新增用户文案。检查错误、预览、输出、按钮和参数，无原始 key。 |
| `pnpm check:seo` → `pnpm check:geo` | 均传入 `http://localhost:3251 https://webify.tools` 及对应证据路径。SEO 303/303、重定向 512/512、无效路由 14/14、FAQ 60 项。Sitemap 295 个 canonical，与 robots、语言链接及索引规则一致，排除 Agent 查询。GEO 300/300，核对 220 份工具说明及 SSR 内容。 |
| `pnpm check:llms` → `pnpm test:llms` | 生成一致，9/9。两份实际响应 HTTP 200，UTF-8 10,331 / 991,994 B，与生成文件及共享目录逐字相同。未手改公共文件。 |

**首次失败与修复**

1. 开发中并行类型检查曾报告 Favicon 属性推断 TS7053，退出 2。补齐结果绑定类型。首次隔离 Lint 因 Sprite 脚本未使用的解构变量退出 1，已删除。完整检查随后通过。
2. 首次 SVG 候选退出 1。Agent SSR 仍带面包屑 JSON-LD，断言终止时网络收尾也超时。只在普通页面挂载相应结构化内容和说明，保留普通 SEO。重建复验通过。
3. 首轮 dev 混合测试退出 1，普通模式的预期 GA 脚本被隔离器拦截，三个 Agent 组均无错误。按既有普通模式对照规则仅模拟指定脚本请求，单独复查三组普通模式。Agent 白名单未放宽。
4. 首次 SEO 299/303，退出 1。dev 热更新期间四个无关西语页面超时。逐页直查均为 200，开发服务稳定后按相同门禁复查 303/303。未删减断言。
5. 交叉复核发现宿主曾把非分帧固定为 E1，已依据有效参数是否变化核验编号。另加目标被替换时保留替换件、Favicon 局部引用循环与预算反例。复查 65 个专项及 14 个浏览器场景均通过。

证据位于 `.cache/p825/`，各命令保留 `.log` 和 `.exit`。dev 的本地脚本、JSON 和截图位于其下 `lab/.cache/p825/`。`dev-84K8RR/` 含 56 张 Agent 截图和首次对照，`dev-0U4eMB/` 含 28 张复验截图。`seo.json`、`seo2.json`、`geo.json` 记录渲染结果。验收构建归档于 `local-build/`，核验后还原了原有的构建目录和 Worker 证据。不提交下载物、运行日志或截图。

**本阶段涉及的文件**，共用文件只列本阶段增量。

| 路径 | 文件 |
| --- | --- |
| `app/agent/` | `recipe.ts`、`recipe.test.ts`、`registry.ts`、`tools/sprite-normal-map-generator.ts`、`tools/favicon-generator.ts`、`tools/svg-optimizer.ts` |
| `app/pages/` | `image-tools/sprite-normal-map-generator.vue`、`favicon-generator.vue`、`image-tools/svg-optimizer.vue` |
| `app/composables/` | `useSpriteNormalMap.ts`、`useFaviconGenerator.ts` |
| `app/processing/` | `sprite-normal-map/settings.ts`、`favicon/{model,generate,source,svg}.ts`、`svg/{measure,fixtures,optimize.test}.ts` |
| `scripts/mcp-poc/` | `contract.test.mjs`、`drift.test.mjs`、`multi-tool.e2e.mjs`、`recipe-dom.mjs`、`alpha-icon.mjs`、`staged-download{,.test}.mjs`、`sprite{,.test}.mjs`、`favicon{,-verify,.test}.mjs`、`svg.mjs`、`svg-inert{,.test}.mjs` |
| `server/services/mcp/` | `cards.generated.json` |
| `docs/mcp/` | E 节三份 JSON、`TOOL_ADAPTATION_GUIDE.md`、`AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md`、本报告 |

## M. Phase 8.2 图片类适配矩阵

复用 [8.2.2 的本机验收](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md) 和 [8.2.3 的本机验收](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md)，分别覆盖新增工具 13 个和 9 个 SDK 场景。本阶段另有 11 个。表中“通过”指已有浏览器和本地契约证据。真实 Agent 和生产验收独立列出。“未知”表示没有可核对证据。未重跑十一项历史矩阵。

| 阶段与工具 | Contract | Agent Mode | Recipe | Schema | 本地 Chrome | 真实 Agent | 输出验证 | 本地 Discovery | 生产验收 | 已知限制 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 8.2.1 PNG Optimizer | 未查得 | 未查得 | — | — | 未知 | 未知 | 未查得 | 否 | 未知 | 缺报告、注册及正式定义 |
| 8.2.2 Make Picture Black and White | 1 | 通过 | 1.0.0 | 3 | 通过 | 未运行 | 灰度、阈值、透明度和实际下载 | 是 | 未运行 | 预览后需触发全尺寸生成 |
| 8.2.2 App Icon Alpha Remover | 1 | 通过 | 1.0.0 | 3 | 通过 | 未运行 | RGB8、无 tRNS、合成像素 | 是 | 未运行 | PNG，底色须不透明 |
| 8.2.2 Compress Image to Target Size | 1 | 通过 | 1.0.0 | 3 | 通过 | 未运行 | 目标字节、原件回退、未达标拒交 | 是 | 未运行 | 十进制 KB/MB，尺寸变化须授权 |
| 8.2.3 Palette Extractor | 1 | 通过 | 1.0.0 | 4 | 通过 | 未运行 | 有序颜色与 CSS、JSON、PNG | 是 | 未运行 | 采样后颜色数可不足，单选输出 |
| 8.2.3 Crop Image | 1 | 通过 | 1.0.0 | 4 | 通过 | 未运行 | 方向修正、源矩形和像素 | 是 | 未运行 | 需要明确的整数选区 |
| 8.2.4 HEIC to JPG | 1 候选 | 已声明 | 1.0.0 | 6 | 待核验 | 未知 | 待核验 | 否 | 未知 | 并行候选，解码器首图 |
| 8.2.4 Compress Images with slimdeer | 1 候选 | 已声明 | 1.0.0 | 6 | 待核验 | 未知 | 待核验 | 否 | 未知 | 并行候选，JPEG、PNG、APNG |
| 8.2.5 Sprite Normal Map Generator | 1 | 通过 | 1.0.0 | 5 | 通过 | 未运行 | 法线、源颜色、帧网格、同一 E | 是 | 未运行 | 仅静态 PNG，逐件提交 |
| 8.2.5 Favicon Generator | 1 | 通过 | 1.0.0 | 5 | 通过 | 未运行 | ZIP、ICO、PNG、清单、HTML、SVG | 是 | 未运行 | 只验现有 STORE 清单，单选输出 |
| 8.2.5 SVG Optimizer | 1 | 通过 | 1.0.0 | 5 | 通过 | 未运行 | XML/CSS、精度、注释和字节变化 | 是 | 未运行 | 合法锚点可保留，无视觉等价保证 |

本次构建中，图片类清单 8/11 具备本地验收证据。截至北京时间 2026-12-27 11:19:39，共享工作区已出现 8.2.4 的 `heic-to-jpg`、`compress-image-with-pngdeer` 两份 Schema 6 候选，该时点记录为 `implemented`。它们未进入本次构建。后续验证状态以各自阶段的证据为准，不能把进程内可查的 16 份定义当成本次回环实测数量。

## N. 后续文档类工具可复用的能力

可以沿用先核授权、同一任务绑定、限额暂存、独占写入、磁盘读回、实际已保存成员报告和惰性引用检查。文档容器需按自身格式另定成员、关系、资源与活动内容策略。Favicon STORE 验证器不能直接验证任意 ZIP 或办公文档。未接入文档工具，也未开始 Phase 8.3。

## O. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase825-multi-artifact-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 11:19:48，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 21,413,456 | 50,115 | 21,037,238 | 21,463,571 |
| 三份协作会话合计 | 16,922,719 | 51,390 | 16,543,056 | 16,974,109 |
| 本阶段合计 | 38,336,175 | 101,505 | 37,580,294 | 38,437,680 |
