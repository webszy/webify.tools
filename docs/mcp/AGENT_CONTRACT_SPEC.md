# Webify Agent Contract v1

## 1. Scope

契约描述工具工作区内已有的操作和可观察状态。首个参考实现是 `compress-image`。接入以单工具为单位，站点可访问、可索引、本地处理或采用公共组件，都不能证明已支持契约。

## 2. Architecture Boundary

| 所有者 | 责任 |
|---|---|
| [工具注册表](../../app/data/tools.ts) | `ToolId`、基础路径、发布状态和站点属性。通过语言路由函数解析路径。 |
| 工具页面 | 校验、规范化、显式提交、任务快照、取消、结果有效性、资源释放和交付保护。 |
| 公共组件 | 只转发可选控件标识和区域标识。视觉状态仍由页面单独传入。 |
| [契约类型](../../app/agent/contract.ts)和[单工具元数据](../../app/agent/tools/compress-image.ts) | 约定版本、状态、能力要求和验证边界。元数据只供内部使用，不从首页或注册表导入。 |
| 已授权的本地宿主 | 控制浏览器、限制来源、绑定文件、验证能力和交付。 |

页面对正常用户和本地自动化使用同一组控件、处理器和结果。契约不调用浏览器驱动、MCP SDK、模型或远程服务。页面不接受外部执行指令。

## 3. DOM Attribute Specification

在指定页面文档内查找唯一的 `[data-agent-tool='compress-image']`。根节点是工作区，排除面包屑、H1、说明和站点导航。以下表格省略统一前缀 `data-agent-`。可选属性不适用时移除，读取时区分缺失和数字 `0`。

| 属性 | 位置与含义 |
|---|---|
| `tool`、`version` | 根节点必填，注册表 ID 和契约版本字符串 `1`。 |
| `state`、`error` | 根节点的业务状态和可选机器错误码。 |
| `input-revision` | 根节点必填。有效结果区和下载控件使用产出快照中的代次。 |
| `execution-id` | 根节点必填，最近一次接受的提交编号。有效结果区和下载控件取产出编号。 |
| `execution-revision` | 根节点，提交时锁定的输入代次。尚未执行时缺失。 |
| `input-type` | 验证成功后根节点上的 MIME 枚举。 |
| `effective-mode`、`effective-quality` | 根节点上当前输入的有效模式和适用时的质量。 |
| `applied-mode`、`applied-quality` | 根节点上属于当前输入的最近任务参数。有效结果和下载控件从产出快照取值。 |
| `outcome` | 根节点、有效结果和下载控件上相同的输出分类。 |
| `id` | 标识真实区域或控件。在声明的作用域内至多一个，缺少必要目标时停止。 |

参考工具的默认作用域为工作区。文件选择后，原生输入随 FilePicker 卸载。替换后重新解析定位器。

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

编号只在当前页面实例内有意义，从 `0` 开始。压缩页每次 `reset()` 递增一次，选取、无效替换和同文件重选都先重置。`replace` 清空与再次选取是两个动作，各加一。取消、提交、参数编辑和纯语言切换不改变输入编号。内部 `File` 身份、`generation` 和中止信号仍负责异步安全。宿主必须在离页、重载或工作区被替换后丢弃旧关联。

## 6. Execution Identity

`execution-id=0` 表示尚无提交。每次通过 `compress()` 的入口检查后加一，同时固定 `execution-revision` 和有效参数。处理中重复提交、读取、重置和取消不会分配新编号。最近编号在同一页面保留，若 `execution-revision` 与 `input-revision` 不同，旧参数不再展示。重做即使参数不变也会产生新编号。编号只用于关联，不能用来恢复或调用任务。

## 7. Parameter Contract

实际约束见[业务常量](../../app/processing/image-compression/constraints.ts)。单个非空静态 JPEG、WebP 或 PNG，仍须通过选择器、文件签名、动画检查和浏览器解码。页面未设置统一字节或像素上限，宿主要自限资源。

- 数字框的原生 `value` 是编辑中的草稿。整数 40–100 即时生效，默认 82，步长 1。失焦或 Enter 时舍入、限制范围，空值恢复已有值。提交前核对数字框、滑块和 `effective-quality`。
- JPEG/WebP 使用 `quality` 模式，`applied-quality` 是提交时使用的 UI 整数。编码器内部按原逻辑换算到 0–1。
- PNG 使用 `lossless`，不传质量，不展示质量属性和控件。`applied-mode` 在接受任务后出现。
- 改参后 `effective-quality` 可以与 `applied-quality` 不同。两者重新相等也不能证明结果有效。

