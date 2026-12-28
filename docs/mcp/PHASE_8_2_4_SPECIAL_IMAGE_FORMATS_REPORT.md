# Phase 8.2.4 · 特殊图片格式与动画验证

**两项适配本地验收 PASS。** 正式回环 MCP 返回的两份 Recipe 在真实 Google Chrome 中完成 13/13 个场景。11 件下载通过独立验证，两个取消场景均观察到对应 Worker 关闭且零下载。新增两项仅在本地开放。

| 工具 | Contract | Agent Mode | Recipe | Playwright SDK | 独立输出 | 本地 Discovery | 本地真实 Agent | 生产验收 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HEIC to JPG | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |
| Compress Images with slimdeer | PASS | PASS | PASS | PASS | PASS | PASS | NOT RUN | NOT RUN |

**交付边界**　HEIC 只交付解码器返回的第一项。slimdeer 使用现有的自动有损策略。两个合成动画的合成像素均完全相同，这个结果只适用于实测样本。要求全部图像、全部帧转换或严格无损重编码的任务应在执行前停止。

## A. Git 基线及前置状态

2026-12-27，北京时间。分支 `main`，HEAD 和 `origin/main` 均为 [201894429da00a5135fe97fc8ecae6d89a0c23e4](https://github.com/webszy/webify.tools/commit/201894429da00a5135fe97fc8ecae6d89a0c23e4)。[GitHub Actions #9](https://github.com/webszy/webify.tools/actions/runs/52031349536) 基线成功。本轮未提交、推送、部署或登记 Changelog。新改动远程 CI 和生产复验均为 **NOT RUN**。

开始时共享工作区已有 81 条 Git 状态记录。先保存文件快照与各语言 Recipe，再对照 [AGENTS.md](../../AGENTS.md)、[页面规范](../TOOL_PAGE_COMPONENT_SPEC.md)、[适配指南](TOOL_ADAPTATION_GUIDE.md)、[契约](AGENT_CONTRACT_SPEC.md)、[Recipe 规范](EXECUTION_RECIPE_SPEC.md)、[8.1 调查](PHASE_8_1_TOOL_COMPATIBILITY_REPORT.md)及页面、处理器、测试复核前提。

- [Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md) 有六项。[8.2.2](PHASE_8_2_2_AUTOMATIC_PROCESSING_REPORT.md) 和 [8.2.3](PHASE_8_2_3_STRUCTURED_OUTPUT_COORDINATES_REPORT.md) 分别增三项和两项，故到 8.2.3 的可核基线为 11 项。
- 工作区、可见 Git 历史均未找到 `PHASE_8_2_1_PNG_OPTIMIZER_REPORT.md`。PNG Optimizer 也没有已注册的正式 Recipe。未计入该项，未借用缺失的专项验收，也未补做该工具。
- 开始时另有 [8.2.5 的三项](PHASE_8_2_5_MULTI_ARTIFACT_OUTPUT_REPORT.md) 已在共享注册表中通过本地门槛，占用 Schema 5。这里只保持原有内容与资格，不开发这三项。本轮起点为 14 项，新增两项后回环实测 **16 项**。与预期 14 项的差异来自少一项、另有三项。

## B. HEIC to JPG 适配范围

[原页面](../../app/pages/image-tools/heic-to-jpg.vue) 沿用 `useImageTransformOutput`、[转换处理器](../../app/processing/image-transform/processor.ts) 和 [HEIC Worker](../../app/processing/image-transform/heic.worker.ts)。按 `ftyp` 主品牌分类，独立解码成功并与页面读回一致后才允许导出。源为 HEIC / HEIF，选择后生成的 PNG 仅供预览。正式提交重新读取原件，固定 JPEG、白底、质量 0.92。没有质量、背景、格式或批量参数。

锁定版本 `heic-decode@2.1.0` 的单图入口使用 `decoder.decode(buffer)` 的 `data[0]`。不保证该项是主图或序列首帧。仅接受明确的单图意图。无法确认选中项和方向，或希望保留其他项时停止。现有画布上限为单边 32,767，面积 67,108,864 像素。页面未增加原文件字节上限。

## C. slimdeer 适配范围

[页面](../../app/pages/image-tools/compress-images-with-slimdeer.vue) 仍用 ID `compress-image-with-pngdeer` 与原公开路由。沿用 `checkPngdeerFile`、原生解码预览、`usePngdeerOutput` 与 [原 Worker](../../app/processing/pngdeer/pngdeer.worker.ts) 的 WASM 自动策略。由[业务约束](../../app/processing/pngdeer/constraints.ts)供验证器和 Recipe 共用。单文件至多 10 MiB，单边至多 8192，画布宽 × 高 × 帧数至多 4,000,000。允许 8 位 1 或 3 分量 JPEG、PNG 及 APNG。没有质量或压缩等级控件。PNG 和 APNG 依据实际结构区分。

## D. 复用与交付

复用模式 A、`selectImageSteps`、`transformImageSteps`、Agent Mode 与 `useAgentDocument`。沿用原页面、普通模式交互、Worker 和算法。输入代次随替换或重选递增。预览不占导出编号。一次提交冻结当前代次并递增执行编号。取消、失败、代次不符或结果过期时禁止交付。

[多工具 SDK 测试](../../scripts/mcp-poc/multi-tool.e2e.mjs) 验证 SSR、文档身份和控件唯一性。根、结果、下载三处核对输入代次、执行编号、已应用格式和尺寸、实际字节与分类。主按钮和预览弹窗复用同一结果。先监听，再单击，沿用[隔离暂存与独占交付](../../scripts/mcp-poc/staged-download.mjs)。保存前独立解码、复核任务和原件，保存后读回。失败不开启自动重试，不覆盖源文件。

## E. 格式、版本与宿主能力

Schema 1–5 的严格定义均无法表达 HEIF 选图及方向证明、按动画结构选择验证器、各帧合成及时序验证。新增 **Schema 6**，仍为 Contract `1`、Recipe `1.0.0`。不新增 Action、输出类型或可执行表达式。不支持版本返回 `unsupported_schema_version`。不具备当前格式的验证能力时返回或报告 `missing_host_capability` 并停止。

| 分支 | 附加能力与本轮证据 |
| --- | --- |
| HEIF | `heifDecodeVerification`、`sourcePixelComparison`。仅在支持所需解码的 macOS 本地实验室使用系统 ImageIO（`/usr/bin/sips`）产生参考像素。预检三份合成夹具的 SHA-256、容器标记、项数和方向。参考解码超时 10 秒。 |
| JPEG | `jpegVerification`。独立解析 SOF、精度、分量、EXIF 方向，离线浏览器无 MIME 提示解码，比较方向修正后的实际内容。 |
| PNG / APNG | `pngStructure`，动画另需 `apngFrames`。复用现有 `fast-png`、RGBA 有界解码和 Node zlib。仅验证有界非隔行样本，包括 8 位 RGBA、灰度带 Alpha 和索引色分支。无法解析的块或像素布局停止。 |

实验室沿用每份输入和输出各 2 MiB、1,048,576 像素的较小预算。HEIF 对已知图像项与工作缓冲另做 16 MiB 预算检查，任务时间预算 120 秒。该检查不测系统解码器的进程峰值。两份 Recipe 读取上限 40 秒、执行上限 90 秒。通用宿主须自行限制内存及时间。未验证其他操作系统、所有容器品牌、序列导出、全部旋转镜像组合、任意附属块和元数据保留情况。未引入远程解码、安装包或外部转换服务。

## F. 两份正式 Execution Recipe

| 正式定义与英文 JSON | 规范地址（生产资格仍关闭） | 紧凑 JSON |
| --- | --- | ---: |
| [HEIC 定义](../../app/agent/tools/heic-to-jpg.ts) · [完整 JSON](heic-to-jpg.recipe.json) | `https://webify.tools/en/image-tools/heic-to-jpg?mode=agent` | 3,854 B |
| [slimdeer 定义](../../app/agent/tools/compress-image-with-pngdeer.ts) · [完整 JSON](compress-image-with-pngdeer.recipe.json) | `https://webify.tools/en/image-tools/compress-images-with-slimdeer?mode=agent` | 3,854 B |

二者均为单个 `authorizedLocalFile`，空参数，一份不覆盖的 `local-file`。11 步依次为授权、导航、等待空闲、选择文件、等待读取、核对输入与分支、单击提交、等待完成、核对任务和结果、下载、独立验证。宿主只能选择对应的固定分支。SDK 反例涵盖额外参数、指定其他图像项、要求无损和缺少专用能力。

## G. HEIC 实际转换、方向与选图

[浏览器用例和夹具来源](../../scripts/mcp-poc/heic.mjs) 使用四个不同灰度区块。独立解码存储方向的原图，按已核实的容器变换建立期望像素，用 Alpha 合成白底。真实下载均有 JPEG 签名、`image/jpeg` 类型、可解码且完全不透明。逐像素检查全部 RGB 通道。仅为这组对齐编码块的合成图设置最大误差 4。

| 样本 | 原件 | JPEG | 实际显示尺寸 | 最大通道误差 | 核对事项 |
| --- | ---: | ---: | --- | ---: | --- |
| heic-grid.heic | 609 B | 847 B | 128 × 80 | 0 | 区块方向正确，转换允许文件变大 |
| heic-right.heif | 905 B | 859 B | 80 × 128 | 0 | `mif1`，`irot=3` 即顺时针 90°，Alpha 为 255、255、128、0，半透明区和白底均吻合 |
| heic-pair.heic | 805 B | 847 B | 128 × 80 | 0 | 两图内容不同，主图 `pitm=3` 指向第二张，输出与第一项相同 |

损坏输入在 `reading` 后进入错误态，Agent 禁止提交。替换清空旧结果，同一文件可重新选取。普通模式额外验证正常导出及替换恢复。未将预览下载为 JPEG。

## H. slimdeer 实际结果

下表是 [SDK 专项](../../scripts/mcp-poc/slimdeer.mjs) 从页面下载并独立读回的文件。压缩结果均严格变小且同格式、同显示尺寸。JPEG 的误差相对于原 JPEG 的解码像素计算，灰度逐像素核对三通道相等。

| 输入 | 原件 → 下载 | 结果 | 输出验证 |
| --- | --- | --- | --- |
| 静态 PNG | 3,164 → 111 B | compressed | 32 × 24，768 个 RGBA 像素完全一致，含透明和半透明区域 |
| APNG，默认图参与 | 5,241 → 397 B | compressed | 4 帧，3,072 个合成像素完全一致 |
| APNG，独立封面 | 8,364 → 433 B | compressed | 封面和另外 4 帧分别核对，3,072 个合成像素完全一致 |
| 极小 PNG | 68 → 68 B | unchanged | 1 × 1，原件逐字节一致，节省 0 B |
| 彩色 JPEG | 16,118 → 1,603 B | compressed | 3 分量，Orientation 6，显示 144 × 224，通道最大误差 6、平均 0.799 |
| 灰度 JPEG | 12,781 → 5,061 B | compressed | 1 分量，显示 192 × 128，通道最大误差 12、平均 0.756 |

JPEG 阈值按两份合成样本的梯度和块边界设置。平均误差不超过 5，彩色最大 24，灰度最大 30。普通模式另从预览弹窗取得 111 B PNG，核对主入口与弹窗绑定相同。未对所有图片承诺相同压缩率或误差。

## I. APNG 动画完整性

[独立验证器](../../scripts/mcp-poc/apng.mjs) 核对签名、块边界、CRC、序号、帧控制与数据、解压上限及画布预算。两份动画均为 32 × 24，循环 3 次，四帧依次为 **70、125、200、300 ms**，单周期 695 ms。首帧延时分母为 0，按 100 解释。逐帧以有理数比较，允许等价表示。默认图参与状态保持一致，独立封面单独校验，不计入动画帧。

首帧为含透明条带的红色画面。后续子帧分别在 (8,4)、(12,8)、(20,14) 放置半透明蓝、绿、黄区域。结合 SOURCE、OVER、PREVIOUS、BACKGROUND 和保留操作，逐帧比较显示时刻的完整 RGBA 画布，再处理下一帧。两份输出总计 6,144 个帧像素，最大通道误差 0。无需保留原始压缩块布局。

[三个测试组](../../scripts/mcp-poc/apng.test.mjs) 另以等价的整帧表示和时间分母作正例。反例拒绝静态替换、封面改变、帧数或顺序变化、变速、循环改变、偏移、混合和释放错误、破损 CRC、错误透明度、超量解压及尾随流。

## J. 回退与任务有效性

- 沿用 Worker 的 `keptOriginal` 选择。相同大小不足以通过回退验证，实测完整 68 B 与授权原件一致。候选变小但验证失败应直接停止，不能改报 `unchanged`。
- 两个工具都在真实导出 Worker 启动后、仍为 `processing` 时取消，断言提交禁用、任务代次一致、无旧下载，随后观察 Worker 关闭、`cancelled`、零下载及空输出目录。没有延长处理超时。
- 替换使原绑定失效。slimdeer 取消后再替换损坏文件，得到 `invalid_input`，同文件重选后恢复就绪。正向样本均复核原件未改，独占写入单独目录。复用了转换模块取消或替换后拒绝迟到结果的单测。

## K. 网络和隐私

正式构建中 11 个 Agent 场景合计 826 次 HTTP 请求，全部通过同源文档与构建静态资源白名单。GA、广告、工具打开计数、其他统计、外传、文件标记命中、拒绝、异常均为 0。两项普通模式对照保留普通统计路径，测试中拦截计数并模拟标签，无需联系第三方。

- HEIC 有 10 次 Worker 创建，含预览、导出及恢复。按需加载同源 `heic-decode`，WASM 内嵌于解码模块。slimdeer 有 7 次 Worker 创建，6 次实际处理加载同源 `/vendor/pngdeer/e7446d6e/` 的 WASM，取消场景在加载前结束。
- SSR 与客户端身份、模式、版本一致。检查 `private, no-store, no-transform`、`noindex, nofollow`、无 Cookie、无 Recent Tools 写入。隔离上下文禁用 Service Worker，CacheStorage 为空。开发检查另核对 IndexedDB、Web Storage 与契约属性，无样本名、图片内容或 Blob URL 泄漏。证据限于本地隔离宿主。
- 在 320px 西班牙语截图中 HEIC 提交文案折行，文字和操作区完整。未改普通页面样式、翻译或 SEO。

## L. 原有工具兼容性

起点已注册的 14 项 × 五语共 70 份 Recipe 在完成后按 `JSON.stringify` 逐字节比对，**70/70 不变**。当前共 80 份语言定义。保留 Schema 1–5、Contract v1、单工具版本及已有错误语义。漂移检查覆盖两页控件和弹窗、业务常量、固定选图、动画预算、特定验证与回退条件。校验器拒绝所有旧版本冒充、缺字段、降级和替换验证。未重跑旧工具浏览器矩阵。

## M. Registry 与 Discovery

先以 `implemented` 通过进程内候选验收，再晋级 `locally_verified`，重新构建并经 `/api/mcp` 实测。仅有 `webify_list_tools` 和 `webify_get_execution_recipe`。两个协议版本 `2026-07-28` 与 `2025-11-25` 均验证 16 张卡片及对应的正式 Recipe，卡片集合 6,377 B。关闭 MCP 时 404。远程作用域测试仅允许原 `production_verified` 的 Compress Image。未连接生产做执行验收。

## N. 专项测试、首次失败及历史证据

使用本机 Google Chrome 159.0.8154.113，合成数据，Playwright SDK。正式构建 ID 为 `125af352-b7e6-413f-b51b-f83b66aa5c2c`，`BUILD_ENVIRONMENT=local`、`NUXT_PUBLIC_SITE_URL=https://webify.tools`、dirty 工作区。以下记录本阶段实际运行的范围。

| 检查 | 最终结果 |
| --- | --- |
| `pnpm test:mcp` | 72/72，零跳过，含契约、漂移、篡改、版本、APNG、Registry、Discovery、生产过滤与限流反例 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test` 分别加 `app/processing/pngdeer/*.test.ts`、`app/processing/image-transform/*.test.ts` | 7/7 和 9/9 |
| `node --test --test-name-pattern="HEIC\|completed transforms\|cancel" scripts/image-transform-output.test.mjs` | 5/5，含旧结果、预览失败及重选 |
| `pnpm test:mcp:multi --candidate heic-to-jpg compress-image-with-pngdeer` | 13/13，进程内正式 Lookup，见 `.cache/e2e/multi-tool-sqm4CT/results.json` |
| `pnpm test:mcp:multi heic-to-jpg compress-image-with-pngdeer` | 13/13，真实回环 MCP，5 个 HEIC、8 个 slimdeer，见 `.cache/e2e/multi-tool-jhUxoM/results.json` |
| `pnpm test:mcp:worker` | PASS，双协议 23 + 25 次调用，另有 39 次负向和 5 次并发，共 44 次专项请求。工具统计前后一致 |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 全部退出 0。调整 Worker 测试后追加该文件 ESLint 通过。构建有 Vite 分块大小和插件耗时提示 |
| `pnpm generate:mcp-cards --check`、两份英文样本逐字检查、历史快照比较、`git diff --check` | PASS |
| `pnpm dev --port 31824` 和真实 Chrome | Agent 五语切换及普通英文对照，1440、768、390、320px。160 次 Agent 加 24 次普通状态与视口检查，72 张截图，包含长文件名、损坏恢复和同文件重选 |
| 翻译目录、SEO、GEO 与 Sitemap | `app/i18n/catalog.test.ts` 7/7。按本阶段范围从原检查脚本提取两项 × 五语，SEO 和 GEO 各 10/10。Sitemap 295 项，10 条目标 URL 正确，无 Agent 地址，robots 指向规范站点 |
| `pnpm check:llms`、`pnpm test:llms` | 生成一致，9/9。两个文本均为 HTTP 200、UTF-8，内容与工作区一致 |

**首次失败保留。** 页面初版的计算属性经专项 ESLint 指出返回分支问题，改为显式返回并复核。首次候选用例人为拦住 Worker 脚本后，两个取消场景未结束，手动终止两进程，退出 143。改为立即取消时，slimdeer 通过，HEIC 仍在浏览器等待网络空闲时超时，退出 1。最终探针在提交前订阅新 Worker，等其启动后通过真实取消按钮停止，并等待该 Worker 关闭。保留网络空闲、零下载和任务关联断言。候选和正式回环均通过。

首次 Worker 测试将双协议枚举与负向并发串在一个实例，累计 92 次请求超过每客户端每 60 秒 90 次的预算，末两次收到 429，退出 1。将两个测试组分别运行在相同构建、相同限流配置的独立本地 Worker，分别核对计数。未改服务策略、减少请求、重试或接受意外 429。完整复验退出 0。

复用 [Phase 4](PHASE_4_EXECUTION_RECIPE_REPORT.md) 的 Compress Image 基线、[Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md) 的转换与下载、[7.1](PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT.md) 的适配规范及 8.2.2 / 8.2.3 已验收的隔离交付与共用机制。静态 PNG 按当前可用的验证模块和合成样本实测。未重新运行 Recovery、整站浏览器或真实 Agent 矩阵。

除两份 E2E JSON 外，本地证据保留在 `.cache/p824/`。含命令日志与退出码、`worker.json`、`snapshot.json`、`dev-Pou5x5/`、`seo.json`、`geo.json` 及 `local-build/`。先前的构建目录和 Worker 证据已还原。直接从仓库复跑 Worker 用例前应先构建当前源码。下载件、调试日志和截图均不入库。

## O. 本阶段文件变更

按任务起点快照区分本轮和并行修改。下列路径仅列本阶段涉及的文件。

| 范围 | 文件 |
| --- | --- |
| 页面 | `app/pages/image-tools/{heic-to-jpg,compress-images-with-slimdeer}.vue` |
| 约束与复用 | `app/processing/image-transform/constraints.ts`、`app/processing/pngdeer/{constraints,validation}.ts` |
| 资格、定义、校验 | `app/agent/{registry,recipe,recipe.test}.ts`、`app/agent/tools/{heic-to-jpg,compress-image-with-pngdeer}.ts` |
| 生成件 | `server/services/mcp/cards.generated.json`、`docs/mcp/{heic-to-jpg,compress-image-with-pngdeer}.recipe.json` |
| 已有测试接入 | `scripts/{image-transform-output.test,mcp-worker}.mjs`、`scripts/mcp-poc/{contract.test,drift.test,multi-tool.e2e,recipe-dom}.mjs` |
| 专属 SDK 和独立验证 | `scripts/mcp-poc/{heic,slimdeer,apng,apng.test}.mjs` |
| 合成夹具 | `scripts/mcp-poc/fixtures/{heic-grid.heic,heic-right.heif,heic-pair.heic,slimdeer-gray.jpg}` |
| 规范与本报告 | `docs/mcp/{TOOL_ADAPTATION_GUIDE,AGENT_CONTRACT_SPEC,EXECUTION_RECIPE_SPEC,REMOTE_MCP_SERVER_SPEC,PHASE_8_2_4_SPECIAL_IMAGE_FORMATS_REPORT}.md` |

其中 Remote MCP 规范仅同步版本和本地范围表。未改 MCP 服务逻辑、生产配置、现有处理算法、依赖、普通模式布局或其他工具适配。

## P. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，均由开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase824-special-image-formats-20261227`。

Source 为主会话本轮与三个直属协作会话的 `token_usage_record`。逐响应去重，合计与各自的 `turn_token_usage` 一致，主会话另与任务开始前后的线程增量复核。截止北京时间 2026-12-27 11:29:06，不含此前任务、此后填表与最终回复。Input 包含 Cached，Total 为 Input 加 Output。未写入 Changelog 或站点 Token 表。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话本轮 | 17,803,376 | 39,444 | 17,557,291 | 17,842,820 |
| 三份协作会话合计 | 24,727,502 | 45,786 | 24,404,987 | 24,773,288 |
| 本阶段合计 | 42,530,878 | 85,230 | 41,962,278 | 42,616,108 |
