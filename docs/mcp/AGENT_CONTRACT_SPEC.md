# Webify Agent Contract v1

## 1. Scope

契约描述工具工作区内已有的操作和可观察状态。当前工作区包含三十三项适配。下表记录实现范围。实际可发现性按环境和[适配注册表](../../app/agent/registry.ts)判断，验收状态单独记录。

| 工具页面 | 路径（省略语言前缀） | 触发方式 | `outcome` |
|---|---|---|---|
| [compress-image](../../app/pages/image-tools/compress-image.vue) | `/image-tools/compress-image` | 单图手动提交 | `compressed` 或 `unchanged` |
| [resize-image](../../app/pages/image-tools/resize-image.vue) | `/image-tools/resize-image` | 联动尺寸确认后提交 | `resized` |
| [convert-image](../../app/pages/image-tools/convert-image.vue) | `/image-tools/convert-image` | 确认目标格式后提交 | `converted` |
| [merge-pdf](../../app/pages/document-tools/merge-pdf.vue) | `/document-tools/merge-pdf` | 核对多文件顺序后提交 | `merged` |
| [exif-viewer](../../app/pages/metadata-tools/exif-viewer.vue) | `/metadata-tools/exif-viewer` | 选图后自动解析 | `metadata` 或 `no_metadata` |
| [video-trimmer](../../app/pages/video-trimmer.vue) | `/video-trimmer` | 确认时间范围后提交 | `trimmed` |
| [make-picture-black-and-white](../../app/pages/make-picture-black-and-white.vue) | `/make-picture-black-and-white` | 自动预览，单次生成并下载 | `generated` |
| [app-icon-alpha-remover](../../app/pages/image-tools/app-icon-alpha-remover.vue) | `/image-tools/app-icon-alpha-remover` | 检查 PNG 后自动编码，改色重算 | `rgb_png` |
| [compress-image-to-target-size](../../app/pages/image-tools/compress-image-to-target-size.vue) | `/image-tools/compress-image-to-target-size` | 确认授权后提交一次 | `achieved` 或 `missed` |
| [palette-extractor](../../app/pages/image-tools/palette-extractor.vue) | `/image-tools/palette-extractor` | 自动提取，默认只读 | `palette` 或 `empty` |
| [crop-image](../../app/pages/image-tools/crop-image.vue) | `/image-tools/crop-image` | 确认源像素矩形后生成并下载 | `cropped` |
| [sprite-normal-map-generator](../../app/pages/image-tools/sprite-normal-map-generator.vue) | `/image-tools/sprite-normal-map-generator` | 自动重算，按授权选择成员 | `normal_map` 或 `sprite_sheet` |
| [favicon-generator](../../app/pages/favicon-generator.vue) | `/favicon-generator` | 自动预览，选择一项生成下载 | `zip`、`ico` 或 `html` |
| [svg-optimizer](../../app/pages/image-tools/svg-optimizer.vue) | `/image-tools/svg-optimizer` | 自动优化，下载当前输出 | `smaller`、`same_size` 或 `larger` |
| [heic-to-jpg](../../app/pages/image-tools/heic-to-jpg.vue) | `/image-tools/heic-to-jpg` | 解码预览后手动转 JPEG | `converted` |
| [compress-image-with-pngdeer](../../app/pages/image-tools/compress-images-with-slimdeer.vue) | `/image-tools/compress-images-with-slimdeer` | 校验后手动优化一次 | `compressed` 或 `unchanged` |
| [image-to-pdf](../../app/pages/document-tools/image-to-pdf.vue) | `/document-tools/image-to-pdf` | 校对顺序和纸张后提交 | `pdf` |
| [smart-print](../../app/pages/print-multiple-images-on-one-page.vue) | `/print-multiple-images-on-one-page` | 核对排版，单次导出 | `pdf` |
| [save-your-paper](../../app/pages/save-your-paper.vue) | `/save-your-paper` | 核对排版，单次导出 | `pdf` |
| [chinese-homework-printer](../../app/pages/chinese-homework-printer.vue) | `/chinese-homework-printer` | 核对排版，单次导出 | `pdf` |
| [split-pdf](../../app/pages/document-tools/split-pdf.vue) | `/document-tools/split-pdf` | 校对页组后拆分 | `split` |
| [pdf-to-image](../../app/pages/document-tools/pdf-to-image.vue) | `/document-tools/pdf-to-image` | 校对实际选页和渲染参数后提交 | `png`、`jpg` 或 `zip` |
| [markdown-to-html](../../app/pages/document-tools/markdown-to-html.vue) | `/document-tools/markdown-to-html` | 授权文本或文件自动转换 | `html` |
| [remove-metadata](../../app/pages/privacy-tools/remove-metadata.vue) | `/privacy-tools/remove-metadata` | 单图手动清理 | `cleaned` |
| [word-counter](../../app/pages/text-tools/word-counter.vue) | `/text-tools/word-counter` | 编辑同步统计或节流 | `stats` |
| [file-text-count](../../app/pages/text-tools/file-text-count.vue) | `/text-tools/file-text-count` | 自动提取和统计 | `stats` |
| [qr-generator](../../app/pages/qr-generator.vue) | `/qr-generator` | 文本或 TXT 自动生成 | `qr` |
| [local-llm-hardware-calculator](../../app/pages/local-llm-hardware-calculator.vue) | `/local-llm-hardware-calculator` | 配置同步计算 | `estimate`、`models` 或 `empty` |
| [video-mute](../../app/pages/video-tools/video-mute.vue) | `/video-tools/video-mute` | 自动探测后手动移除 | `muted` |
| [video-contact-sheet](../../app/pages/video-tools/video-contact-sheet.vue) | `/video-tools/video-contact-sheet` | 核对采样和版式后生成 | `contact_sheet` |
| [video-frame-extractor](../../app/pages/video-tools/video-frame-extractor.vue) | `/video-tools/video-frame-extractor` | 自动首批，有效参数变化后手动重提 | `frames` |
| [increase-video-volume](../../app/pages/video-tools/increase-video-volume.vue) | `/video-tools/increase-video-volume` | 自动分析后确认升高目标 | `normalized` 或 `limited` |
| [decrease-video-volume](../../app/pages/video-tools/decrease-video-volume.vue) | `/video-tools/decrease-video-volume` | 自动分析后确认降低目标 | `normalized` 或 `limited` |

