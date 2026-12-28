# Phase 8.2.3 · 有序色板与源像素裁剪

**两项新增适配本地验收 PASS。** 通过回环 MCP 取得正式 Recipe，用真实 Chrome 运行两个工具的 9 个流程和旧工具的 5 个代表性流程，14/14 通过。色板数据分支零下载，三个文件分支各下载一次。三个 Agent 裁剪任务逐一比对源区域，实测最大通道误差均为 0。

| 工具 | Contract | Agent Mode | Recipe | Playwright SDK | 独立输出 | 本地 Discovery | 本地真实 Agent | 生产验收 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Palette Extractor | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |
| Crop Image | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |

## A. Git 基线和前置状态

- 北京时间 2026-12-27，分支 `main`，HEAD 和 `origin/main` 为 [201894429da00a5135fe97fc8ecae6d89a0c23e4](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)。[Webify CI #9](https://github.com/webszy/webify.tools/actions/runs/52031349536) 成功，仅覆盖该提交。本阶段未提交、推送、登记 Changelog 或部署。远程 CI 为 NOT RUN。
- 起点已有 36 个变更或未跟踪文件，包含 [Phase 8.2.2](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md) 实现、报告和生成件。复核其本地验收、注册表与正式定义，基线为 Schema 1 一项、Schema 2 五项、Schema 3 三项。参考 [7.1 标准化报告](PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT.md) 与 [8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)。
- **实际基线为 9 项。** 本地文件和可见 Git 历史均缺少 `PHASE_8_2_1_PNG_OPTIMIZER_REPORT.md`，PNG Optimizer 没有注册条目和正式定义。第十项兼容性核验为 BLOCKED。本阶段未补做该适配。验收快照为 9 + 2 = **11 项**，未达到以十项前置为条件的 12 项。
- 工作期间另有其他工具的并行编辑。为使证据可复核，以起始提交、起点 36 份文件及本阶段增量创建独立副本。下文的构建、协议、发布范围及成本均以此快照为准。保留共享工作区其他改动，另复查共享测试代码。后续并行工具状态不计入本阶段。

## B. Palette Extractor

沿用 [原页面](../../app/pages/image-tools/palette-extractor.vue)、现有解码、透明度加权、ColorThief 提取和原生文件导出。单张静态 JPEG、PNG、WebP，25 MiB、单边 8192、1600 万像素。采样长边至多 160，量化后可能不足请求数量。

选图后自动处理。颜色数为 4、6、8、12，默认 6。Ignore White 默认关闭，开启后跳过三个通道均 ≥ 250 的颜色。两项有效变化清空旧结果并更新提取编号，中止信号阻止过期任务写回。HEX、RGB、HSL 切换只改变表示。根、结果和下载入口绑定同一输入代次、执行编号、应用参数、结果数量和分类。只在结果内按唯一编号读取有限文本，不向属性写入颜色值、图片或 JSON。

## C. Crop Image

沿用 [原页面](../../app/pages/image-tools/crop-image.vue)、八个手柄、编辑器、键盘操作、[几何投影](../../app/processing/image-crop/geometry.ts) 与 [原导出器](../../app/processing/image-crop/export.ts)。仅 Agent 模式显示 X、Y、Width、Height 数值框。普通模式保留原交互。

- 单张静态 JPEG、PNG、WebP，单边上限 32767，像素上限 64 × 1024²，宿主另限字节和内存。左上为原点，x 向右、y 向下，单位为解码并修正方向后的源像素，右下边界不包含在选区内。
- 只接受明确的安全整数矩形。偏移非负，宽高下限为 `min(8,源宽,源高)`。经 `outputCrop` 投影必须完全不变。自由比例或精确匹配 1:1、4:3、16:9、9:16。先验证完整请求，依次写入宽、高、x、y。中间草稿不满足约束时撤销有效值及下载入口。全部填完必须读回相同矩形。主观构图、仅指定主体或未确认区域均先请用户确认。
- PNG 禁止携带质量，JPEG、WebP 的整数质量为 1–100，默认 90。输入、有效区域、比例、格式或适用质量改变后旧结果失效。显示缩放、视口及 DPR 不参与裁剪。用原有导出代次和源对象核对异步结果。两页均无显式取消，超时停止、清理暂存并关闭隔离文档。

## D. 公共模块复用

色板复用模式 C 的自动提取与限域文本读取，显式文件分支复用模式 A。裁剪沿用图片选择、枚举确认、条件质量和数值填入，将黑白图片的相同 `generateDownload` 步骤移入 [steps.ts](../../app/agent/steps.ts)。两页均复用 Agent Mode、FilePicker、生命周期、输入代次和执行编号。

浏览器宿主按选定分支授予文件能力。数据分支关闭下载，不提供交付函数。裁剪先确认 R、E 及有效参数，监听后单击一次，在 90 秒预算内只接受 R、E+1。复用原隔离目录、独占保存、磁盘读回、原件核对和失败清理。无通用坐标动作、全局接口、任意脚本或新增依赖。

## E. Schema 及版本

严格 Schema 3 不能表达按实际数量读取的有序列表、单工具互斥的数据和文件授权，以及源像素矩形整组校验。本次两份定义采用 **Schema 4、Recipe 1.0.0、Agent Contract 1**。沿用 Action 集合。支持列表只有 1–3 时返回 `unsupported_schema_version`，禁止改写版本继续。反例覆盖列表补齐、顺序、剪贴板、成员定位、文件许可、坐标原点、比例、整数、验证时机、生成顺序及像素核验篡改。

## F. 正式 Execution Recipe

英文完整 JSON 从进程内查询导出，并与回环 MCP 返回值核对。大小为紧凑 UTF-8 JSON。真实执行仅将校验后的站点路径绑定至本机指定 Worker。

| 定义与样本 | 路径 | 步骤 | Bytes |
| --- | --- | ---: | ---: |
| [Palette Extractor](../../app/agent/tools/palette-extractor.ts) · [JSON](palette-extractor.recipe.json) | `/en/image-tools/palette-extractor?mode=agent` | 14 | 4,657 |
| [Crop Image](../../app/agent/tools/crop-image.ts) · [JSON](crop-image.recipe.json) | `/en/image-tools/crop-image?mode=agent` | 18 | 5,603 |

## G. 色板列表和文件

[专项脚本](../../scripts/mcp-poc/palette.mjs)构造 40 × 20 PNG，白、红、蓝分别占 21、13、6 列，样本在采样上限内。默认返回白、红、蓝。数量改为 8，开启 Ignore White，编号从 1 到 2 再到 3，实际只有红、蓝两项，保留顺序。切换表示后编号仍为 3。近白图替换得到编号 4、`empty` 和空列表，无下载入口。损坏输入进入错误态。重选原图得到新绑定和编号 5。

| 唯一输出 | 下载次数 | 独立验证 |
| --- | ---: | --- |
| 数据 | 0 | 读回 `#ff0000`、`#0000ff`，RGB 为 (255,0,0)、(0,0,255)，HSL 色相为 0°、240°，饱和度 100%、亮度 50%。逐项核对及读取前后绑定一致。 |
| CSS | 1 | 58 B。严格按惰性 UTF-8 声明逐行匹配变量序号和 HEX。 |
| JSON | 1 | 563 B。解析颜色对象、顺序、数量和主色。 |
| PNG | 1 | 9,227 B。PNG 签名、CRC、解码尺寸 1200 × 220。完整色块扫描线左右各 24 px 白边，红蓝分界 x=600。 |

每个文件分支只读取校验所需的 HEX，在新文档默认表示下验证，禁止额外设置显示格式。剪贴板请求、未授权输出、复数输出和非法参数均拒绝。验证后核对原件未变。

## H. 源图坐标及实际像素

[专项脚本](../../scripts/mcp-poc/crop.mjs)经页面交互生成真实文件，每次恰好一次下载。独立核对签名、MIME、字节数、尺寸、Alpha 和每个像素。验证器在隔离空白文档解码整张源图，通过数组偏移取参考值，不调用裁剪引擎。

| 场景 | 源图 W×H | x, y, width, height | 实际输出 | 最大通道误差 |
| --- | --- | --- | --- | ---: |
| 自由比例，DPR 2，贴右下边界 | 160×128 | 13, 29, 147, 99 | PNG 147×99，858 B，透明度保留 | 0 |
| EXIF Orientation 6，1:1 | 192×320 | 16, 48, 144, 144 | PNG 144×144，40,697 B | 0 |
| 4:3，质量 100 | 160×128 | 16, 16, 128, 96 | JPEG 128×96，1,028 B，白底 | 0 |
| 普通模式，无精确输入框 | 160×128 | 0, 0, 160, 128 | PNG 160×128，1,093 B | 0 |

- 首次候选执行在 EXIF 样本失败，退出 1。独立诊断复现 Chrome 的 HTMLImageElement 与 ImageBitmap 在 JPEG 解码时整图有 28 个通道相差 1，其中目标区域 11 个。改用与编辑器一致的 HTMLImageElement 独立读取整张源图，输出仍由 ImageBitmap 解码。保留 PNG 误差必须为 0 的断言。JPEG 仅对本次对齐灰阶色块、质量 100 的样本允许最多 3。没有修改处理算法。
- 100% → 400% 及切换到 390px 后有效矩形不变，完成后回到 100% 保留结果。修改位置、格式、质量后再还原，旧绑定仍然无效。负坐标、非整数、零边长、越界、比例冲突、损坏替换和同文件恢复均验证。未执行 WebP、全部比例和视口的笛卡尔积。

## I. Agent Mode 隐私与网络

独立 Worker 构建下，新增两工具的 7 个 Agent 场景记录 433 次 HTTP 尝试，全部为允许的本机资源。GA、广告、打开计数、热度、上传、文件标记泄漏、意外连接、浏览器错误均为 0。核对 SSR `mounting`、客户端 `idle`、唯一工作区、无多余站点组件、noindex、no-store、无 Set-Cookie、无最近使用。隔离宿主阻止 Service Worker，CacheStorage 为空。dev 还核对 IndexedDB 和本地存储未写入样本数据。普通模式沿用既有策略，色板保留敏感页面 Analytics 隔离。未向 Webify MCP 发送本地文件、参数或输出。用户向模型提供方传递的上下文仍取决于宿主授权。

## J. 原有工具兼容性

以开始前的序列化快照核对 9 个已有工具 × 5 种语言，**45/45 字节一致**。Compress Image 保留 Schema 1，Resize Image、Image Converter、Merge PDF、EXIF Viewer、Video Trimmer 保留 Schema 2，三个 8.2.2 工具保留 Schema 3。新增两项后共 55 份语言实例。重点回归黑白图片 3 个生成场景和 EXIF 2 个无下载场景。缺少的 PNG Optimizer 无法提供兼容性证据。

## K. Registry 与 Discovery

两项先以 `implemented` 做进程内正式定义校验和候选 Chrome 测试。色板 5 个流程和裁剪修正后的 4 个流程通过后才改为 `locally_verified`。重新构建，使用 `/api/mcp` 上的 `webify_list_tools` 和 `webify_get_execution_recipe` 复验。两个协议版本 `2026-07-28`、`2025-11-25` 均得到 11 项，逐项直查匹配。禁用端点返回 404，计数未变。生产资格筛选仍只允许 Compress Image。未发起生产验收。

完成前再从共享工作区调用 `listTools`，五语本地列表均为 **14 项**，生产筛选均为 1 项，见 `.cache/p823/shared-discovery.json`。差额为并行工作的 `sprite-normal-map-generator`、`favicon-generator`、`svg-optimizer`。这些工具由其他任务登记，未在本阶段开发或做浏览器验收。11 项是本次独立构建实测值，14 项是核对时共享目录的查询值。

## L. 测试与证据

| 检查 | 结果 |
| --- | --- |
| `pnpm test:mcp` | 隔离快照 47/47，含严格 Schema、注册、控件唯一性、漂移、输出权限及服务筛选。共享工作区复查 63/63。 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/processing/image-crop/*.test.ts` | 8/8，含整组像素投影边界。 |
| `pnpm test:mcp:multi --candidate palette-extractor crop-image` | 首次色板 5 项通过，裁剪见 H。修正后单跑候选裁剪 4/4。 |
| `pnpm test:mcp:multi palette-extractor crop-image make-picture-black-and-white exif-viewer` | Chrome 159.0.8154.113，Playwright SDK 14/14。共享测试程序针对同一验收构建另复核两工具 9/9。 |
| `pnpm test:mcp:worker` | PASS，双协议、44 次负向及并发请求，含 39 次拒绝。 |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 阶段快照全部退出 0，生产构建使用本地配置，构建 ID 为 `bda16158-a381-4914-80b0-b8fc90731ba9`。 |
| `pnpm generate:mcp-cards --check`、英文样本逐字核对、`git diff --check` | PASS。 |
| `pnpm dev --port 31823` 与 Chrome | 两工具 Agent 五语、普通模式英文，1440、768、390、320px，136 次状态与宽度检查、48 张截图。含失败恢复、同文件重选、语言切换和控件边界。未改普通模式样式和翻译。 |
| 翻译与发现入口 | `app/i18n/catalog.test.ts` 7/7。复用 SEO、GEO 检查脚本，仅渲染两工具各五语，共 10 页。Sitemap 295 条且无 Agent URL。检查 robots、canonical、hreflang、SSR。未重跑全站渲染矩阵。 |
| `pnpm check:llms`、`pnpm test:llms` | 同步检查通过，9/9。两个公开文本均返回 200，UTF-8 与文件一致。 |

初次共享 Typecheck 在并行编辑的 Favicon 页面报告 TS7053，退出 2。首次共享 Lint 退出 0，另有该页属性顺序提示。专项脚本开发中也修正了 CSS 声明正则的连续空格和裁剪控件属性排序。共享复核副本并行准备资源时曾出现 `ENOTEMPTY`（退出 1），待资源准备完毕后串行 Typecheck 退出 0。未修改其他工具解决这些问题。

本地证据保存在 `.cache/p823/`，不入库。见 `candidate.log`、`pixelprobe.log`、`diagnose-crop.log`、`candidate2.log`、`sdk.log`、`shared-sdk.log`、`type0.log`、`shared-type.log`、各命令的 `.exit`，以及 `evidence/` 下的 `e2e/multi-tool-hSQaJP/results.json`、`shared-results.json`、`mcp-phase7/worker.json` 和 `p823/dev-j45LMi/`。合成下载物在验证后清理。

## M. 本阶段文件清单

相对起始工作区，以下 30 个路径包含本阶段改动。与并行任务共用的文件只计本阶段增量。

| 目录 | 文件 |
| --- | --- |
| `app/agent/` | `recipe.ts`、`recipe.test.ts`、`registry.ts`、`steps.ts` |
| `app/agent/tools/` | `palette-extractor.ts`、`crop-image.ts`、`make-picture-black-and-white.ts` |
| `app/pages/image-tools/` | `palette-extractor.vue`、`crop-image.vue` |
| `app/processing/palette/` | `constraints.ts`、`extract.ts`、`export.ts` |
| `app/processing/image-crop/` | `constraints.ts`、`geometry.ts`、`geometry.test.ts`、`export.ts` |
| `scripts/mcp-poc/` | `contract.test.mjs`、`drift.test.mjs`、`local-session.mjs`、`multi-tool.e2e.mjs`、`palette.mjs`、`crop.mjs` |
| `server/services/mcp/` | `cards.generated.json` |
| `docs/mcp/` | `palette-extractor.recipe.json`、`crop-image.recipe.json`、`TOOL_ADAPTATION_GUIDE.md`、`AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md`、本报告 |

## N. 实际成本与 Token Usage

本阶段相对起点新增 9 份文件，修改 21 份。新增项为两份纯约束、两份正式定义、两份 JSON、两份 SDK 专项脚本及本报告。两份 JSON 合计 10,260 B（英文紧凑序列化）。复用既有处理器、下载验证、模式、注册与协议服务。未增加 Action、运行时、处理引擎或依赖。实际成本按文件和会话记录，未推算后续节省比例。

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，均由开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase823-structured-output-coordinates-20261227`。

Source 为主会话本轮与三个直属协作会话的 `token_usage_record`。逐响应去重，合计与各自的 `turn_token_usage` 一致，主会话另与任务开始前后的线程增量复核。截止北京时间 2026-12-27 11:11:11，不含此前任务、此后填表与最终回复。Input 包含 Cached，Total 为 Input 加 Output。未写入 Changelog 或站点 Token 表。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话本轮 | 15,967,826 | 38,022 | 15,562,370 | 16,005,848 |
| 三份协作会话合计 | 13,554,781 | 44,139 | 13,235,020 | 13,598,920 |
| 本阶段合计 | 29,522,607 | 82,161 | 28,797,390 | 29,604,768 |