## 8. Result Contract

`compressed` 表示实际提供的文件严格小于输入。`unchanged` 表示提供原始文件，可能保留原有元数据，也可能与输入同名。若要求缩小体积，需另报目标未达成。

一次提交前记录输入代次 R、上次编号 E 和已确认参数。只接受同一工作区、版本匹配、`completed` 且无错误、输入和执行代次均为 R、执行编号为 E + 1 的输出。检查有效参数、实际应用参数和预期一致。`result`、`download` 和使用中的 `preview-download` 均须与根节点的输入代次、执行编号、应用模式、适用质量及分类一致。下载前再读一次，并确认唯一目标已启用。缺失、歧义、值漂移或超时均应停止。

## 9. Result Validity Integration

遵循 [Result Validity & Output Consistency](../TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency)。`isResultValid` 是当前输出有效性的唯一判断。契约从中派生 `completed`，从既有 `savings.isSmaller` 派生分类。历史预览保留原操作体验，移除有效结果与下载标识和绑定。原 `downloadImage()` 保留同步复核，完全不读取 DOM 属性。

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

页面只证明结果可供下载。宿主在点击前订阅事件，核对单次下载、来源和完成状态。使用已授权的独立目录，禁止覆盖。检查签名、可解码尺寸、实际体积、PNG 像素或原件回退字节，独占创建、读回并检查原件仍在。收到事件或出现建议文件名均不足以证明交付。证据不足必须报告失败或未验证。

## 12. Versioning

DOM 版本独立于应用、MCP、Recipe Schema 和单工具 Recipe。保留现有语义的可选扩展可沿用 v1。删除或改名必要控件、改变状态或编号语义、改变参数和交付约定，须同步评估升级版本、元数据、测试和文档。宿主只执行明确支持的版本。禁止回退到猜测文案或 CSS 位置。

## 13. Security Constraints

属性是可修改的页面描述，不授予权限。仅允许公开枚举、控件名、版本、短序号及必要参数。禁止文件名、路径、内容、哈希、Blob URL、图片数据、身份、凭据和异常详情。普通页面仍可显示文件名和预览，不向外部传递整页快照。只用已授权的本地浏览器和输入输出范围。拒绝动态代码、外部命令、任意 URL 和未经批准的导航。页面不增加全局函数、指令监听或文件访问入口。

## 14. Compress Image Reference Implementation

见[压缩页](../../app/pages/image-tools/compress-image.vue)、[本地 Fixture](../../scripts/mcp-poc/fixtures/compress-image.contract.json)和[实测报告](PHASE_2_AGENT_CONTRACT_REPORT.md)。`TransformToolLayout` 传 `agent-regions`，`FilePicker` 传 `:agent-ids="{ input: 'source-file', trigger: 'choose-file' }"`。自定义 `#trigger="{ choose, agentId }"` 时由调用方在实际按钮上绑定 `:data-agent-id="agentId"` 并沿用 `@click="choose"`。未配置时两组件均不输出 Agent 属性。

## 15. Tool Adaptation Checklist

- [ ] 复用 `ToolId`、实际路由与业务参数约束，记录必要的宿主能力和已验证组合。
- [ ] 选定唯一工作区，在 SSR 和挂载前禁止报告可用，核对控件与 Portal 作用域。
- [ ] 复用实际任务与有效性判断，覆盖重复提交、替换、重选、改回、取消、失败和迟到回调。
- [ ] 逐个确认交付入口、参数快照、分类、错误恢复和宿主验证，不向 DOM 写入敏感值。
- [ ] 复跑非 Agent 调用方、语言视口、真实文件校验和未知版本停止测试，核对 SEO、UI 和隐私边界。

## 16. Known Limitations

目前仅验证单图、独立的本地 Playwright SDK 和 Google Chrome。未验证 Playwright MCP、Chrome DevTools MCP 或其他浏览器。Remote MCP、生产 Agent Mode、通用 Runner 和 WebMCP 均未实现。正常工具页沿用现有统计策略。测试环境的隔离措施不能视为线上保障。