## 2. Architecture Boundary

| 所有者 | 责任 |
|---|---|
| [工具注册表](../../app/data/tools.ts) | `ToolId`、基础路径、发布状态和站点属性。通过语言路由函数解析路径。 |
| 工具页面 | 校验、规范化、提交或自动解析、任务快照、取消、结果有效性、资源释放和交付保护。 |
| 公共组件 | 只转发可选控件标识和区域标识。视觉状态仍由页面单独传入。 |
| [契约类型](../../app/agent/contract.ts)、[适配注册表](../../app/agent/registry.ts)与[各工具定义](../../app/agent/tools/) | 统一维护版本、模式支持和兼容状态。单工具定义列出能力要求和验证边界。 |
| [Execution Recipe](EXECUTION_RECIPE_SPEC.md) | 仅描述已批准的步骤、约束和停止策略。宿主从内部查询或只读 MCP 取得单工具定义，独立验证并绑定授权。 |
| 已授权的本地宿主 | 控制浏览器、限制来源、绑定文件、验证能力和交付。 |

页面对正常用户和本地自动化使用同一组控件、处理器和结果。契约不调用浏览器驱动、MCP SDK、模型或远程服务。页面不接受外部执行指令。

### 2.1 Agent Mode 文档入口

沿用工具原有 URL。例如，普通入口为 `/en/image-tools/compress-image`，自动化入口为 `/en/image-tools/compress-image?mode=agent`。仅当工具已明确注册、启用 Agent Mode、状态非 `disabled`，且[站点记录](../../app/data/tools.ts)为 `ready` 和 `localOnly` 时，才按[语言列表](../../app/config/locales.ts)生成 en、zh-cn、zh-tw、ja、es 规范路径。宿主独立批准 origin，拒绝重定向并复核最终 URL。

页面可以在 `implemented` 阶段做本地验证。MCP Discovery 另有门槛，本地可列出 `locally_verified` 和 `production_verified`，生产只允许 `production_verified`。普通页面可访问、采用公共组件或存在 Recipe 文件均不自动赋予适配资格。

- [模式函数](../../app/agent/mode.ts)按 URL 解码后只接受唯一的 `mode=agent`，区分大小写。缺失、空、未知或重复值均按普通访问处理。其他查询键和片段不能切换模式。其他工具不会因此接入。宿主只能使用约定的入口，不向 URL 写入文件、参数快照或任务信息。
- 服务端响应与客户端初始化插件在路由挂载前按文档 URL 作出相同判断。Agent HTML 设置 `private, no-store, no-transform`、`no-referrer` 和 `noindex, nofollow`，canonical 仍指向同语言的普通页面。没有独立的发现条目。
- 以全新、隔离的本地浏览器上下文开始。进入和退出模式都需要新文档。Agent 页语言切换保留查询参数并新建文档。重载、历史恢复、离页、工作区替换后，宿主必须放弃旧句柄、编号、参数及输出关联。即便序号和旧值相同，也必须重新验证工作区并由宿主重新授权输入。
- 新增页面用 [useAgentDocument](../../app/composables/useAgentMode.ts) 在 Agent 文档的 `pagehide` 清理工作区，持久化历史页面恢复时重新加载。压缩页保留等价生命周期。组件卸载时仍需中止读取和处理、释放对象 URL 及 Worker，拒绝迟到回调。
- Agent 文档不初始化 GA、广告、打开像素、热度请求、最近使用记录或 Dock。浏览器宿主从导航前审计请求，包括拦截的尝试。仅允许预期的同源应用资源，本地开发服务的 HMR 单列。发现非必要出站、上传、意外导航或模式不匹配时停止。生产边缘注入仍需单独核实。

## 3. DOM Attribute Specification

在当前文档内查找唯一的 `[data-agent-tool]` 根节点，核对值与获准的工具 ID 完全相同。只定位声明的控件及结果，忽略标题、说明和导航。以下表格省略统一前缀 `data-agent-`。可选属性不适用时移除，读取时区分缺失和数字 `0`。

| 属性 | 位置与含义 |
|---|---|
| `tool`、`version` | 根节点必填，注册表 ID 和契约版本字符串 `1`。 |
| `mode` | 页面模式，取 `agent` 或 `normal`。v1 的兼容扩展，与图片编码的 `effective-mode` 独立。使用 Agent Mode 的宿主必须明确读到 `agent`。 |
| `state`、`error` | 根节点的业务状态和可选机器错误码。 |
| `input-revision` | 根节点必填。有效结果区和下载控件使用产出快照中的代次。 |
| `execution-id` | 根节点必填，最近一次接受的执行编号。有效结果区和适用的下载控件取产出编号。 |
| `execution-revision` | 根节点，启动任务时锁定的输入代次。尚未执行时缺失。 |
| `input-type` | 验证成功后根节点上的 MIME 枚举。 |
| `effective-*` | 当前有效参数，例如压缩页的 `effective-mode`、`effective-quality`。具体字段见第 7 节。 |
| `applied-*` | 属于当前输入的最近任务快照，例如 `applied-mode`、`applied-quality`。有效结果和下载控件从产出快照取值。 |
| `outcome` | 根节点、有效结果和适用的下载控件上相同的输出分类。 |
| `id` | 标识真实区域或控件。在声明的作用域内至多一个，缺少必要目标时停止。 |

下表为 Compress Image 控件。各工具都在工作区内用 `source-file` 或 `choose-file` 选择获准输入。原生输入随 FilePicker 卸载后，替换时重新解析定位器。各工具的替换、提交和交付能力见第 7 节。

