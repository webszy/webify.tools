# Phase 8.3 · 文档工具适配

七个入口均已独立完成本地浏览器验收。回环 MCP 实测提供 **23 个工具**，由基线 16 个和本阶段 7 个组成。生产资格仍只有 Compress Image。所有新增工具的浏览器证据都来自真实 Webify 页面处理合成文件或文本。未进行真实 Agent 会话或生产验收。

## A. Git 基线及前置状态

- 北京时间 2026-12-27，`main` 与 `origin/main` 对应 [201894429da00a5135fe97fc8ecae6d89a0c23e4](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)。[Webify CI #9](https://github.com/webszy/webify.tools/actions/runs/52031349536) 成功，覆盖这个已推送提交。本次差异没有远程 CI 结果。工作区开始时已有 103 个状态项，包括此前图片工具的未提交工作与待发布记录。保留了这些内容，基线清单和差异存于本机 `.cache/p83/before`、`before.diff`。
- 查阅仓库约束、结果失效规范、三份 MCP 规范、[Phase 8.1 兼容性调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md) 与下列阶段证据。8.2.1 的 PNG Optimizer 在当前工作区和可见历史中没有对应报告及已注册 Recipe。8.2.2–8.2.5 共 10 个图片工具已适配。以实际注册表和序列化基线为准，未补记缺失的第 17 项。
- 上一阶段现有 Schema 为 1–6，可见范围为 1 个 `production_verified` 和 15 个 `locally_verified`。本次没有修改算法、发布配置、路由、CI 门禁或站点 Changelog，没有提交、推送或部署。

## B. 七个工具的实际范围

1. **8.3.1** Image to PDF 沿用原列表、移除和排序。接受 1–20 张静态 JPEG、PNG、WebP。单张上限 25 MiB、1600 万像素、8192 px，整批上限 80 MiB、4000 万像素。每张一页，A4、Letter 或 Fit，边距 0 或 10 mm。固定纸张按单张图片定向。
2. **8.3.2** 三个打印入口复用同一图像检查、A4 排版、预览和 PDF 导出。数量及单张限制同上。原打印工具没有沿用 Image to PDF 的整批 80 MiB 和 4000 万像素限制。只导出 PDF，不调用打印设备。
3. **8.3.3** Split PDF 接受已验证的单份可读 PDF，按全部逐页或明确闭区间拆分。PDF to Image 保留页集、格式、质量、分辨率、权限和资源限制。单页图片、多页 ZIP。两者不合并页码规则。
4. **8.3.4** Markdown to HTML 从本地文本和授权文件中选择一种输入，在 HTML 片段与完整文档中选择一种交付。保留原有 markdown-it、DOMPurify、沙箱及 CSP。

## C. 公共 Recipe 能力复用

[Merge PDF](merge-pdf.recipe.json) 提供有序输入与确认步骤。Resize Image 和 Crop Image 提供参数读回、坐标核验和生成即下载的参考。EXIF Viewer 与 Palette Extractor 提供限定字段、下载权限分支。沿用既有自动重算、超时和取消、任务代次、原件保护及 Agent Mode。

[多工具 SDK](../../scripts/mcp-poc/multi-tool.e2e.mjs) 先校验正式查询结果，再检查控件、工作区、当前有效输入及执行快照。[暂存交付](../../scripts/mcp-poc/staged-download.mjs) 沿用 Sprite 的有限成员清单。复用 Favicon 的 STORE 解析并抽为[共享校验函数](../../scripts/mcp-poc/stored-zip.mjs)。沿用 Favicon 与 SVG Optimizer 的惰性解析边界。所有文件在本机受限上下文内生成及校验，写入采用独占创建和磁盘读回。

## D. Smart Print 三入口

[SmartPrintPage](../../app/components/smart-print/SmartPrintPage.vue)、[PrintImageList](../../app/components/smart-print/PrintImageList.vue)、[useSmartPrint](../../app/composables/useSmartPrint.ts) 和[共享定义](../../app/agent/tools/smart-print.ts)各维护一套。三个入口各自保留路由、ID、语言资源和验收状态。默认值均为 A4 纵向、自动排版、10 mm 边距和 5 mm 间距。也可切换横向或每页 1、2、4、6 张。边距为有限数且 0 ≤ mm < 105，间距为非负有限数，两者按有效值精确读回。布局必须能计算。

同一工作区内按稳定序号关联源图、顺序与相对源图的顺时针 0/90/180/270 度旋转。重排后重新读回各行。输入问题或布局无效时停止。低或极低清晰度、小边距警告默认不接受，正向测试仅为低分辨率合成样本显式授权。生成前绑定 `layout-id`，预先监听下载，单击后核对同一布局和新执行编号。没有声称自动排版能达到理论最少页数。

## E. Schema 和本地宿主

Schema 7 保留 Contract `1`、Recipe `1.0.0` 和原动作集合，新增有限的有序图像设置、几何要求、页组和页集合、本地文本槽位。宿主能力包括 `pdfPageGeometry`、`printLayout`、`perImageRotation`、`pageGroups` 和 `authorizedTextInput`，并按分支复用 `artifactGroup`、`zipStructure`、`inertHtml`。旧宿主在导航前拒绝未知 Schema 或缺失的能力。没有通用解释器、任意代码、自由选择器或远程处理接口。

本地 SDK 测试只使用明确授权的合成样本，受实验室 2 MiB 输入和输出、1,048,576 像素等预算约束。单步另有等待上限。业务上限与测试宿主能接受的预算分列。未知文档、图片编码或绘制操作无法可靠核验时必须停止。合成样本的通过不保证任意 PDF 的视觉等价。

## F. 正式 Execution Recipe

下表是英文 JSON 示例。规范 Agent 地址为 `https://webify.tools` 加表中路径和 `?mode=agent`。测试只映射至指定回环 Worker。

| Recipe | 路径 | 交付 |
| --- | --- | --- |
| [image-to-pdf](image-to-pdf.recipe.json) | `/en/document-tools/image-to-pdf` | 单份 PDF |
| [smart-print](smart-print.recipe.json) | `/en/print-multiple-images-on-one-page` | A4 PDF |
| [save-your-paper](save-your-paper.recipe.json) | `/en/save-your-paper` | A4 PDF |
| [chinese-homework-printer](chinese-homework-printer.recipe.json) | `/en/chinese-homework-printer` | A4 PDF |
| [split-pdf](split-pdf.recipe.json) | `/en/document-tools/split-pdf` | 每个授权组一份 PDF |
| [pdf-to-image](pdf-to-image.recipe.json) | `/en/document-tools/pdf-to-image` | 一张 PNG/JPG 或一个 ZIP |
| [markdown-to-html](markdown-to-html.recipe.json) | `/en/document-tools/markdown-to-html` | 代码片段或完整 HTML 文件 |

## G. 图片转 PDF

使用三张不对称彩色合成图，其中两张尺寸相同、像素不同。第一次按 1、2、3 生成 Letter、10 mm，三页分别为 792×612、792×612、612×792 pt。将第二张移至首位使旧结果立即失效。第二次以 2、1、3 生成 Fit、0 mm，得到 132×72、132×72、72×132 pt。正式 SDK 样本分别为 2949、2772 字节。Fit 按 96 px/in 换算。移除重选、取消、混入损坏图片及阻止部分生成均有断言。

[独立校验器](../../scripts/mcp-poc/ordered-images.mjs) 用现有几何或排版模块作为期望值，用 PDF.js 独立解析下载件，核对页框、用户单位、操作列表、矩阵栈、四角、边界和图数。几何容差 0.001 pt。对合成无损图像逐像素核对嵌入 RGB，拒绝额外绘制、裁切、注释、打开动作和脚本。不以文件名或预览图判定成功。

## H. 打印排版与几何

主入口横向 A4，每页 2 张，边距 12.5 mm、间距 6.25 mm。序号 1 旋转 90°，3 旋转 180°。实测两页 841.890×595.276 pt，第一页两张依次为 2、1，第二页一张为 3。核对实际旋转和位置，无越界、漏图或空白页。再次重排撤销原绑定。另两入口各用两张图验证默认自动排版，各输出一页纵向 595.276×841.890 pt。作业样本使用合成方格纸。三个导出件分别为 5503、3853、2587 字节，原件均保持不变。

## I. 拆分与多文件交付

[拆分脚本](../../scripts/mcp-poc/split-pdf.mjs) 对七页有独立可见编号及不同页框的合成 PDF 请求 `[[4,5,6],[1,2],[7]]`。原解析器往返校验 `4-6,1-2,7`，不含第 3 页。三份文件逐页解析编号和页框，组序及组内页序均一致。另验两页逐页拆分、非连续组、重叠及越界拒绝、改动后改回、取消和损坏替换。

页码从 1 开始，含两端，组内必须连续升序，组间不可重复。页面没有设置与转图相同的 100 页限制。宿主对一次交付限制 100 组和 64 MiB，并取实际本机更小预算。每次下载前复核输入、执行、组序、成员页号、单件和总字节。全部暂存并验证后逐件写入。合成冲突测试证明第二次创建失败时如实返回已落盘的第一件，同名旧文件保留，组任务失败。未承诺文件系统事务。

## J. PDF 转图与 ZIP

[转图脚本](../../scripts/mcp-poc/pdf-to-image.mjs) 先独立读取合成源页。保留 50 MiB、1–100 页、加密和权限检查。全选或指定页号，去重后按源页升序。JPG 质量整数 1–100，默认 90，PNG 不允许带该参数。150/216/300 DPI 受单边 4096 px、单页 1400 万像素、图片合计 128 MiB 及实际宿主预算约束。明确拒绝未授权的降采样。

| 实测场景 | 请求 | 下载验证 |
| --- | --- | --- |
| 单页 JPG | 第 2 页，质量 81，216 DPI | 360×216，1540 字节，通过 JPEG 头、方向、独立解码和源页像素比对 |
| 多页 PNG ZIP | 跨缩略分页选择 13、1，300 DPI | ZIP 16162 字节，按 1、13 顺序，分别 500×300 和 4096×140。宽页为 2100×72 pt，明确接受降采样，按实际缩放系数约 140.43 DPI |
| 默认单页 PNG | 第 1 页，150 DPI | 250×150。另验证损坏文件拒绝、重新选择恢复与旧链接失效 |

按已有源名处理及三位页号验证精确成员名和次序，限制平面 UTF-8 STORE、偏移、连续记录、CRC、字节和数量。禁止目录路径、链接、重复、压缩和嵌套。只在内存中检查，逐件独立解码，按源页特有颜色和非对称标记比对区域，避开抗锯齿边界。既不跟随链接也不运行文档脚本。

## K. Markdown 输入与 HTML 输出

[页面](../../app/pages/document-tools/markdown-to-html.vue) 绑定编辑器或一个 `.md`、`.markdown`、`.txt` 文件。文本和文件均受 UTF-8 5 MiB 限制。复用文件读取器处理 BOM、CRLF、非法编码与二进制字符。Agent 初始不加载示例，普通模式保留原示例。输入立即撤销旧结果。对本次填充实际触发的输入事件计数，按 180 ms 防抖后的最新稿核对来源、代次和执行编号。重选同文件重新计算。错误、取消或离页后旧结果不可交付。

- 文本分支两次多行输入各触发 25 次输入事件，结果编号从 25 到 50。仅取 `result` 上 `data-agent-field="html"` 的代码文本，片段 464 字节，零下载。文件分支单独授权后只下载一次 2599 字节的文档。验证原文件字节未变，随后用二进制文件替换，旧按钮无法触发下载。
- [惰性检查](../../scripts/mcp-poc/markdown-verify.mjs) 对照合成数据核验标题、四段正文、两项列表、代码块、特殊字符、活动标签转义、属性与链接策略。完整文档另核对固定外壳、语言、标题、样式、CSP 和正文。脚本、事件属性、非授权 URL、结构修复等负例被拒绝。无资源、无脚本解析，不在联网浏览器中打开导出件。
- 原生预览为不授予任何权限的 `sandbox=""`、`referrerpolicy="no-referrer"` 和 `about:srcdoc`，检查不透明来源、移除链接目标和用占位符替换远程图像。导出可保留安全链接和外部图片。用户另行打开导出文件时可能发生联网。没有使用剪贴板或把正文当作指令。

## L. 网络与隐私

Chrome 159.0.8154.113。生产构建的回环测试从导航前开始审计。下列为 `.cache/e2e/multi-tool-c3yJns/results.json` 记录的 Agent 模式 HTTP 尝试数，全部与通过允许清单的本地请求数一致。数字随构建及资源预加载而变。

| 工具 | 同源请求 | 特别观察 |
| --- | ---: | --- |
| image-to-pdf | 65 | 无上传，重排后旧句柄失效 |
| smart-print | 71 | 只产生 PDF 下载 |
| save-your-paper | 71 | 保持独立页面身份 |
| chinese-homework-printer | 71 | 合成样本，无真实学生信息 |
| split-pdf | 65 | 1 次真实拆分 Worker 启动 |
| pdf-to-image | 76 | 5 次同源 PDF.js Worker 启动，包含预览、转换及恢复 |
| markdown-to-html | 79 / 78 | 片段与文件会话分开，未加载示例外链。离页复测两次各 78 |

SSR 与挂载后均核对唯一工作区、ID、版本、模式和规范地址。Agent 响应为私有不缓存、无引用来源、禁止索引。未发现 GA、广告、工具统计、Recent Tools、上传、标记外泄、额外连接、持久 CacheStorage 或脚本异常。普通模式单独核对原有导航和统计条件，站点请求与用户内容上传分开计数。Markdown 普通页也不初始化 GA。协议端只调用公开查询，页面在隔离浏览器中处理。未测试线上边缘注入。

## M. 原有工具兼容性

变更前保存 16 个已登记工具的五语 Recipe，变更后 80 份序列化字节完全相同。当前 23×5 共 115 份定义通过查询及严格校验。Schema 降级、字段篡改、授权扩大、控件漂移和生成样本一致性均有门禁。旧工具仅对实际修改的多成员交付和 STORE 解析进行 Sprite、Favicon 代表性 Chrome 回归。JPEG 检查函数仅增加导出供转图复用。

历史证据直接引用 [8.2.2 自动处理](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md)、[8.2.3 结构化数据与坐标](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md)、[8.2.4 特殊格式](PHASE_8_2_4_SPECIAL_IMAGE_FORMATS_REPORT.md)、[8.2.5 关联输出](PHASE_8_2_5_MULTI_ARTIFACT_OUTPUT_REPORT.md) 以及 [Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)。复用现有多文件授权、自动重算、数据读取、惰性解析、归档拒绝、原件保护及模式隔离证据，未运行旧工具全浏览器矩阵。

## N. Registry 与 Discovery

每组先以 `implemented` 仅在进程内取得正式定义。逐工具核对候选报告的 Agent 和普通模式结果、实际 Agent 下载及退出码后再晋级。`locally_verified` 新增 7 项，本地 22 项加 1 个生产资格项目。保持 `/api/mcp`、`webify_list_tools`、`webify_get_execution_recipe`。

`pnpm test:mcp:worker` 在 `2026-07-28` 与 `2025-11-25` 均验证 23 张卡及对应查询，服务关闭返回 404。44 次负向及并发请求包含 39 次拒绝，工具计数未变。证据 `.cache/p83/worker.json`。生产范围由服务边界单测核验，仅原压缩工具具备资格，未查询或修改在线部署。

## O. 工程验收与失败记录

除浏览器生产构建证据在 `.cache/e2e/` 外，以下日志、退出码、开发截图索引及审计 JSON 均在本机 `.cache/p83/`。不入库。各命令最终退出 0，初次失败单列。

| 检查 | 实测通过项或证据 |
| --- | --- |
| `pnpm test:mcp:multi --candidate` 按阶段执行 | Image to PDF `multi-tool-IBMQgY`，三个打印入口 `multi-tool-aSDA6d`，两项 PDF `multi-tool-NlI2Ie`，Markdown `multi-tool-lFLiwD` |
| `pnpm test:mcp:multi` 指定七项及两项共享回归 | 从回环服务取得正式 Recipe，`multi-tool-c3yJns` 共 22 个 Agent / Normal 流程。离页和标签修正后 `multi-tool-mIlbB4` 另验受影响的 5 个流程 |
| `pnpm test:mcp`、`pnpm test:mcp:worker` | 96/96，含运行时校验、Drift、权限、宿主和负例。两版 Worker 均通过。末次变更关联控件检查 5/5 |
| 文档相关 `node --experimental-transform-types --import ./scripts/alias-register.mjs --test` | 打印状态、PDF 和质量 31/31，拆分、读入、取消和范围 10/10，Markdown 边界 5/5。`print.log`、`pdfunit.log`、`mdunit.log` |
| 生成一致性 | `pnpm generate:mcp-cards --check`，正式 JSON 与正式定义逐字节一致，旧定义快照比较通过 |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 最后均通过，Lint 无警告。最终本地生产构建 `6aef8cf0-3dcb-4aff-9305-2a3da2091d2b`。`git diff --check` 通过 |
| `pnpm dev --port 3283` 和本地 Google Chrome | 五语 Agent 与英语普通模式共 42 个路由和模式组合。四档 1440、768、390、320 px，644 次布局、48 个下载、162 次状态记录、308 张截图。稳定状态按四档检查，短暂读取和处理通过桌面观察器采样。见 `dev-accepted.json` |
| `app/i18n/catalog.test.ts`、`pnpm check:seo`、`pnpm check:geo` | 语言 7/7，SEO 303/303，重定向 512/512，FAQ 60，404 负例 14/14。GEO 300/300，220 份工具说明。Sitemap 295 条规范 URL，robots 正确 |
| `pnpm check:llms`、`pnpm test:llms` | 生成一致，9/9。实取两份文件均为 200、UTF-8，与生成字节一致 |

首次失败和修正如下。

- `type1`、`type3`、`build3` 分别退出 2。服务端定义经共享模块引入 Canvas 类型。把原常量抽到纯限制文件，几何公式不变，复查通过。`mcp2` 退出 1，三个入口共用的 SFC 语法树被静态审计重复附加子节点。复制后检查，原唯一性断言保留。
- `hostlint` 退出 1，归档名控制字符表达式改用 Unicode 控制字符类别。两次 Vue 排版警告已消除。独立 PDF 负例夹具的修改需重新载入保存后的 PDF 才能稳定生效，专属测试及总门禁已通过。
- `cand4` 退出 1，多行编辑触发多次输入，改按实际编辑和非空稿计数。`cand4b`、`cand4c`、`cand4d` 退出 1。Playwright 自带拦截在不透明沙箱读 `navigator.serviceWorker` 抛错，且该子框导航事件和外层 URL 不可靠。仅 Markdown 的测试宿主在页面脚本前封锁注册方法，仍拒绝实际 Service Worker，未改沙箱。改在预览就绪后检查真实文档 URL、来源和预览策略，`cand4e` 通过。
- dev 首次 PDF 转图等待超时、Markdown 多一次导航，各退出 1。Vite 首次优化依赖期间记录额外重载。保留原断言后转图整项通过。Markdown 第二轮五语 Agent 已过，普通模式因测试预期一次 GA 而退出 1。核对敏感路由规则后要求零次，仅复跑该普通模式通过。Split PDF 的 Agent 结果行曾混用英文页码标签，改为实际数字区间后用五语断言复核。普通模式保留原显示。未修改 CI 或删减门禁。

## P. 文件变更清单

相对任务开始时的工作区增量如下。工作区中已有的其他未提交文件不属于本阶段。

| 区域 | 变更 |
| --- | --- |
| `app/agent/` | `registry.ts`、`recipe.ts`、`recipe.test.ts`，以及 `tools/` 下 `image-to-pdf.ts`、`smart-print.ts`、`split-pdf.ts`、`pdf-to-image.ts`、`markdown-to-html.ts` |
| `app/pages/document-tools/` | `image-to-pdf.vue`、`split-pdf.vue`、`pdf-to-image.vue`、`markdown-to-html.vue` |
| `app/components/` | `smart-print/SmartPrintPage.vue`、`smart-print/PrintImageList.vue`、`tools/PdfImageToolPage.vue` |
| `app/composables/` | `useSmartPrint.ts`、`usePdfImageOutput.ts` |
| `app/processing/` | `smart-print/constraints.ts`，`pdf-image/` 下 `limits.ts`、`shared.ts`、`geometry.ts`、`image-to-pdf.ts`。仅提取常量及返回已检查的 MIME |
| `scripts/mcp-poc/` 公共检查 | `contract.test.mjs`、`drift.test.mjs`、`local-session.mjs`、`multi-tool.e2e.mjs`、`staged-download.mjs`、`staged-download.test.mjs`、`stored-zip.mjs`、`favicon-verify.mjs`、`slimdeer.mjs` |
| `scripts/mcp-poc/` 文档检查 | `ordered-images.mjs`，以及 `image-pdf`、`smart-print`、`split-pdf`、`pdf-to-image`、`markdown-to-html`、`markdown-verify` 各自的 `.mjs` 与 `.test.mjs` |
| 其余 | `scripts/smart-print-state.test.mjs`、`server/services/mcp/cards.generated.json`、第 F 节的七份 JSON、`docs/mcp/` 下的 `TOOL_ADAPTATION_GUIDE.md`、`AGENT_CONTRACT_SPEC.md`、`EXECUTION_RECIPE_SPEC.md`、`REMOTE_MCP_SERVER_SPEC.md` 和本报告 |

最终生产构建的本机副本在 `.cache/p83/local-build`。验收后已恢复任务前的 `.output` 与 Worker 证据文件，关闭本次启动的开发服务。运行时产物不入库。

## Q. Phase 8.3 验收矩阵

七项均为 Contract 1、Recipe 1.0.0、Schema 7。SDK 一列表示从回环 MCP 获取正式 Recipe 并由本地 Chrome 执行。生产列只记新增项的实际生产验收。各项均未进入生产发现范围。

| Tool ID | 契约与 Agent Mode | Chrome SDK | 独立输出核验 | 本地 Discovery | 真实 Agent | 生产 |
| --- | --- | --- | --- | --- | --- | --- |
| image-to-pdf | 通过 | 通过 | 页序、边距、方向、源图像素 | locally_verified | 未执行 | 未执行 |
| smart-print | 通过 | 通过 | 两页、位置、旋转、警告授权 | locally_verified | 未执行 | 未执行 |
| save-your-paper | 通过 | 通过 | 默认自动排版、纵向 A4 | locally_verified | 未执行 | 未执行 |
| chinese-homework-printer | 通过 | 通过 | 合成练习纸顺序及位置 | locally_verified | 未执行 | 未执行 |
| split-pdf | 通过 | 通过 | 三份页组、源页编号、部分失败 | locally_verified | 未执行 | 未执行 |
| pdf-to-image | 通过 | 通过 | JPEG、PNG ZIP、源页、降采样 | locally_verified | 未执行 | 未执行 |
| markdown-to-html | 通过 | 通过 | 片段、文档、预览隔离和失效 | locally_verified | 未执行 | 未执行 |

## R. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，由各开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase83-document-tools-20261227`。

Source 为主会话本任务和三个直属协作会话的 `token_usage_record`。按响应去重，逐轮核对 `turn_token_usage` 并校验线程增量。截止北京时间 2026-12-27 12:55:38，不含其后填表和最终回复。Input 已含 Cached，Total 为 Input 加 Output。未写入 Changelog、待发布队列或站点用量文件。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 26,532,744 | 62,021 | 26,222,318 | 26,594,765 |
| 三份协作会话合计 | 35,054,511 | 86,439 | 34,478,895 | 35,140,950 |
| 本阶段合计 | 61,587,255 | 148,460 | 60,701,213 | 61,735,715 |
