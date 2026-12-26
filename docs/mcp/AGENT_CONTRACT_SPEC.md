# Webify Agent Contract v1

## 1. Scope

契约描述工具工作区内已有的操作和可观察状态。Phase 7 本地代码包含六项适配，生产实验预览仍仅开放 Compress Image。下表记录实现范围。实际可发现性按环境和[适配注册表](../../app/agent/registry.ts)判断，验收状态单独记录。

| 工具页面 | 路径（省略语言前缀） | 触发方式 | `outcome` |
|---|---|---|---|
| [compress-image](../../app/pages/image-tools/compress-image.vue) | `/image-tools/compress-image` | 单图手动提交 | `compressed` 或 `unchanged` |
| [resize-image](../../app/pages/image-tools/resize-image.vue) | `/image-tools/resize-image` | 联动尺寸确认后提交 | `resized` |
| [convert-image](../../app/pages/image-tools/convert-image.vue) | `/image-tools/convert-image` | 确认目标格式后提交 | `converted` |
| [merge-pdf](../../app/pages/document-tools/merge-pdf.vue) | `/document-tools/merge-pdf` | 核对多文件顺序后提交 | `merged` |
| [exif-viewer](../../app/pages/metadata-tools/exif-viewer.vue) | `/metadata-tools/exif-viewer` | 选图后自动解析 | `metadata` 或 `no_metadata` |
| [video-trimmer](../../app/pages/video-trimmer.vue) | `/video-trimmer` | 确认时间范围后提交 | `trimmed` |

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
| `result`、`download` | 当前有效输出的文件行和主下载按钮。 |
| `preview-download` | 仅在输出弹窗内，按当前文档打开的 dialog 定位。弹窗通过 Portal 渲染在工作区外，必须匹配根节点的结果绑定。 |

## 4. Tool State Semantics

| `state` | 含义与宿主行为 |
|---|---|
| `mounting` | SSR 和客户端挂载前。等待，不能选择文件。 |
| `idle` | 挂载完成，等待输入。 |
| `reading` | 验证或解码输入。等待同一输入的确认。 |
| `ready` | 输入已验证，可设置参数和提交。 |
| `processing` | 任务已接受。允许在轮询间隔内直接完成。 |
| `completed` | 页面已有本轮有效输出。先核对第 8 节的绑定。 |
| `stale` | 历史结果已失效。停止交付，需要新提交。 |
| `cancelled` | 任务被取消。保留编号，不自动重试。 |
| `error` | 页面报告失败。读取错误码，停止本轮自动操作。 |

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

## 8. Result Contract

压缩页的 `compressed` 表示实际提供的文件严格小于输入。`unchanged` 表示提供原始文件，可能保留原有元数据，也可能与输入同名。若要求缩小体积，需另报目标未达成。

手动任务在提交前记录输入代次 R、上次编号 E 和已确认参数。只接受同一工作区、版本匹配、`completed` 且无错误、输入和执行代次均为 R、执行编号为 E + 1 的输出。自动解析按第 7.4 节计算本次 R 和编号。检查有效参数、实际应用参数和预期一致。`result`、适用的 `download` 和使用中的 `preview-download` 均须与根节点的输入代次、执行编号、适用参数及分类一致。压缩页仍须核对应用模式和适用质量。下载或读取字段前再次检查唯一目标与绑定，读回后复核。缺失必要目标、歧义、值漂移或超时均应停止。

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

本地化消息保留在 UI。进入新输入、有效重试或恢复时清除对应错误。取消和过期由状态表达。浏览器拒绝接收下载、目标冲突或磁盘失败只能由宿主报告。

## 11. Download Responsibility Boundary

文件输出由宿主在点击前订阅事件，核对单次下载、来源和完成状态。使用获准的独立目录，禁止覆盖，独占创建、读回并复核所有原件完整。图像检查签名、实际 MIME、解码尺寸和体积，按工具要求核对压缩 PNG 像素、原件回退字节或转换透明度。PDF 和视频按第 7 节解析。下载事件或建议文件名不足以证明交付。EXIF 的 `local-data` 只验证本次绑定、字段和授权范围，无需文件权限中的下载和写入能力。证据不足必须报告失败或未验证。

## 12. Versioning