| `id` | 真实目标 |
|---|---|
| `input-panel`、`output-panel`、`controls` | 输入栏、输出栏、参数与操作区。 |
| `source-file`、`choose-file` | 隐藏的原生单文件 input 和可见选择按钮。二选一，由宿主确认权限。 |
| `replace`、`preview-source` | 清空并回到选择入口、原图预览。无额外重置按钮。 |
| `quality`、`quality-slider`、`lossless` | 数字框、滑块或 PNG 无损说明。空入口的禁用控件不表示可执行。 |
| `submit`、`cancel` | 原有表单提交和处理中的取消按钮。 |
| `preview` | 输出预览。历史预览也可打开。 |
| `result`、`download` | 结果区域和主下载按钮。生成即下载、未达标候选的可用时机见第 7.6–7.8 节。 |
| `preview-download` | 仅在输出弹窗内，按当前文档打开的 dialog 定位。弹窗通过 Portal 渲染在工作区外，必须匹配根节点的结果绑定。 |

## 4. Tool State Semantics

| `state` | 含义与宿主行为 |
|---|---|
| `mounting` | SSR 和客户端挂载前。等待，不能选择文件。 |
| `idle` | 挂载完成，等待输入。 |
| `reading` | 验证或解码输入。等待同一输入的确认。 |
| `ready` | 输入已验证，可设置参数和提交。 |
| `processing` | 任务已接受。允许在轮询间隔内直接完成。 |
| `completed` | 本轮处理已完成。还须核对第 8 节的绑定及工具交付条件。 |
| `stale` | 历史结果已失效。停止交付，需要新提交。 |
| `cancelled` | 任务被取消。保留编号，不自动重试。 |
| `error` | 页面报告失败。读取错误码，停止本轮自动操作。第 7.10 节明确允许在填写同一矩形的中间态继续完成该组编辑。 |

工具可使用其中的子集。压缩页根据挂载、读取、错误、处理、`isResultValid`、历史结果、通知和元数据依次投影。取消、失败、过期时即使视觉箭头为 `ready` 也必须尊重业务终态。处理中改变有效画质会取消任务，此时没有历史结果，状态为 `cancelled`。等待不依赖 Spinner、Dock、翻译或计时动画。

## 5. Input Revision

编号只在当前页面实例内有意义，从 `0` 开始。压缩页每次 `reset()` 递增一次，选取、无效替换和同文件重选都先重置。`replace` 清空与再次选取是两个动作，各加一。取消、提交、参数编辑和普通模式下的同文档语言切换不改变输入编号。Agent 模式的语言切换遵循第 2.1 节。内部 `File` 身份、`generation` 和中止信号仍负责异步安全。宿主必须在离页、重载或工作区被替换后丢弃旧关联。

## 6. Execution Identity

`execution-id=0` 表示尚无任务。手动工具在提交通过入口检查后加一，例如压缩页的 `compress()`。EXIF Viewer 在接受图片并启动自动解析时加一。两者都同时固定 `execution-revision` 和适用参数。处理中重复提交、手动工具的输入读取、重置和取消不会分配新编号。最近编号在同一页面保留，若 `execution-revision` 与 `input-revision` 不同，旧参数不再展示。重做即使参数不变也会产生新编号。编号只用于关联，不能用来恢复或调用任务。

## 7. Parameter Contract

### 7.1 Compress Image

实际约束见[业务常量](../../app/processing/image-compression/constraints.ts)。单个非空静态 JPEG、WebP 或 PNG，仍须通过选择器、文件签名、动画检查和浏览器解码。页面未设置统一字节或像素上限，宿主要自限资源。

- 数字框的原生 `value` 是编辑中的草稿。整数 40–100 即时生效，默认 82，步长 1。失焦或 Enter 时舍入、限制范围，空值恢复已有值。提交前核对数字框、滑块和 `effective-quality`。
- JPEG/WebP 使用 `quality` 模式，`applied-quality` 是提交时使用的 UI 整数。编码器内部按原逻辑换算到 0–1。
- PNG 使用 `lossless`，不传质量，不展示质量属性和控件。`applied-mode` 在接受任务后出现。
- 改参后 `effective-quality` 可以与 `applied-quality` 不同。两者重新相等也不能证明结果有效。

### 7.2 Resize Image 与 Image Converter

两页复用[单图工作区](../../app/composables/useImageTransformWorkspace.ts)。`ready` 时核对 `input-type`、`input-width`、`input-height` 与本地解码结果。根上的 `effective-width`、`effective-height`、`effective-format` 分别是最终像素宽、高和目标 MIME。一次 `submit` 固定对应的 `applied-width`、`applied-height`、`applied-format`。每边限制为 1–32767 整数像素，乘积不超过 67,108,864，宿主还应设更小的资源预算。

- **Resize Image** 仅有像素宽高和比例锁。先读写复选框 `lock-ratio`。初始锁定原图比例，从 `width` 或 `height` 联动另一边，四舍五入且最小为 1。若同时指定两边，按宽度推导并拒绝冲突。解除锁定后须分别设置两边，再次锁定会采用当前宽高比。失焦后读回两个值和有效尺寸，核对格式保持不变。仅切换锁且最终尺寸未变时可保留结果。
- **Image Converter** 点击 `format-jpeg`、`format-png` 或 `format-webp`，核对对应的 `option-jpeg`、`option-png` 或 `option-webp` 单选框选中及目标 MIME，尺寸保持不变。JPEG 将透明区域合成到白底，PNG、WebP 保留透明通道。JPEG、WebP 的编码质量提示固定为 0.92，PNG 不使用质量参数。页面无质量控件，禁止代填。
- 使用 `replace` 清空后重选。有效尺寸或格式改变时立即撤销旧交付，已有结果变为 `stale`，处理中变更或点击 `cancel` 进入 `cancelled`。主下载与弹窗下载都受同一结果绑定约束。

图像选择失败时，用处理器的错误分类区分无效输入（如空文件、只有 PNG 文件头的截断文件）和不支持的格式（如伪装成 JPEG 的其他数据）。前者为 `invalid_input`，后者为 `unsupported_format`。没有更具体分类时使用 `input_read_failed`。失败后不得保留有效输入格式、结果或下载绑定，重新选择仍须核对新输入代次。

### 7.3 Merge PDF

