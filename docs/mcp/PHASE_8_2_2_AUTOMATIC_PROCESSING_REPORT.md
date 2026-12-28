# Webify MCP Phase 8.2.2 · Automatic Processing & Conditional Parameters

**三项新增适配本地验收 PASS。** Chrome 通过回环 MCP 查询正式定义，执行了三个工具的 13 个场景，另有 Image Converter 兼容性回归 2 个场景。全部通过。当前可发现 **9 项**，生产配置只允许 Compress Image。缺失的 Phase 8.2.1 不能计入已验收范围。

## A. Git 基线及 Phase 8.2.1 状态

- 2026-12-27，北京时间。分支 `main`，起点工作区干净，HEAD 与 `origin/main` 均为 [201894429da00a5135fe97fc8ecae6d89a0c23e4](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)。[Webify CI #9](https://github.com/webszy/webify.tools/actions/runs/52031349536) 为 success，仅证明基线。本次未提交、未推送，远程 CI **NOT RUN**。
- 核对 [AGENTS.md](../../AGENTS.md)、[组件规范](../TOOL_PAGE_COMPONENT_SPEC.md)、[适配指南](TOOL_ADAPTATION_GUIDE.md)、[DOM 契约](AGENT_CONTRACT_SPEC.md)、[Recipe](EXECUTION_RECIPE_SPEC.md)、[服务规范](REMOTE_MCP_SERVER_SPEC.md)、[7.1 证据](PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT.md) 与 [8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)。逐项核对三页、实际处理路径及测试。
- **Phase 8.2.1 基线核验 BLOCKED**。当前工作树、可见 Git 历史与分支没有 `PHASE_8_2_1_PNG_OPTIMIZER_REPORT.md`，适配注册表、正式定义和样本也没有 PNG Optimizer。可确认的基线为 6 项。没有补做或开放该工具。若后续提供对应提交，应先合并并验证它的版本、样本和状态，再评估第十项。

## B. 实际范围

| 工具 | Agent Contract v1 | Agent Mode | Recipe | Playwright SDK | 独立输出 | 本地发现 | 真实 Agent | 生产验收 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Make Picture Black and White | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |
| App Icon Alpha Remover | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |
| Compress Image to Target Size | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |

三项均属于 Pattern A 单文件转换。黑白图先预览再生成，图标直接自动产出，目标压缩手动启动搜索。保留原页面及原交互，使用既有 Canvas、编码器、Worker、取消和资源释放机制。未改灰度、阈值比较、像素合成、RGB 编码及压缩搜索算法。未增加依赖、通用运行时或服务端处理。

## C. 公共能力与边界

- 复用站点路由、语言、注册资格、SSR、精简布局、文档离开清理以及既有 `data-agent-*`。参数改变不会冒充新文件输入。根、结果、适用的下载控件按输入代次、执行编号和应用值复核。错误、取消、失效和替换均阻断交付。
- 复用选图、授权、等待、参数读回、单次提交及下载步骤。只共享不透明 RGB 参数描述。图标沿用已有三位或六位 HEX 规范化，目标压缩只允许六位且须授权。拒绝 CSS、URL、Alpha、未提供的必要背景和不适用参数。
- 黑白处理器把已检查的源 MIME 带回工作区，约束提取为纯常量。图标将背景常量放在 PNG 纯模块中。目标压缩使用 [units.ts](../../app/processing/target-size/units.ts) 的解析、舍入和小数位数，复用 [dimensions.ts](../../app/processing/target-size/dimensions.ts)、[compress.ts](../../app/processing/target-size/compress.ts) 的格式及尺寸规则。
- 验收沿用隔离浏览器、合成夹具、离线解码、旧结果检查和请求审计。新增[隔离下载检查](../../scripts/mcp-poc/staged-download.mjs)，限于本地测试。真实变换由工具页面完成。

## D. Recipe Schema 兼容性

Schema 2 的文件步骤要求先有最终结果再下载。黑白图点击后才生成文件，图标重算允许合并和跳号，目标压缩还须表达十进制大小、条件 HEX 与禁止超限交付。旧严格定义没有这些顺序、类型和检查项。采用 **Schema 3**，保留原 Action 集合、`local-file`、只读协议和 DOM v1。没有表达式、动态控件路径或脚本入口。

三项首次发布的本地定义均为 Recipe `1.0.0`。宿主按其支持集校验。只声明 `['1','2']` 时对三项返回 `unsupported_schema_version`，不得导航或选择输入。伪造版本、改写触发顺序、关闭预监听、替换最新编号校验、放宽 HEX、修改单位和放行超限结果均被拒绝。细节见 [Schema 3 规范](EXECUTION_RECIPE_SPEC.md#10-schema-3-的重算生成与目标约束)。

## E. 三份正式 Execution Recipe

表内链接是从 `getExecutionRecipe(id, 'en')` 导出的完整对象。字节为英文紧凑 JSON 的 UTF-8 大小。路径来自工具注册表，实际验收只将核准路径映射到本机回环 Worker。

| 正式定义 | Agent 路径 | 步骤 | Bytes | 关键能力 |
| --- | --- | ---: | ---: | --- |
| [make-picture-black-and-white](make-picture-black-and-white.recipe.json) | `/en/make-picture-black-and-white?mode=agent` | 15 | 4,803 | 预览等待、全尺寸单次生成、取消、隔离下载 |
| [app-icon-alpha-remover](app-icon-alpha-remover.recipe.json) | `/en/image-tools/app-icon-alpha-remover?mode=agent` | 12 | 3,935 | 自动检查、颜色规范化、重算、PNG 结构验证 |
| [compress-image-to-target-size](compress-image-to-target-size.recipe.json) | `/en/image-tools/compress-image-to-target-size?mode=agent` | 16 | 4,599 | 条件背景、尺寸授权、目标字节、取消与超限停止 |

## F. 自动重算、生成即下载与超时

| 场景 | 观察结果 |
| --- | --- |
| 黑白图切换到二值并设阈值 | 初次预览 E1。最终预览 E2，执行时机由 100 ms 业务防抖决定。只在读回有效值、实际应用值和当前输入后记录编号。单次导出 E3。快速改阈值再还原后为 E4，旧结果和下载绑定消失。 |
| 图标快速改色 | 250 ms 业务防抖，调度时分配编号。无效草稿立即撤销交付。连续三次有效输入期间无结果或有效下载目标，最终由 E2 到 E5，只交付最后颜色。没有提交按钮。 |
| 生成即下载 | 预先监听一次下载，单次激活后核对同输入的 E+1。预览、页面生成完成、浏览器下载完成和本地文件验证分别判断。三个黑白场景各一件。无第二次点击。 |
| 停止与清理 | 手动压缩在 `processing/preparing` 通过实际取消按钮变成 `cancelled`，无下载。临时件测试覆盖下载未完成、验证超时、解码失败、保存中任务变化和同名冲突，均无未验收文件，既有文件不变。 |

宿主使用有界状态等待。黑白预览和生成上限各 90 秒，图标检查及重算各 40 秒，目标压缩读取 40 秒、搜索 90 秒，已有结果下载 30 秒。生成下载以单一截止时间限制暂存和交付。具备取消入口时只尝试取消当前任务。图标无取消入口，超时终止等待并关闭隔离文档。超时清理由宿主单测验证，未声称实测浏览器挂死或操作系统强制中断。文件在隔离区完成独立校验，再独占创建、读回和复核绑定，原件始终保留。测试完成清理临时目录。

## G. 黑白图输出

读取静态 JPEG、PNG、WebP，原有上限 25 MiB、单边 8192、1600 万像素。阈值仅二值模式适用，整数 0–255，默认 128。WebP 依浏览器探测，缺少选项时停止。拒绝灰度指定阈值、越界、小数、字符串、额外参数与不支持格式。

合成 PNG 为 **1536 × 64**，大于预览最长边 1200。三件解码后均为原尺寸。独立检查签名、格式和全部像素。样本包括三原色、灰度 159 与 160、透明及半透明区域。

| 模式 | 输出 | Bytes | 验证 |
| --- | --- | ---: | --- |
| Agent 二值，阈值 160 | PNG | 2,287 | 159 黑、160 白，保留 Alpha，最大通道误差 0 |
| Agent 灰度 | JPEG | 1,998 | 线性 sRGB 加权灰度，透明区合成白底。允许通道误差 4，实测最大 0 |
| 普通灰度 | PNG | 2,302 | 保留透明度，最大通道误差 0 |

## H. RGB PNG 与透明通道

仅静态 PNG，沿用 10 MiB、单边 8192、1600 万像素、结构及 CRC 限制。合成输入为 2 × 2、Color Type 6，含 Alpha 0、64、128、255。用独立块遍历、Node CRC32 和离线 Chrome 解码检查每件输出。全部为 **8-bit RGB、Color Type 2**，无 Alpha 和 tRNS，尺寸不变。完全透明像素等于背景，半透明合成差值最多允许 1，实色逐通道相等。

| 背景 | 编号 | Bytes |
| --- | --- | ---: |
| 普通模式白色 | E1 | 78 |
| Agent 黑色 | E2 | 75 |
| Agent 自定义 `#aBc` → `#AABBCC` | E2 | 80 |
| 同输入快速改色，最终 `#445566` | E5 | 79 |

无效草稿 `#12` 不暴露有效色，旧按钮不可交付。替换为损坏 CRC 的合成 PNG 后输入代次递增，结果清空。既有处理测试另覆盖动画识别、损坏结构及拒绝伪 RGB。没有独立的预览下载入口。

## I. 目标文件大小与受限结果

目标 1,000–20,000,000 B，十进制 KB、MB，最多三位小数，归一至整数 Bytes。保留原格式、默认不缩放，允许缩放时只能使用业务候选。页面限制单边 32,767、总像素 64 × 1024²，另受宿主预算约束。仅输出 JPEG 且输入可能透明时允许并要求明确背景。实测拒绝非法单位、四位小数、额外背景、三位背景、未授权背景及非法格式。

| 授权目标 | 实际结果与验收 |
| --- | --- |
| 100 KB，同格式不缩放 | 320 × 192 JPEG 从 166,372 B 到 **80,325 B**，小于 100,000 B。修改目标至 90 再改回 100，旧结果不能复用。普通模式同样通过。 |
| 1.5 MB，允许原件 | `achieved`，166,372 B 文件与输入逐字节相同，`preservedOriginalBytes=true`，无进一步缩小收益。 |
| 1.5 MB，明确要求进一步缩小 | 页面判定大小达标，但没有减小。宿主按策略停止，零下载。 |
| 100 KB，透明 PNG 明确转 JPEG，背景 `#174B90` | 256 × 160，**53,040 B**。核对 5,120 个半透明像素。RGB 各通道平均有符号偏差绝对值 ≤ 4，平均绝对误差分别为 12.43、7.18、9.81，均低于有损样本限值 16。 |
| 1 KB，不允许缩放 | `missed`，页面报告最佳候选 **17,934 B**，原因 `quality-floor`。无有效下载目标，零下载。该数字来自候选 Blob 大小，没有把它当作达标文件或已交付文件。 |
| 搜索中取消 | 编号 E1 保留，原件不变，零下载。 |

所有交付件检查实际文件字节、解码格式和尺寸，按授权复核背景、缩放和原件回退。普通页面仍保留原有超限候选交互。当前 Recipe 无超限自动交付或新的人工确认路径。

## J. Agent Mode 网络及隐私审计

正式 SDK 场景在启用测试统计配置的本地生产构建执行。只允许回环页面及获准静态资源，禁止重定向、非 GET、带请求体、非授权目的地和合成文件标记。下表统计浏览器请求，MCP 查询由宿主单独完成，并在创建合成文件前断开。

| 新工具 | Agent 场景 | HTTP 尝试 / 获准本地 | GA、广告、访问计数、热度、上传、敏感标记及错误 | 普通模式对照 |
| --- | ---: | ---: | --- | --- |
| 黑白图片 | 2 | 146 / 146 | 各 0 | 1 次打开计数被拦截，1 次 GA 模拟 |
| 图标 | 2 | 130 / 130 | 各 0 | 1 次打开计数被拦截，1 次 GA 模拟 |
| 目标压缩 | 6 | 405 / 405 | 各 0 | 1 次打开计数被拦截，GA 模拟 0，保留敏感页保护 |

- SSR `mounting` 与客户端 `idle` 的唯一工作区、工具、版本及模式一致。Agent 响应 `private, no-store, no-transform`、`no-referrer`、`noindex, nofollow`，无 Set-Cookie。精简布局保留工作区，普通页保留站点入口、索引和结构化数据。
- 隔离上下文禁用 Service Worker。CacheStorage 无条目，无 Recent Tools 记录。开发环境另核对 IndexedDB 无数据库、本地和会话存储无样本文件标记或图像 URL，DOM 属性不含样本标记或 Blob URL。开发 HMR 回环连接单列。未在已有 Service Worker 的用户配置、生产边缘或模型提供方环境测试。
- 15 个普通本地化页面逐项验证 SEO 与结构化内容。Sitemap 295 个规范 URL，无 Agent 参数。robots 及两份 llms 文件检查通过。受限浏览器只接收合成样本。未把文件、名称、图像内容、背景或压缩目标发给 MCP 服务。

## K. 既有工具兼容性

修改前保存 6 项 × 5 语的完整序列化快照。最终逐项比较，**30/30 完全相同**。新注册表共有 45 个本地化定义。既有六项的 DOM 契约 1、Recipe 1.0.0、Schema 和环境资格均未变化。

| 工具 | Schema | 本次校验 | 浏览器证据 |
| --- | --- | --- | --- |
| Compress Image | 1 | PASS | 复用 [Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md) 和 [7.1](PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT.md) |
| Resize Image | 2 | PASS | 复用 7.1 |
| Image Converter | 2 | PASS | 本轮代表性回归 PASS，JPEG 白底、WebP 透明、恢复和旧结果、普通 PNG |
| Merge PDF | 2 | PASS | 复用 7.1 |
| EXIF Viewer | 2 | PASS | 复用 7.1 |
| Video Trimmer | 2 | PASS | 复用 7.1 |
| PNG Optimizer | 未查得 | BLOCKED | 无可比较的正式样本或既有 MCP 验收记录 |

Image Converter 覆盖改动的共享等待、结果绑定、下载、文件读回及透明度验证。未重复其他已验收工具的完整浏览器矩阵。

## L. Registry 与 MCP Discovery

候选 `implemented` 阶段只经进程内查询验证。本地可发现 6 项，生产范围 1 项。候选执行通过后，三项改为 `locally_verified`，重新构建。使用本地 Worker 的 `/api/mcp` 及 MCP SDK，先调用 `webify_list_tools` 再调用 `webify_get_execution_recipe`，逐一与正式定义及 URL 比较并严格复验。

- 回环端点 **9 项**。原六项加 E 节三项。MCP 协议 `2025-11-25` 和 `2026-07-28` 均通过，英文紧凑卡片集合 3,480 B。未新增查询方法。
- 非回环范围仅允许 `production_verified` 的 Compress Image。测试同时检查列表、直查和输出 Schema。关闭服务时为 404。44 次负向请求及计数不变检查通过。该结论来自本地 Worker 与生产范围模拟，未部署或对公网追加验收。

## M. 文件变更清单

共 36 个文件，修改 23 个、新增 13 个，含本报告。以下路径相对于仓库根目录。

| 目录 | 文件 |
| --- | --- |
| `app/agent/` | `recipe.ts`、`recipe.test.ts`、`registry.ts`、`steps.ts` |
| `app/agent/tools/` | 新增 `make-picture-black-and-white.ts`、`app-icon-alpha-remover.ts`、`compress-image-to-target-size.ts` |
| `app/pages/` | `make-picture-black-and-white.vue`、`image-tools/app-icon-alpha-remover.vue`、`image-tools/compress-image-to-target-size.vue` |
| `app/composables/` | `useBlackAndWhite.ts` |
| `app/processing/` | 新增 `black-and-white/constraints.ts`，修改 `black-and-white/image.ts`、`black-and-white/processor.ts`、`png/composite.ts`、`png/limits.ts`、`target-size/units.ts` |
| `scripts/mcp-poc/` | 修改 `drift.test.mjs`、`image-recipes.mjs`、`multi-tool.e2e.mjs`、`recipe-dom.mjs`。新增 `black-white.mjs`、`alpha-icon.mjs`、`target-size.mjs`、`staged-download.mjs`、`staged-download.test.mjs` |
| `server/services/mcp/` | `cards.generated.json`、`catalog.test.ts` |
| `docs/mcp/` | 修改 `TOOL_ADAPTATION_GUIDE.md`、`AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md`。新增 E 节三份同名 `.recipe.json` 及 `PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md` |

## N. 测试结果和复验入口

使用 Google Chrome 159.0.8154.113、Playwright SDK、本机回环 Worker 与隔离 D1。构建和测试指定 `NUXT_PUBLIC_SITE_URL=https://webify.tools`，仅作 canonical。测试源由脚本限制为回环。开发环境监听 `http://localhost:3001`。以下最终命令均退出 0。

| 检查 | 结果 |
| --- | --- |
| `pnpm test:mcp` | 43/43，含 DOM 唯一性、Recipe Drift、严格校验、Registry、Discovery、超时及暂存清理。候选期和晋级后均通过 |
| `pnpm generate:mcp-cards --check`、样本生成比对 | PASS。三份 JSON 按两空格及末尾换行比对，旧版 30 份序列化一致 |
| `pnpm test:black-white`、`pnpm test:png`、`pnpm test:png:browser` | 分别 9、7、1 项通过。PNG 模块调整后复验后两项 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/processing/target-size/compress.test.ts` | 19/19，覆盖单位边界、尺寸、搜索、透明判断、原件、未达标与中止 |
| `pnpm test:mcp:multi --candidate` 加限定 ID | 首轮成功证据 14 场景，补充取消与生成绑定后按受影响两项再验 10 场景 |
| `pnpm test:mcp:worker` | 两种协议、开关、查询资格、负向保护、普通页面和计数 PASS |
| `pnpm test:mcp:multi make-picture-black-and-white app-icon-alpha-remover compress-image-to-target-size convert-image` | 正式回环查询后 15/15。三项新工具 10 Agent Mode + 3 普通，旧工具 2。此处 Agent Mode 表示页面模式，执行方为 SDK |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | PASS。最终本地生产构建 `43c59103-fb6d-41ae-9674-25198b70aeca`，含未提交变更 |
| `pnpm dev` Chrome 专项、`app/i18n/catalog.test.ts` | 五语实际切换，1440、768、390、320 px。黑白图 idle/ready/completed 共 60 组，图标 idle/error/completed 60 组，目标压缩 idle/error/ready/completed 80 组。被测控件未越出视口，无页面横向溢出、脚本异常或水合错误。西语小数逗号读回 1,500,000 B。语言目录 7/7 |
| SSR 专项、`pnpm check:llms`、`pnpm test:llms` | 用现有 SEO、GEO 脚本的单页检查函数限定三个路由，各 15/15。llms 一致性及 9 项静态测试通过。两份公开文本 HTTP 200、UTF-8、与仓库文件字节相符。未跑全站页面矩阵 |

**失败及修复记录**。首次候选构建退出 2，原因是图标颜色常量经 Canvas 模块向 Worker 引入 DOM 类型，移入纯常量模块后通过。第一次候选浏览器退出 1，网络关闭超时掩盖原始异常。保留两项异常后第二次退出 1，查明测试默认 canonical 为 localhost，与构建站点不匹配。指定与构建一致的 canonical 后通过，保留全部断言。开发 Chrome 首次访问 IPv4 回环退出 1，实际服务只监听 IPv6 localhost，使用真实监听地址后通过。开发中目标页定向 ESLint 曾因计算属性缺少返回值退出 1。全局 lint 先后因尚未接入漂移断言的导入、聚合异常缺少 cause 各退出 1。补齐逻辑后通过。辅助样本探查曾因 Node 模块启动参数不兼容失败，修正启动方式后读取真实合成文件大小。

本机证据位于 `.cache/p822/`，保留命令日志、退出码、`snapshot.json`、`worker.json`、`dev-EKeig6/results.json`、截图、`seo.json` 与 `geo.json`。候选浏览器证据在 `.cache/e2e/multi-tool-9ZcNWd/` 和 `.cache/e2e/multi-tool-OlsIRY/`，正式证据在 `.cache/e2e/multi-tool-dMUUL9/results.json`。本次构建留在 `.cache/p822/local-build/`，原有 `.output` 和历史 Worker 记录已恢复。复验时先按当前代码重新构建。证据、下载件和运行日志均不入库。

## O. 实际适配成本与 Token Usage

三个正式定义合计 192 行，三个专属 SDK 场景脚本 588 行，隔离下载及其测试 93 行。三份英文 JSON 共 13,337 B（紧凑序列化），审查样本共 942 行。公共改动集中在版本注册、颜色类型、条件步骤审计、状态等待与交付。实际业务控制留在各自页面。没有新增 API、依赖、处理引擎或外部服务。以上计数用于界定本轮工作范围，不推算未来节省比例。

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，均由开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase822-automatic-processing-20261227`。

Source 为主会话本轮与三个直属协作会话的 `token_usage_record`。逐响应去重，合计与各自的 `turn_token_usage` 一致，主会话另与任务开始前后的线程增量复核。截止北京时间 2026-12-27 08:57:54，不含此前任务、此后填表与最终回复。Input 包含 Cached，Total 为 Input 加 Output。未写入 Changelog 或站点 Token 表。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话本轮 | 20,306,983 | 43,698 | 20,039,074 | 20,350,681 |
| 三份协作会话合计 | 25,553,335 | 53,686 | 25,120,802 | 25,607,021 |
| 本阶段合计 | 45,860,318 | 97,384 | 45,159,876 | 45,957,702 |
