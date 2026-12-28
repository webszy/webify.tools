# Phase 8.4 · 图片元数据、文本统计、二维码与硬件估算

五个工具按四组分别通过本地候选验收，再从回环 MCP 取得正式 Recipe，在真实 Google Chrome 中执行。现有本地 Discovery 为 **28 项**，其中生产资格仍仅有 Compress Image。本阶段没有真实 Agent 会话验收、生产验证、部署、推送或 Changelog 登记。

## A. Git 基线及 Phase 8.3 实际状态

- 北京时间 2026-12-27，`main` 与 `origin/main` 均指向 [201894429da00a5135fe97fc8ecae6d89a0c23e4](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)。[Webify CI #9](https://github.com/webszy/webify.tools/actions/runs/52031349536) 已通过，覆盖该已推送提交。本地增量没有远程 CI 结果。任务开始时已有 145 个工作区状态项，含此前适配及待发布记录，本机基线见 `.cache/p84/before`、`before.diff`。
- 前置核对涵盖 AGENTS、结果有效性、三份 MCP 规范、[8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)、8.2 现有各报告及[8.3 记录](PHASE_8_3_DOCUMENT_TOOLS_REPORT.md)。8.3 七个入口均已本地验收。基线 1 项生产资格、22 项本地资格，Schema 1–7。PNG Optimizer 没有可核实的 8.2.1 报告和注册定义，故实际起点为 23，不能按 24 计算。本阶段没有补做该工具。

## B. 五个工具的适配范围

按 8.4.1 图片清理、8.4.2 两种统计、8.4.3 二维码、8.4.4 双向估算依次接入。处理全部在原有工具页面完成，输入仅用合成文本、构造图片和仓库测试文档。不改变清理策略、字数算法、二维码编码或模型公式。文档元数据清理、OCR、硬件探测、模型运行和部署均不在范围内。

## C. 公共模块复用

复用 `useAgentMode`、`useAgentDocument`、`FilePicker`、`openAgentPage` 以及单图工作区、单次选择、自动重算、结果绑定、局部读取、原件保护及独占暂存。多工具宿主继续采用隔离上下文、网络白名单、实际浏览器下载和写后读回。两种统计复用 `analyzeText` 和同一个字段读取器。文件上限、编辑器节流阈值与 QR 常量由业务和定义共享。热度隔离只在两个直接调用页生效，保留普通模式与其他调用方。

## D. Schema 与宿主兼容性

新增 Schema `8`，DOM 契约 `1`，单工具 Recipe `1.0.0`。沿用原动作集合和严格版本校验。增加授权配置槽、快照绑定、单位化字段和有限的本地验证能力。无文件工具不选择文件，无下载工具不授予下载能力。宿主不支持版本、所需验证或有效参数时停止，禁止用存在性、扩展名或展示文案替代。SDK 是仅使用合成样本的测试宿主，实验室文件预算为每件 2 MiB，像素预算为 1,048,576。业务上限与宿主预算独立取严。

## E. 五份正式 Execution Recipe

路径均以 `https://webify.tools` 为源并加 `?mode=agent`。每份英文 JSON 与正式查询序列化结果逐字节比对。

| 定义 | 规范路径 | 授权与交付 | 候选 / 正式 SDK | 登记 |
| --- | --- | --- | --- | --- |
| [remove-metadata](remove-metadata.recipe.json) | `/en/privacy-tools/remove-metadata` | 静态单图，原格式文件一件 | 通过 / 通过 | locally_verified |
| [word-counter](word-counter.recipe.json) | `/en/text-tools/word-counter` | 本地文本，指定数值 | 通过 / 通过 | locally_verified |
| [file-text-count](file-text-count.recipe.json) | `/en/text-tools/file-text-count` | 一份文档，指定数值 | 通过 / 通过 | locally_verified |
| [qr-generator](qr-generator.recipe.json) | `/en/qr-generator` | 直接文本或 TXT，PNG 或 SVG 一件 | 通过 / 通过 | locally_verified |
| [local-llm-hardware-calculator](local-llm-hardware-calculator.recipe.json) | `/en/local-llm-hardware-calculator` | 无文件，单个估算或指定数量的有序结果 | 通过 / 通过 | locally_verified |

## F. 图片元数据验证

[业务处理器](../../app/processing/image-transform/metadata.ts) 修改容器并沿用编码图像。仅方向 2–8 重建最小 EXIF。独立检查原始样本的 GPS、相机、作者、时间和 XMP，剖析实际输出，比较编码主体及色彩数据。对每张图独立解码并核对全部 432 个显示像素的 RGBA。方向 6 另用未旋转参照图按坐标核验。主下载和预览共用同一有效结果，覆盖损坏替换、旧操作、同文件重选和取消。

| Agent 样本 | 原件 → 输出，字节 | 实际核对 |
| --- | --- | --- |
| JPEG | 2,853 → 1,384 | 显示 18×24，保留方向 6、APP2 ICC_PROFILE 和 APP14 Adobe，移除 APP0、注释、XMP 等 |
| PNG | 2,470 → 919 | 24×18，预览下载，检查 CRC、IDAT、iCCP，移除方向 1 的 EXIF 和 tEXt、zTXt、iTXt |
| WebP | 2,226 → 786 | 24×18，核对 RIFF、VP8X 标志、VP8 与 ICCP，移除 EXIF、XMP |

PNG 的保留表还包括调色板、透明、伽马、色度等块。WebP 保留适用的 VP8L 和 ALPH。[独立校验器](../../scripts/mcp-poc/metadata-verify.mjs)对普通输入与增强样本使用同一结构检查，限静态文件和受支持的段、块与排列。JPEG 限 8 位单扫描基线灰度或三通道，PNG 检查连续 IDAT 与 CRC，WebP 检查扩展标志与块顺序。JPEG 与 PNG 最多检查 1,024 个段或块。超出范围须停止。保留的颜色资料及画面本身仍可能包含身份或位置信息，没有匿名化保证。

## G. Word Counter 与 File Word Counter

- 文本只在本地绑定。核对十个数值键，保留字素规则和带小数的阅读秒数。编辑器空输入可得零值。含中英文、数字、标点、空格、组合 emoji 的测试在 CRLF 与 LF 下均得 6 词、23 字素、2 段。20,000 与 200,000 个 UTF-16 单元是两档节流起点。连续改稿期间旧数值撤销，最终仅读指定三项，得到 7,002 词、21,003 字素、2,100.4 秒。
- 文件选择器支持 `.pdf`、`.doc`、`.docx`、`.txt` 和 `.md`，单件上限 50 MiB。按原提取器分阶段处理。成功后仅保留统计、格式和适用页数。混合 TXT 为 5 词，Markdown 去语法后 4 词，合成 DOCX 为 42 词，三页 PDF 为 67 词、6 个数字和 7 行。DOCX 请求页数时省略不适用字段，DOC 复用已有引擎覆盖，本次未另做浏览器样本。
- 空白 TXT、无文本层 PDF、损坏 DOCX 和加密 PDF 分别返回 `empty`、`no_text`、`unreadable`、`encrypted`，没有旧结果、零词回退或自动 OCR。无文本层不能证明文档没有可见文字。禁止返回整篇正文。

## H. QR Generator 离线解码

直接输入按编辑器 LF，UTF-8 TXT 上限 64 KiB，严格解码并去掉起始 BOM，保留内部 CRLF、CR、LF 及空格。分别下载 PNG 22,043 字节与 SVG 1,590 字节，尺寸皆为 1024×1024。PNG 核对结构、CRC、受限解压和像素。SVG 沿用惰性解析，只解释当前黑白路径模板的水平线段。检查模块与静区，用既有 jsQR 离线解码，并对照实际文本及 UTF-8 字节。未访问编码地址、解释指令或在结果中记录载荷。

M 级纠错不改变保密性，二维码可逆。5,597 个数字在预筛阶段被拒，583 个四字节 emoji 虽未超过 5,596 个 UTF-16 单元，也超过实际容量。坏 TXT 替换立即撤销两处下载资格。防抖按最新输入与执行编号核验。

## I. Calculator 双向计算

- 模型到硬件核对原始 GiB。Llama 3.1 8B、Q4_K_M、8,192 token、F16 K/V、15% 开销、8 GiB 可用时，权重约 4.582796、KV 1、运行开销约 0.837419、合计约 6.420215、剩余约 1.579785，状态 `fits`。10.5 GiB 统一内存预留 2.5 GiB 与 8 GiB 显存得到相同可用量，系统 RAM 不与显存相加。自定义 1.073741824B 精确对应 1,073,741,824 个参数。另核对 GGUF 覆盖、预留超限、恢复、上下文上限与缺失结果。
- 硬件到模型按当前 7 个预设与 5 种量化形成最多 35 个组合。按请求限制有序前缀，检查 Qwen、Q4_K_M、适配过滤、按内存排序、无匹配空列表。CPU 和进阶 Q8_0/Q4_0 缓存组合实测 KV 估算 0.40625 GiB。独立数值向量另核对恰好适配与少 1 MiB 的状态差异。复用原计算与排序模块，不维护第二套公式。
- 业务内存单位为 GiB，1 GiB 等于 2³⁰ 字节。没有独立的 GB/GiB 切换控件。界面按十亿显示参数量，原始结果为参数个数。仅报告理论估算，未探测设备、读取模型、打开来源链接、加载模型或测试性能。

## J. Agent Mode 网络及隐私

Google Chrome `159.0.8154.113`，本地生产构建。核对 SSR 与客户端模式、唯一工作区、版本、规范地址、私有不缓存、禁止索引和无来源传递。各次 Agent 请求均限指定回环地址、工具路径与构建资产，下载使用本地 Blob。如下为每次有效 Agent 流程观察到的同源 HTTP 请求数，包含公开资源。

| 入口 | 请求 | 结果与隔离 |
| --- | ---: | --- |
| Remove Metadata | 72 / 72 / 72 | 最终构建三种格式，主下载或预览下载 |
| Word Counter | 56 | 同步与节流均无热度请求、无下载 |
| File Word Counter | 80 | 3 次同源 PDF.js Worker 启动，含失败及恢复，未上传 |
| QR Generator | 68 / 67 | PNG、SVG 分开授权，未访问载荷中的地址 |
| Local LLM Hardware Calculator | 60 | 两方向同页切换，无模型下载、硬件探测或参考链接访问 |

上述五项 Agent 流程中，广告、GA、打开计数、热度、网络上传、额外导航、剪贴板读写和异常均为零。结束时未见 Recent Tools、localStorage、sessionStorage、IndexedDB 数据库或 CacheStorage。开发环境 HMR 单列。普通模式通过本地拦截核对原统计条件，两个计数入口各一次热度与打开请求，二维码和计算器两个模式都无 GA 与打开计数。MCP 发现与直查只使用公开查询参数，页面处理会话没有把源文件、正文、载荷或配置发给 MCP。证据限本地验收环境。

## K. 原有工具兼容性

改动前采集 23 项、五种语言的 115 份 JSON，改动后序列化逐字节相同。现有 28 项共 140 份定义。旧版宿主按精确版本拒绝新结构，不要求迁移。单图工作区修改后仅复测 Resize Image、Image Converter 两个调用方。未重跑旧工具完整浏览器、解析引擎和模型参数矩阵。

复用 [Phase 7 单图及 EXIF](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)、[8.2.2 自动重算](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md)、[8.2.3 结构化输出](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md)、[8.2.4 图片验证](PHASE_8_2_4_SPECIAL_IMAGE_FORMATS_REPORT.md)、[8.2.5 暂存与惰性解析](PHASE_8_2_5_MULTI_ARTIFACT_OUTPUT_REPORT.md)、[8.3 本地文本及文档](PHASE_8_3_DOCUMENT_TOOLS_REPORT.md) 仍适用的授权、页面模式、结果有效性、原件保护和验证证据。

## L. Registry 与 Discovery

四组均先设为 `implemented`，进程内获取并严格校验候选。核对每个 ID 的 Agent 和普通流程、实际下载或指定字段、报告与退出码后独立转为 `locally_verified`。正式回环 `/api/mcp` 仅保留 `webify_list_tools` 和 `webify_get_execution_recipe`。`2026-07-28` 与 `2025-11-25` 两版协议均核对 28 张卡及直查，关闭服务返回 404。44 次负向及并发检查含 39 次拒绝，计数未变。27 项本地资格加 1 项生产资格。生产可见性由现有服务边界测试约束，未访问或更改生产部署。

## M. 验收结果及失败记录

下列本地证据不入库。命令日志与真实退出码在 `.cache/p84/`，各 Chrome 生产构建会话见 `.cache/e2e/` 下同名目录的 `results.json`。

| 检查 | 结果 |
| --- | --- |
| `pnpm test:mcp:multi --candidate` | 图片 `multi-tool-tP3POC` 4 个流程，两种统计 `multi-tool-Z4MTxK` 4 个，QR `multi-tool-2UQvOZ` 3 个，计算器 `multi-tool-kuqIiI` 2 个 |
| `pnpm test:mcp:multi` | 回环正式查询 `multi-tool-XbK5JR` 17/17，含新增五项和两项单图回归。预览样式与容器校验增强后只复测受影响入口，`multi-tool-vsDD6Z` 4/4 |
| `pnpm test:mcp`、`pnpm test:mcp:worker` | 最终 123/123，无跳过。含运行时、Drift、契约、篡改拒绝、10 项元数据、4 项 QR 和 4 项估算专项。两版 Worker 通过，见 `worker.json` |
| 定向 Node 测试 | `unit1` 转换状态 3/3，`unit2` 计数和提取 8/8，`unit4` 代表性引擎 3/3，`modaltest` 预览控件 1/1 |
| 生成及兼容 | `pnpm generate:mcp-cards --check`、五份 JSON 样本、旧定义快照、`git diff --check` 通过，见 `cards`、`samples`、`verify` |
| 工程 | `pnpm lint` 无警告，`pnpm typecheck`、`pnpm build` 均退出 0。最终本地生产构建 `40c928dd-705e-4572-9639-b5777c8cbfa0` |
| `pnpm dev --port 3284` | 五语 Agent 25 组与英语普通模式 5 组，1440、768、390、320 px，516 次布局、152 次状态观测、23 次下载、252 张截图。索引 `dev-accepted.json`，瞬态观测不等于独立用例 |
| 多语言和站点 | `catalog.test.ts` 7/7。`pnpm check:seo` 303/303、重定向 512/512、FAQ 60、404 负例 14/14。`pnpm check:geo` 300/300，说明 220 份。Sitemap 实取 XML 共 295 条唯一 URL，核对 robots 和新增五项的 25 个规范地址，不含 Agent URL |
| LLMS | `pnpm check:llms`、`pnpm test:llms` 9/9。两份公开文本均为 200、UTF-8，内容与生成文件一致 |

初次失败及处理如下，均保留原有验证要求。

- `gen2` 退出 1，提取文件上限常量时导出尚未就绪，补齐共享常量及原模块再导出后通过。`build3` 退出 2，抽取 QR 常量后 TypeScript 将 M 扩为字符串，保留字面量类型后通过。QR 属性顺序的 ESLint 警告已修复。
- QR 验证器首轮 3/4，退出 1，夹具颜色大小写与页面生成器不一致，修正夹具后 4/4。`cand3` 退出 1，测试错误要求 QR 普通模式发送计数请求，核对布局排除名单后精确断言零次。`mcp4` 退出 1，静态检查将标签页内全部下拉选项计入模式选项，改按对应插槽分别检查唯一性。元数据校验增强时独立 ESLint 首次退出 1，清理无用变量并修正错误封装后通过。
- `dev2`、`dev3`、`dev4` 各退出 1。多行输入实际触发四次事件、标题经 CSS 转为大写、加载组件存在嵌套状态。临时脚本改按实际事件、原始文案及对应状态节点断言，`dev2b`、`dev3b`、`dev4b` 均通过。
- 目检发现原有 Remove Metadata 弹窗文字与关闭控件重叠。仅在 Agent 页面让下载按钮按文字宽度展开。`dev4c` 重测 20 个语言与视口组合，文字溢出 0 px，最小间隔 8 px。普通模式按任务范围保留原有显示，已知重叠见 `dev-fsbQOA/remove-metadata-normal-en-768-preview-output.png`。未修改公共预览器。

## N. 文件变更清单

相对任务开始时的工作区共 46 个文件，其中 11 个已存在未提交差异。保留原先的构建目录，本次最终构建放在本机 `.cache/p84/local-build/`。

| 区域 | 文件 |
| --- | --- |
| `app/agent/` | `registry.ts`、`recipe.ts`、`recipe.test.ts`，`tools/` 下的 `remove-metadata.ts`、`text-count.ts`、`qr-generator.ts`、`local-llm-hardware-calculator.ts`、`llm-results.ts` |
| `app/pages/` | `privacy-tools/remove-metadata.vue`、`text-tools/word-counter.vue`、`text-tools/file-text-count.vue`、`qr-generator.vue`、`local-llm-hardware-calculator.vue` |
| 工作区与结果 | `app/composables/useImageTransformWorkspace.ts`、`app/components/local-llm-hardware/ResultsTable.vue` |
| `app/processing/` | `file-text/extract.ts`、`file-text/types.ts`、`text-stats/types.ts`、`qr-generator/limits.ts`、`qr-generator/render.ts`、`qr-generator/text.ts`，限常量和引用 |
| `scripts/mcp-poc/` | `contract.test.mjs`、`drift.test.mjs`、`multi-tool.e2e.mjs`、`remove-metadata.mjs`、`text-count.mjs`、`file-text-count.mjs`、`qr-generator.mjs`、`llm-calculator.mjs`，以及 `metadata-verify`、`qr-verify`、`llm-verify` 各自的 `.mjs` 与 `.test.mjs` |
| 生成及规范 | `server/services/mcp/cards.generated.json`、E 节五份 JSON、`docs/mcp/` 下的 `TOOL_ADAPTATION_GUIDE.md`、`AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md` 和本报告 |

## O. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase84-metadata-text-calculator-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 13:20:36，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 26,114,244 | 53,239 | 25,823,867 | 26,167,483 |
| 三份协作会话合计 | 55,597,130 | 103,221 | 55,001,127 | 55,700,351 |
| 本阶段合计 | 81,711,374 | 156,460 | 80,824,994 | 81,867,834 |