- 只选择用户明确授权且有序的至少两份非空 PDF，逐份验证可解析、未加密且至少一页。宿主限制份数、总字节数和页数，不扫描目录，不按名称重排。首次使用多选 `source-file`，追加使用 `add-file` 或 `choose-add`。
- 在 `file-list` 中，`file-N` 的 N 是从 1 单调递增的选择编号，移除后不复用。`position` 是从 1 开始的当前位置，`page-count` 是该文件页数。`name-N` 的可见文本仅供本机核对，不能作为唯一身份。根上的 `file-count`、`order`（逗号分隔的编号）、`page-count` 分别对应当前数量、顺序和总页数。身份有歧义、数量或页数不符时停止。
- 通过 `move-up-N`、`move-down-N` 调整位置，`remove-N` 移除。每次添加一批、移除一项或实际重排使输入代次加一，中止旧任务并销毁旧结果。重新添加同一文件也分配新编号。若仍可合并，状态可直接回到 `ready`。核对每一步的代次和顺序后，按最终列表重新提交。
- `submit` 固定 `applied-order`。处理期间可 `cancel`。根、`result`、`download` 的应用顺序、总页数及任务绑定须一致。宿主独立解析下载文件，将每一页与授权来源和指定顺序逐一核对。

### 7.4 EXIF Viewer

选择单张 JPEG、PNG 或 WebP 后自动从 `reading` 到 `completed` 或 `error`，无手动提交和下载步骤。相对选择前，输入代次和执行编号各加一，执行代次等于本次输入代次。`replace` 另加一次输入代次、清除执行代次和旧结果、终止旧读取。解析失败时禁止将错误当作无元数据。

在唯一 `result` 内，仅按用户明确授权的[字段白名单](../../app/agent/tools/exif-viewer.ts)子集读取 `data-agent-field` 对应元素的文本。属性只允许 `Make`、`Model`、`LensModel`、`DateTimeOriginal`、`FNumber`、`ISO`、`ExposureTime`、`FocalLength` 这些固定键。缺项明确报告缺失，重复目标停止。`metadata` 不保证某字段存在，`no_metadata` 表示本次解析没有可报告的元数据。禁止全页快照、读取全部字段或从文件名推断缺项。字段值只作为不可信文本处理。

字段标记要求解析结果实际含有同名、非空的键。普通界面可能根据 `ApertureValue` 换算光圈，或用 `Lens`、`ISOSpeedRatings` 等别名显示数据。这些展示行不能代替缺失的 `FNumber`、`LensModel` 或 `ISO`。返回的文本遵循页面格式，例如拍摄时间允许规范化分隔符。不得补推时区。

### 7.5 Video Trimmer

- 在 `idle` 读取 `byte-limit`，与本机资源预算取更严格限制。选择 MP4 或 WebM 后等待 `ready`，核对 `input-type` 和 `duration-ms`。读取阶段最多 60 秒。替换用 `replace` 和 `replace-input`，清空用 `reset`。各次选择或重置均递增输入代次。
- 当前 Recipe 只使用 `selection-free`、`action-keep` 和 `mode-precise`。编码不可用时停止。时间均用整数毫秒，要求 `0 ≤ start < end ≤ duration-ms`，`start`、`end` 输入框用 `HH:MM:SS.mmm`。读回 `effective-selection`、`effective-action`、`effective-mode`、`effective-start-ms`、`effective-end-ms`，确认与请求相符。
- 仅点击一次 `submit`，`processing` 时可读 `stage`，最长等待 180 秒并服从宿主剩余预算。用户取消或超时后，在仍可信且忙碌的页面使用 `cancel`，停止交付。处理中的范围、动作或模式变更会取消导出。[视频工作区](../../app/composables/useVideoTrimmer.ts) 通过任务代次、中止信号及终止引擎隔离迟到回调。
- 交付前核对 `applied-start-ms`、`applied-end-ms`、`applied-mode`、`applied-action`。读回 `result`、`download` 上的 `output-duration-ms`，独立解析输出 MP4、核对实际片段和音视频轨道。Recipe 允许 100 毫秒时长误差，不承诺逐帧精度。

### 7.6 Make Picture Black and White

`source-file` 读取原图后自动生成预览。`mode-grayscale` 和 `mode-binary` 切换模式，后者才有 `threshold`，整数 0–255，默认 128。格式用 `format-png`、`format-jpeg` 或实际存在的 `format-webp`。读回对应 `option-*` 的选中态、`effective-mode`、`effective-format` 及适用的 `effective-threshold`。

- 改动撤销旧结果和下载绑定。防抖期间为 `processing`，每次实际启动预览或全尺寸处理时分配编号。等到根为 `ready`、`preview-state=ready`、输入代次和执行代次一致、`applied-*` 匹配才记录预览编号 E。`preview` 可能是缩略图，不能交付。
- 在同一输入下先监听，再激活一次 `download`。只接受 E+1 的全尺寸输出。生成时支持 `cancel`。根、`result` 和生成按钮在 `completed` 时给出同一绑定、应用尺寸和 `generated`。Agent 模式下此时按钮已禁用。下载事件、文件完成和验证通过分别由宿主确认。

### 7.7 App Icon Alpha Remover

选图后经 `reading`、`processing` 等待首个 `completed`。读回输入尺寸和 `alpha-status`。选择 `background-white`、`background-black` 或 `background-custom`，核对对应单选项。只在自定义时输入 `background-hex`，失焦读回规范值。根给出 `effective-background` 和 `effective-color`。

有效颜色变化时即分配新的编码编号，定时器可合并，编号可跳跃。相同颜色无需新任务。无效草稿撤销应用值与交付入口。只接受最新编号、当前输入、`applied-color` 与有效颜色一致且结果为 `rgb_png` 的文件。检查 `applied-width/height`、`applied-format`、`output-bytes`。替换经 `replace-input`，即使失败也不得交付此前文件。仅有主下载，无显式取消，超时关闭隔离文档，不声称编码已取消。

### 7.8 Compress Image to Target Size