DOM 契约均为 v1，单工具 Recipe 均为 `1.0.0`。Compress Image 沿用 Schema 1，新增五项使用 Schema 2。只支持 Schema 1 的宿主遇到 Schema 2 必须报告不兼容。DOM 版本独立于应用、MCP、Recipe Schema 和单工具 Recipe。保留现有语义的可选扩展可沿用 v1。删除或改名必要控件、改变状态或编号语义、改变参数和交付约定，须同步评估升级版本、元数据、测试和文档。禁止回退到猜测文案或 CSS 位置。

## 13. Security Constraints

模式参数不能证明身份或授予能力。首次操作前、任务完成及交付前均须核对唯一的工具根、版本、预期页面模式及对应状态。SSR 的 `mounting` 不可操作，初次应等待 `idle`。文件选择、下载授权、输出目录、冲突处理和独立验证都属于宿主职责。不得绕过浏览器授权、输入检查、账号权限或限流。本地处理限定于浏览器所在设备，云浏览器的文件边界需另行评估。

属性是可修改的页面描述，不授予权限。仅允许公开枚举、控件名、版本、短序号及必要参数。禁止文件名、路径、内容、哈希、Blob URL、图片数据、身份、凭据和异常详情。普通页面仍可显示文件名和预览，不向外部传递整页快照。只用已授权的本地浏览器和输入输出范围。拒绝动态代码、外部命令、任意 URL 和未经批准的导航。页面不增加全局函数、指令监听或文件访问入口。

发往 Webify MCP 的工具参数仅含公开查询项。文件清单、用户实参、EXIF 值和处理结果均不得发送到 Webify 服务端、分析服务或写入离线缓存。模型提供方仍可能收到任务说明、文件名或宿主返回的字段。宿主必须限制读取和披露范围，尤其要防止把 GPS、作者、拍摄时间或设备信息随快照转发。

## 14. Compress Image Reference Implementation

正式 [Compress Image Recipe 1.0.0](compress-image.recipe.json) 使用 Schema 1 和 DOM 契约 v1。通过 [getExecutionRecipe](../../app/agent/recipe.ts) 取得支持语言的定义，使用 Agent 文档执行。按第 8 节核对任务，通过第 11 节的本地文件验证后才报告交付。普通页面仍可用原控件手动操作。历史 [0.2.0-poc](../../scripts/mcp-poc/fixtures/compress-image.contract.json) 和 [Phase 2 报告](PHASE_2_AGENT_CONTRACT_REPORT.md) 仅供追溯。

[压缩页](../../app/pages/image-tools/compress-image.vue) 的 `TransformToolLayout` 传 `agent-regions`，`FilePicker` 传 `:agent-ids="{ input: 'source-file', trigger: 'choose-file' }"`。自定义 `#trigger="{ choose, agentId }"` 时由调用方在实际按钮上绑定 `:data-agent-id="agentId"` 并沿用 `@click="choose"`。未配置时两组件均不输出 Agent 属性。

## 15. Tool Adaptation Checklist

- [ ] 复用 `ToolId`、实际路由与业务参数约束，记录必要的宿主能力和已验证组合。
- [ ] 选定唯一工作区，在 SSR 和挂载前禁止报告可用，核对控件与 Portal 作用域。
- [ ] 复用实际任务与有效性判断，覆盖重复提交、替换、重选、改回、取消、失败和迟到回调。
- [ ] 逐个确认交付入口、参数快照、分类、错误恢复和宿主验证，不向 DOM 写入敏感值。
- [ ] 复跑非 Agent 调用方、语言视口、真实文件校验和未知版本停止测试，核对 SEO、UI 和隐私边界。

## 16. Known Limitations

压缩页的本地 Playwright SDK 和 Chrome 记录见 [Phase 3 验收](PHASE_3_AGENT_MODE_REPORT.md)。[只读 MCP](REMOTE_MCP_SERVER_SPEC.md) 在生产环境提供实验预览。[Phase 6 生产证据](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 限于 Codex CLI 经受限宿主调用 Playwright MCP 和本地 Chrome 处理单张 JPEG，不延伸到五项新增适配。宿主负责权限、最终地址、网络及本地输出复核。未单独验证裸 Playwright MCP、Chrome DevTools MCP 或其他浏览器。通用 Runner 和 WebMCP 均未实现。正常工具页沿用现有统计策略。