选择后在 `ready` 检查 `may-be-transparent`。设置 `target-amount`、`target-unit`、`output-format`、`allow-resize`，仅在输出 JPEG 且可能透明时设置获准的 `background`。按整数 `effective-target-bytes`、实际 MIME、缩放授权及适用背景核对请求。西语页面允许小数逗号，比较归一化字节数。只激活一次 `submit`，用 `stage` 观察处理，可 `cancel`。

`completed` 还要核对 `applied-target-bytes`、`applied-format`、`applied-allow-resize`、适用的 `applied-background`、应用尺寸、`resized`、`output-bytes` 及 `preserved-original-bytes`。只有 `achieved` 提供 Agent 下载绑定。`missed` 保留结果及 `failure-reason`，主入口和弹窗均禁止自动交付。原件已达标与实际缩小分别报告。

### 7.9 Palette Extractor

选择图片后等待 `completed`。更换输入递增输入代次。改变 `color-count` 或 `ignore-white` 时清除旧列表及下载绑定，自动分配新执行编号。只读 `effective-count/ignore-white/format` 与 `applied-count/ignore-white/format` 一致、执行代次匹配、无错误的最新结果。`color-format` 只改变显示，保留提取编号，读取期间仍须锁定显示格式。

在 `result` 内按 `data-agent-member="1"` 至实际 `result-count` 的唯一编号读取文本。编号只在当前结果内有效。核对成员数、顺序与颜色语法，复核整个绑定。`empty` 表示成功提取到零项，结果区存在但没有成员或下载入口。页面错误不等同于空结果。属性不存放颜色值、色板 JSON 或图片。

文件分支只激活获准的 `download-css`、`download-json`、`download-png` 之一。按钮和结果必须与根节点共享输入代次、执行编号、应用参数、实际数量与结果分类。导出使用当前列表，文件生成不分配新的提取编号。不得点击复制控件。

### 7.10 Crop Image

在 `ready` 读取 `input-width/height`，两者为解码并修正方向后的源图尺寸。保留 `preview`、`crop-region`、八个 `data-agent-handle`、`zoom` 与原有比例控件。`preview-zoom` 表示显示百分比。缩放、滚动、CSS 偏移、画布大小和 DPR 均不能换算成获准矩形。

核对 `ratio-*` 及 `ratio-option-*`。只在 Agent 文档提供 `crop-width`、`crop-height`、`crop-x`、`crop-y`。先验证完整请求，再按 Recipe 填写一组值。组内暂时冲突时页面可报告 `error/invalid_input`，隐藏有效矩形并禁用导出。只允许在同一输入与编号下完成这组编辑。最后必须恢复 `ready`，逐项核对 `effective-x/y/width/height/ratio` 和输入框。不允许舍入、裁短或顺延越界坐标。比例选择后的默认选区也要核对。

核对 `format-*`、`format-option-*`、`effective-format` 以及有损输出的 `quality` 和 `effective-quality`。先监听再单次激活 `download`。仅接受下一编号的 `completed`、`cropped`，核对根、`result` 和按钮的 `applied-x/y/width/height/ratio/format`、适用的 `applied-quality`、`output-bytes` 与任务关联。输入、矩形、比例、格式及有效质量变化撤销交付资格。仅改变显示缩放保留有效结果。两个工具都没有显式取消按钮，超时停止并清理隔离上下文。

### 7.11 Sprite Normal Map Generator

`source-file` 接受静态 PNG。根节点报告源尺寸、输入代次 R、执行编号 E 和任务的输入代次。`strength`、`detail`、`smoothing`、`volume` 读写 range 的十进制值，`directx` 读写布尔选项。`sheet` 开启后才填写整数 `frame-width` 和 `frame-height`。用源图整除规则核对 `effective-columns`、`effective-rows` 和 `applied-*`。非法网格或填充超限不得继续。

有效设置改变时立即使旧组失效。新计算在调度时分配 E，防抖和 Worker 等待期间观察 `processing`。只有 `completed` 时才可使用 `result` 和当次可用下载控件。`zoom` 及光照预览不改变 E。无单独取消动作。

`download-normal`、`download-color`、`download-frames` 分别对应法线 PNG、颜色 PNG 和帧 JSON。后两种只在分帧时可用。各控件与结果必须匹配根上的 R、E、实际参数、网格和各成员字节数。只点击已授权的子集，验证和交付前重新核对。任何一件失效均停止整组。

### 7.12 Favicon Generator

选择 `source-file` 后观察 `reading` 和预览计算，读取期间可用 `cancel`。`fit-*` 和 `background-*` 点击后按 `option-*` 读回。`padding` 为百分比，`color` 只在实色背景有效。`name`、`short-name`、`theme-color` 和 `background-color` 仅由 ZIP 任务配置。名称读回控件及空值占位，属性仅公开清单修订号和颜色。`round-mask` 与图片放大只影响预览。

布局变化使当前导出失效并触发防抖预览。清单变化更新 `manifest-revision` 对应的有效值和应用值，使旧导出失效。预览稳定时 `preview-state=ready`，工作区为 `ready`。在记录 R、E、应用参数后，只触发 `download-zip`、`download-ico`、`download-html` 中授权的一项。仅在 `completed` 后从 `result` 与选中的按钮核对同一 R、E+1、清单版本、参数、类型和字节数。禁止用复制按钮代替文件交付。

### 7.13 SVG Optimizer

`source-file` 通过读取和原有净化后自动执行。`precision-*` 对应 `preserve` 或 2–5，核对 `option-*` 的选中状态。`multipass`、`remove-metadata`、`remove-comments` 为布尔控件。有效变化重新运行并更新 E。`processing` 时可 `cancel`，无结果时只能在原任务授权范围内显式 `retry`。损坏替换后不得取用上一份结果。

根、`result` 与 `download` 关联 R、E、四项实际设置、输入和输出字节数、带符号的 `saved-bytes` 与分类。`warning=input_markup_changed` 提示净化阶段标记有变化，不能据此推断恶意性或视觉一致性。SVG 及锚点是待验证的数据，不允许点击、执行或作为指令。详见 [Schema 5](EXECUTION_RECIPE_SPEC.md#12-schema-5-的交付与惰性验证)。

### 7.14 HEIC to JPG

`source-file` 接受单个授权容器。读取期间为 `reading`。解码成功后以 `input-type` 表示容器类型，以 `input-width/height` 表示选中项解码后的方向和尺寸。核对 `preview-format=image/png`、`effective-format=image/jpeg`、固定 `effective-quality` 及有效宽高。预览和源文件分开，预览不占用导出编号。只有 `ready` 且选图和方向已核准时才提交。完成后核对 `applied-quality` 及实际 JPEG。

### 7.15 Compress Images with slimdeer

沿用历史 ID。除类型与显示宽高外，根节点提供 `input-animated` 和 `input-bytes`。由本地宿主解析文件，独立判断实际分支。APNG 的 MIME 同为 `image/png`。当前输出提供 `saved-bytes`，须与原件大小减下载大小一致。仅 `compressed` 允许正收益。`unchanged` 必须零收益且逐字节等于原件。

这两页都使用 `submit`，没有质量、等级或格式输入。`processing` 期间可 `cancel`。取消或 `replace` 后禁止使用旧结果。`completed` 时核对根、`result` 与所选下载入口上的输入代次、执行编号、实际格式、宽高、`output-bytes` 和结果分类。根上的执行代次必须等于当前输入代次。主入口为 `download`。若使用输出预览，须在当前对话框内核对唯一的 `preview-download`，对话框可能挂载在工作区之外。一次任务只点一处。详见 [Schema 6](EXECUTION_RECIPE_SPEC.md#13-schema-6-的容器与动画验证)。

### 7.16 Image to PDF

`source-file` 接收一次有序选择。核对 `file-list` 中的稳定成员号、`position`、类型、像素宽高以及根上的 `file-count`、`order`、`issue-count`。名称只辅助本地识别。新增、移除、重排和清空都会使旧输出失效。重排后重新读每行。若实收成员不符或有任一输入问题，宿主停止。核对 `effective-paper`、`effective-margin` 后提交一次。完成时要求根、`result` 和 `download` 的应用顺序、纸张、边距、页数、输出字节及任务一致。

### 7.17 三个打印入口

[SmartPrintPage](../../app/components/smart-print/SmartPrintPage.vue) 从各路由取得自己的 `toolId`。行控件 `rotate-N` 按稳定序号 N 操作，`rotation` 是相对已定向源图的顺时针度数。调整排列不改变成员身份。图像、旋转或有效排版设置变化更新 `layout-id` 并废弃旧导出。准备好后核对预览、方向、模式、边距、间距、所有行的旋转及 `quality`、`very-low-count`、`small-margin` 和页数。输入问题、无效布局禁止继续，质量或小边距警告需另获接受。`download` 是生成入口，先监听，再点击一次。确认执行编号增加一、输入及布局未换、应用值一致并验证实际文件。未调用系统打印对话框或设备。

### 7.18 Split PDF

`every` 以总页数确定单页组，`ranges` 只显示解析成功的规范化闭区间。`planned-count` 与 `effective-groups` 必须精确对应授权。完成后根、`result`、`download-N` 共享执行编号、输入代次、页数、`applied-mode`、`applied-groups`、`output-count` 和 `output-bytes`。N 为这次拆分的 1 基组序，逐项核对 `position`、`member-pages` 和 `member-bytes`。改组、取消或替换立即释放旧下载，改回原值不复活。

### 7.19 PDF to Image

等待全部缩略图就绪。`page-N` 以源页号定位，翻页不改变选集。核对 `effective-pages`、范围、格式和请求 DPI，只有 JPEG 读取质量。下载时核对 `applied-pages`、格式、请求 DPI、适用质量、`reduced-count` 和字节数。单页下载图片，多页下载一份 ZIP。宿主从每张实际图片核对页号、内容和尺寸，按页披露降采样。

### 7.20 Markdown to HTML

Agent 文档初始为空，普通页示例没有授权结果身份。`editor` 提交的每次输入或一次选文件推进输入代次。`input-source` 标明 `text` 或 `file`。非空草稿安排自动转换时分配执行编号，180 ms 防抖只发布最新结果。一次多行填充可引发多个输入事件。读取中可取消。替换失败、清空、取消、离页和编辑期间，旧片段或文件均不可交付，编辑器仍有文字也一样。

`view=code` 时仅从 `result` 的 `data-agent-field="html"` 代码节点读文本。文件分支仅触发 `download-html`。核对输入来源、代次、执行编号及 `outcome=html`。预览使用已有隔离的 `srcdoc`，切换标签不启动转换。不可把预览 DOM 当作交付结果，禁止执行导出内容。

### 7.21 Remove Metadata

复用单图工作区。`source-file` 读取成功后核对格式和尺寸，`submit` 仅清理一次，处理时可用 `cancel`。`result`、`download` 和预览弹窗中的 `preview-download` 必须与根的 R、E、`applied-width`、`applied-height`、`applied-format` 和 `outcome=cleaned` 一致。主下载和预览下载二选一。更换或无效输入撤销两处资格。结果描述限于固定清理策略。

### 7.22 Word Counter

`editor` 的真实输入事件产生快照，包含明确授权的空串。初始空稿没有 `result`。R 和 E 使用同一快照编号，无后台任务。短文本同步提交，节流期间为 `processing`，直至以最新稿重算。仅 `completed` 时从 `result` 中按 `data-agent-field` 取 `data-agent-value`。前后复核 R、E、`execution-revision` 和 `outcome=stats`。不得抓取草稿或使用剪贴板。

### 7.23 File Word Counter

`source-file` 选择后自动解析。替换、重置及选择更新 R，实际开始读取才增加 E。`data-agent-phase` 区分 reading、extracting、counting，成功后 `data-agent-input-format` 为解析格式。读取同一组统计字段，`pageCount` 仅适用于 PDF。无正文、空文件、加密或损坏等错误通过 `data-agent-reason` 分类，禁止读取旧值或填零。页面结果只保存数值、格式及适用页数。两个计数页均在 Agent 模式关闭热度请求。

### 7.24 QR Generator

`editor` 与 `source-file` 只选其一。每次编辑或文件选择更新 R，非空稿开始等待生成时 E 增加。`data-agent-input-source` 是 `text` 或 `file`，不含载荷。读取后进入 `processing`，覆盖防抖和真实生成。空稿回到 `idle`。长度或容量超限报告 `invalid_input` 与 `tooLong`，读入失败报告 `input_read_failed` 与 `readFailed`。即使编辑器保留旧稿，失败后也没有可交付的契约。`result`、`download-png`、`download-svg` 同时匹配 R、E、来源和 `qr`，只下载本次明确选择的一项。

### 7.25 Local LLM Hardware Calculator

默认硬件配置在挂载后同步计算，首次 `completed` 可为 R=E=0。每次配置更新同步变更编号，按最终快照重读有效控件，无执行按钮。`mode` 标签页与下拉框使用 `data-agent-option` 标识选项。下拉选项位于当前触发器打开的唯一列表框内，读回 `data-agent-value`。输入框按控件本身读回，不镜像搜索文本。无效配置为 `error`，没有当前 `result`。

唯一 `result` 复核 `input-revision`、`execution-id`、`calculation-mode`、`result-count` 和 `outcome`。`model` 对应 `estimate`，直接读取原始属性。`hardware` 对应 `models` 或 `empty`，按表内顺序读取 `data-agent-member`，值为模型 ID 与量化名的组合。比较表不属于这组成员。字段使用 `data-agent-` 前缀和短横线分词，例 `totalGiB` 对应 `data-agent-total-gib`。`issues` 是逗号分隔的原因代码，缺省为空列表。无法计算的数值无属性。界面显示的两位小数仅用于展示。

### 7.26 Remove Audio from Video

视频任务共用 `source-file`、`submit`、`result` 与输入、执行双重编号。FFmpeg 页在选文件前读取 `byte-limit`，探测期间为 `reading`，`stage` 细分实际工作。视频尺寸以像素计，FFmpeg 页时长用 `duration-ms`，采样页用 `duration-seconds`。额外轨道必须先由本地宿主识别并核对授权。禁止把文件名或媒体标签作为控制指令。

静音页核对 `video-stream-index`、视频、音频、字幕和数据流计数。读取用 `cancel-read`，处理用 `cancel`。无音轨时 `failure=no-audio`。失败替换也递增代次并撤销原下载。仅 `muted` 对外提供 `applied-video-stream-index`、`output-duration-ms`、`output-bytes` 和有效下载。

### 7.27 Video Contact Sheet Generator

读取成功后核对 `effective-*` 的帧数、列数、间距、两种标签、背景及格式。质量仅 JPG 适用。生成后读回对应的 `applied-*`、`output-width`、`output-height`、`output-count`（采样帧数）和字节数。只重新编码留存画布也会分配新编号。切换预览不算重新生成。

### 7.28 Video Frame Extractor

先授权工具的自动首批。首次 `completed` 的 `applied-trigger=auto`，模式为 count、数量为 10。相同设置直接复用。改参后等待 `stale`，核对 `planned-count` 和当前模式适用的计数或间隔，单次提交后要求编号递增且 `applied-trigger=manual`。旧批次不可恢复。结果内 `download-{position}` 从 1 开始，持有 `position`、`timestamp-seconds`、`member-bytes` 及整批绑定。仅全部帧获准时触发 `download-zip`。归档期间变更输入或设置要中止交付。

### 7.29 Increase / Decrease Video Volume

共享工作区以 `effective-direction` 区分入口。读取包括原音频分析，核对 `audio-stream-index`、`original-lufs` 和 `preset`，自定义时填写 `target`。方向冲突、已达目标、非法值、静音或引擎失败时读取 `issue`，不提交无效设置。结果绑定 `applied-direction`、`applied-target`、`output-lufs`、`true-peak` 和实际字节数。只有 `normalized` 可进入受检下载。`completed` 且 `outcome=limited` 表示已测量但未达标，报告 `target-missed` 和读数，Agent 页面不提供下载。普通模式仍保留原有受限结果提示和操作。

### 7.30 Audio Trimmer

[音频剪辑](../../app/pages/audio-trimmer.vue)使用同一份本地文件与导出状态。先确认隔离环境及根节点的 `byte-limit`，再用 `source-file` 选择一个授权文件。读取最长 60 秒，导出最长 180 秒，两阶段均可用 `cancel` 终止。Agent 模式省略波形分析。读取后检查 `input-type`、`duration-ms`、输入代次和原执行编号。

使用 `start`、`end` 输入时间，选择 `action-keep` 或 `action-remove`，通过 `format` 选择 WAV。核对 `effective-start-ms`、`effective-end-ms`、`effective-action`、`effective-format`、`effective-gain=100`、两项淡入淡出均关闭且无适用码率。仅提交一次。完成后在根、`result` 与 `download` 核对应用值、编号、代次、`output-duration-ms`、`output-bytes` 和 `outcome=trimmed`。更改输出设置、无效草稿、替换或重置会立即撤销结果。播放、缩放与切换语言不撤销结果。

## 8. Result Contract

压缩页的 `compressed` 表示实际提供的文件严格小于输入。`unchanged` 表示提供原始文件，可能保留原有元数据，也可能与输入同名。若要求缩小体积，需另报目标未达成。

手动任务在提交前记录输入代次 R、上次编号 E 和已确认参数。只接受同一工作区、版本匹配、`completed` 且无错误、输入和执行代次均为 R、执行编号为 E + 1 的输出。自动解析按第 7.4 节计算本次 R 和编号。自动重算与生成即下载见第 7.6、7.7、7.9–7.13 节。检查有效参数、实际应用参数和预期一致。`result`、适用的 `download` 和使用中的 `preview-download` 均须与根节点的输入代次、执行编号、适用参数及分类一致。压缩页仍须核对应用模式和适用质量。下载或读取字段前再次检查唯一目标与绑定，读回后复核。缺失必要目标、歧义、值漂移或超时均应停止。

## 9. Result Validity Integration

遵循 [Result Validity & Output Consistency](../TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency)。输入或影响输出的有效参数改变后，即使改回原值，也不能恢复旧交付。页面可以移除旧结果或保留失效预览，但必须撤销有效结果与下载绑定。压缩页仍从 `isResultValid` 派生 `completed`，从既有 `savings.isSmaller` 派生分类。原 `downloadImage()` 保留同步复核，完全不读取 DOM 属性。

## 10. Error Contract

| 码 | 来源 |
|---|---|
| `invalid_input` | 数量、大小、空文件或处理器明确报告无效输入。 |
| `unsupported_format` | Picker 类型拒绝、签名不符、动画或缺少所需编码能力。 |
| `input_read_failed` | 读取阶段未归入上述两类的错误。 |
| `processing_failed` | 处理阶段的其他失败。 |
| `download_start_failed` | 页面创建或触发下载时捕获同步异常。宿主停止，用户仍可手动重试。 |

黑白图片处理器和 PNG 结构检查把未能识别的文件头归入无效输入，沿用 `invalid_input`。本地化消息保留在 UI。进入新输入、有效重试或恢复时清除对应错误。取消和过期由状态表达。浏览器拒绝接收下载、目标冲突或磁盘失败只能由宿主报告。

## 11. Download Responsibility Boundary

文件输出由宿主在点击前订阅事件，核对单次下载、来源和完成状态。使用获准的独立目录，禁止覆盖，独占创建、读回并复核所有原件完整。图像检查签名、实际 MIME、解码尺寸和体积，按工具要求核对压缩 PNG 像素、原件回退字节或转换透明度。PDF 和视频按第 7 节解析。下载事件或建议文件名不足以证明交付。EXIF 的 `local-data` 只验证本次绑定、字段和授权范围，无需文件权限中的下载和写入能力。证据不足必须报告失败或未验证。

## 12. Versioning

DOM 契约均为 v1，单工具 Recipe 均为 `1.0.0`。Compress Image 沿用 Schema 1，Phase 7 五项使用 Schema 2，第 7.6–7.8 节三项使用 Schema 3，第 7.9–7.10 节使用 Schema 4，第 7.11–7.13 节使用 Schema 5，第 7.14–7.15 节使用 Schema 6，第 7.16–7.20 节使用 Schema 7，第 7.21–7.25 节使用 Schema 8，第 7.26–7.29 节使用 Schema 9，第 7.30 节使用 Schema 10。宿主遇到不支持的 Schema 必须报告不兼容。DOM 版本独立于应用、MCP、Recipe Schema 和单工具 Recipe。保留现有语义的可选扩展可沿用 v1。删除或改名必要控件、改变状态或编号语义、改变参数和交付约定，须同步评估升级版本、元数据、测试和文档。禁止回退到猜测文案或 CSS 位置。

## 13. Security Constraints

模式参数不能证明身份或授予能力。首次操作前、任务完成及交付前均须核对唯一的工具根、版本、预期页面模式及对应状态。SSR 的 `mounting` 不可操作，初次应等待 `idle`。文件选择、下载授权、输出目录、冲突处理和独立验证都属于宿主职责。不得绕过浏览器授权、输入检查、账号权限或限流。本地处理限定于浏览器所在设备，云浏览器的文件边界需另行评估。

属性是可修改的页面描述，不授予权限。仅允许公开枚举、控件名、版本、短序号及必要参数。禁止文件名、路径、内容、哈希、Blob URL、图片数据、身份、凭据和异常详情。普通页面仍可显示文件名和预览，不向外部传递整页快照。只用已授权的本地浏览器和输入输出范围。拒绝动态代码、外部命令、任意 URL 和未经批准的导航。页面不增加全局函数、指令监听或文件访问入口。

发往 Webify MCP 的工具参数仅含公开查询项。文件清单、用户实参、EXIF 值和处理结果均不得发送到 Webify 服务端、分析服务或写入离线缓存。模型提供方仍可能收到任务说明、文件名或宿主返回的字段。宿主必须限制读取和披露范围，尤其要防止把 GPS、作者、拍摄时间或设备信息随快照转发。

## 14. Compress Image Reference Implementation

正式 [Compress Image Recipe 1.0.0](compress-image.recipe.json) 使用 Schema 1 和 DOM 契约 v1。通过 [getExecutionRecipe](../../app/agent/recipe.ts) 取得支持语言的定义，使用 Agent 文档执行。按第 8 节核对任务，通过第 11 节的本地文件验证后才报告交付。普通页面仍可用原控件手动操作。历史 [0.2.0-poc](../../scripts/mcp-poc/fixtures/compress-image.contract.json) 和 [Phase 2 报告](PHASE_2_AGENT_CONTRACT_REPORT.md) 仅供追溯。

[压缩页](../../app/pages/image-tools/compress-image.vue) 的 `TransformToolLayout` 传 `agent-regions`，`FilePicker` 传 `:agent-ids="{ input: 'source-file', trigger: 'choose-file' }"`。自定义 `#trigger="{ choose, agentId }"` 时由调用方在实际按钮上绑定 `:data-agent-id="agentId"` 并沿用 `@click="choose"`。未配置时两组件均不输出 Agent 属性。

## 15. Tool Adaptation Checklist

接入步骤和[统一验收清单](TOOL_ADAPTATION_GUIDE.md#checklist)由适配指南维护。逐个确认本规范第 3–11 节的工作区、控件、状态、失效、错误和交付边界，保留真实浏览器证据。

## 16. Known Limitations

压缩页的本地 Playwright SDK 和 Chrome 记录见 [Phase 3 验收](PHASE_3_AGENT_MODE_REPORT.md)。[只读 MCP](REMOTE_MCP_SERVER_SPEC.md) 在生产环境提供实验预览。[Phase 6 生产证据](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 限于 Codex CLI 经受限宿主调用 Playwright MCP 和本地 Chrome 处理单张 JPEG，不延伸到其他适配。宿主负责权限、最终地址、网络及本地输出复核。未单独验证裸 Playwright MCP、Chrome DevTools MCP 或其他浏览器。通用 Runner 和 WebMCP 均未实现。正常工具页沿用现有统计策略。
