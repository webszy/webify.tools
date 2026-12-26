# Webify Execution Recipe · Schema 1 与 2

**Discover remotely. Execute locally.** 生产实验预览只提供 Compress Image。Phase 7 在本地为另五个工具增加 Schema 2 定义。项目内的纯查询不需要文件、浏览器、网络、数据库或登录。[Remote MCP Server](REMOTE_MCP_SERVER_SPEC.md) 复用这项查询，并按环境与验收状态筛选可发现的工具。

[完整 JSON 示例](compress-image.recipe.json) · [类型、定义和校验器](../../app/agent/recipe.ts) · [Agent Contract v1](AGENT_CONTRACT_SPEC.md) · [单图验收](PHASE_4_EXECUTION_RECIPE_REPORT.md) · [六工具验收](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md)

## 1. 谁负责什么

| 层 | 职责 |
| --- | --- |
| 工具页面 | 校验文件、执行已有处理逻辑、维护业务状态、使旧结果失效、提供下载或可按字段读取的结果。 |
| Execution Recipe | 以 JSON 描述一条经审查的有限流程、适用条件与交付要求。不包含用户实参、凭据、命令或回调。 |
| 已授权本地宿主 | 独立验证定义，取得浏览器、文件与目标目录或指定字段的授权，控制网络、时限和磁盘，操作原有控件并核验输出。[压缩适配器](../../scripts/mcp-poc/recipe-host.mjs)与[多工具测试](../../scripts/mcp-poc/multi-tool.e2e.mjs)只接收本地实验室生成的合成样本。 |

## 2. 查询及版本

```ts
import { getExecutionRecipe, validateExecutionRecipe } from './app/agent/recipe'

const found = getExecutionRecipe('compress-image', 'en')
if (found.ok) {
  const json = JSON.stringify(found.recipe)
  const checked = validateExecutionRecipe(JSON.parse(json))
  // checked.ok 之后仍需独立校验宿主能力、授权及当前页面。
}
```

两个接口返回判别联合 `{ ok: true, recipe }` 或 `{ ok: false, error }`。[站点工具](../../app/data/tools.ts)须为可用的本地处理工具，并在 [Agent 注册表](../../app/agent/registry.ts)中显式启用。禁止从 ready、分类、URL 或文件存在推导。进程内查询可读 `implemented` 候选以便验收。MCP 列举和查询使用相同的可见性规则，本地可开放 `locally_verified`，生产仅开放 `production_verified`。`disabled`、未适配及当前环境未开放的 ID 不可经 MCP 获取。进程内 Lookup 遇到未知工具返回 `unsupported_tool`，未知语言返回 `unsupported_locale`。MCP 另以 `unknown_tool` 区分未注册的站点工具。查询只接受工具 ID 与语言，不把用户实参、文件路径或执行数据作为发现参数。

`schemaVersion` 决定宿主能理解的数据类型和动作，`recipeVersion` 固定单工具的步骤、约束和交付策略，`contractVersion` 对应页面稳定属性。三者独立、精确匹配。Compress Image 保留 `"1"`、`"1.0.0"`、`"1"` 和原 JSON。其余五项使用 `"2"`、`"1.0.0"`、`"1"`。历史 `0.2.0-poc` 仅保留为对照。

宿主调用 `validateExecutionRecipe(value, supportedSchemas)` 时传入自己实际支持的版本列表。仓库校验器默认识别 `['1', '2']`。仅实现 Schema 1 的宿主应传 `['1']`，收到 Schema 2 时在导航和选文件前返回 `unsupported_schema_version`。声明的 Schema 与注册工具不匹配时同样停止。禁止改写版本、忽略新动作或用其他工具代办。即使版本可识别，仍须逐项具备该工具的宿主能力。

## 3. 封闭结构

本版每个工具版本只有一条允许的序列。TypeScript 类型 `ExecutionRecipe`、`RecipeStep` 和 `RecipeAction` 来自同一份定义。运行时按语言和已批准的工具生成预期结构，逐字段检查完整 JSON 值。对象键顺序无关，数组的元素、长度和次序固定。不接受缺失或多余键、类型转换、非数据属性、稀疏数组、自定义原型、循环或替代流程。校验通过后返回全新的标准数据，避免保留调用方引用或暴露元数据引用。只向校验器传递解析后的 JSON 数据，不加载可执行模块。

以下字段表和第 4–6 节保留 Schema 1 的 Compress Image 流程。Schema 2 复用顶层结构、授权和停止原则，第 9 节列出每个工具的不同约束。

| 必填字段 | 约束 |
| --- | --- |
| `schemaVersion`、`recipeVersion`、`contractVersion` | 上述三个版本，分别控制数据解释、操作策略和页面状态语义。 |
| `toolId`、`executionMode` | `compress-image`、`local-browser`。 |
| `page` | `path` 是 `buildLocalePath(locale, tool.url)` 生成的规范相对路径，`locale` 必须属于 `locales`，`mode` 固定为 `agent`。 |
| `requiredCapabilities` | 取自[工具元数据](../../app/agent/tools/compress-image.ts)的全部九项必需能力。 |
| `inputs.file` | `authorizedLocalFile`，一个非空静态图片。只描述输入槽位与 MIME 范围。 |
| `parameters` | `quality` 和 `lossless` 的定义。实参只在本地绑定。 |
| `steps` | 下表 12 项，每个动作只接受 [JSON 示例](compress-image.recipe.json)中对应位置的字段和取值。 |
| `output` | 一份同格式、同尺寸文件。仅 `compressed` 或 `unchanged`，禁止覆盖。 |
| `stopOn`、`onStop` | 必须保留所有停止码以及取消、清理、关闭、零重试和禁止交付策略。 |

所有目标都是有限控件 ID，按工作区内的 `data-agent-id` 匹配，没有任意 CSS 入口。`require`、`remember`、`readBack`、`absent`、`matchRoot` 均为固定检查项，宿主必须完整实施。Schema 1 的唯一分支是 `whenMime` 对已核实 MIME 的成员检查。禁止引用远程 Schema、代码、表达式、模板、URL、文件目标或下一步索引。即使某个修改单独看类型正确，调换顺序、改变超时或删除一项安全检查也会使整个版本无效。

## 4. 输入、页面与宿主授权

- 规范地址示例为 `https://webify.tools/en/image-tools/compress-image?mode=agent`。当前语言为 en、zh-cn、zh-tw、ja、es。Origin 由宿主独立批准，不能从 Recipe、文件或用户文本读取。测试只允许配置中的 IPv4 回环 Origin。拒绝重定向、意外文档、弹窗与未经批准的请求。
- 本地能力为 `isolatedLocalBrowser`、`restrictedNetwork`、`authorizedFileSelection`、`domAttributes`、`formControls`、`downloadEvents`、`exclusiveLocalSave`、`fileReadBack`、`imageDecode`。逐项与宿主核对，缺少一项即停止。能力声明和 URL 参数均不授予权限。
- 文件仅在本地通过浏览器 input 绑定。名称、路径、字节、Base64、哈希、Blob URL 和句柄均不进入定义。宿主限制单个文件并核实来源，页面验证签名、动画和解码。确认 `input-type` 与宿主预期一致，禁止只凭后缀决定分支。
- [业务常量](../../app/processing/image-compression/constraints.ts)决定格式与质量。JPEG、WebP 的 Quality 为整数 40–100，步长 1，省略时验证默认 82。`resolveQuality` 拒绝字符串、空值、小数和越界值。PNG 固定无损，显式设置 Quality 返回 `quality_not_applicable`。
- 工具没有统一字节或像素上限。本地实验室独立限制输入和输出各 2 MiB、1,048,576 像素及单任务 120 秒，预留原件回退空间。实际可用磁盘不足也停止。单步骤受各自时限与剩余任务预算共同约束。部署到其他宿主时须重新审定预算。

## 5. 有限动作与状态

宿主遍历 `steps`，按动作分派到固定 SDK 函数。仅 06 与 07 互斥，正常执行 11 项。所有状态读取遵从[契约第 3–11 节](AGENT_CONTRACT_SPEC.md#3-dom-attribute-specification)。

| 序号 | Action | 执行与通过条件 |
| --- | --- | --- |
| 01 | `check_permissions` | 在打开工具前检查授权、能力、预算、原件和独立可写目录，预检实参。 |
| 02 | `navigate` | 使用新隔离上下文，45 秒内打开规范 URL，验证最终地址和 SSR 根节点。 |
| 03 | `wait_for` | 30 秒内从 mounting 到 idle。唯一工具根、版本 1、模式 agent、无旧结果。绑定文档、根节点、初始输入代次 R 和执行编号 E。 |
| 04 | `select_files` | 只向唯一 `source-file` 绑定已授权的一个文件。 |
| 05 | `wait_for` | 40 秒内 ready，输入代次 R+1，执行编号仍为 E，MIME 一致，无错误和旧结果。 |
| 06 | `set_parameter` | JPEG/WebP 有显式值时填入 `quality` 并 blur，否则保持默认。读回数字框、`quality-slider` 和 `effective-quality`，三者必须一致。 |
| 07 | `verify` | PNG 检查 `lossless` 和 `effective-mode`，两个质量控件及有效、已用质量属性均须缺失。 |
| 08 | `click` | 重读输入代次、执行编号、状态和参数。唯一且可用的 `submit` 只点击一次。 |
| 09 | `wait_for` | 90 秒内 completed，允许未观察到 processing。输入代次与执行代次均 R+1，执行编号 E+1。核对 effective、applied、outcome 和错误。 |
| 10 | `verify` | 唯一 `result`、`download` 必须与当前根的输入代次、执行编号、应用模式、适用质量及分类一致。 |
| 11 | `download` | 再次检查当前绑定，先监听再点击。下载事件等待和接收完成分别受 30 秒限制。全程只允许一个对应事件。 |
| 12 | `verify_file` | 等待真实完成、校验候选、独占写入、磁盘读回并复查原件和任务关联。 |

每次等待都要识别 error、cancelled 和 stale。离页、刷新、切换语言或工作区替换会终止旧任务。不能依赖文案、坐标、猜测选择器或重复点击恢复。

## 6. 本地交付与停止

宿主检查实际文件非空、签名一致、可解码且尺寸不变。PNG 逐像素比对。`compressed` 必须严格小于输入，`unchanged` 必须与原件逐字节相同。如果用户要求必须变小，后者的缩小目标未达成。按钮、建议文件名和 Blob URL 都不能证明交付成功。

[ExecutionResult](../../app/agent/recipe.ts) 是宿主本地回执。共同字段为 `toolId`、`recipeVersion`、`status`、`outcome`、`outputCount`、`inputSize`、`outputSize`、`format`、`dimensions`、`verified`、`errorCode`、`pageError`。大小为字节，格式为 MIME，尺寸为像素宽高。`delivered` 仅在独占创建并读回一致、原件完整后成立，数量 1，验证为真。`stopped` 数量 0，验证为假，输出信息为 null，未知输入大小保留 null。路径只留在本地授权目录管理逻辑。

| 停止类别 | 宿主码 |
| --- | --- |
| 审查和版本 | `invalid_recipe`、`unsupported_schema_version`、`unsupported_recipe_version`、`unsupported_tool`、`unsupported_locale` |
| 权限和预算 | `permission_denied`、`missing_host_capability`、`resource_limit`、`timeout` |
| 页面和网络 | `contract_version_mismatch`、`agent_mode_mismatch`、`unexpected_navigation`、`unexpected_network_request`、`ambiguous_target` |
| 输入和执行 | `invalid_input`、`parameter_mismatch`、`quality_not_applicable`、`input_revision_changed`、`execution_mismatch`、`stale_result`、`cancelled`、`processing_failed` |
| 下载与读回 | `download_failed`、`output_collision`、`output_verification_failed` |

`pageError` 保留页面的 [v1 错误码](AGENT_CONTRACT_SPEC.md#10-error-contract)，宿主错误单列。停止时不执行后续步骤。在页面仍可信且任务处理中尝试取消，关闭本次上下文，清理临时文件，禁止覆盖、交付未验证结果、重试提交、替换工具或浏览器。测试端故障注入和诊断代码不属于 Action 集合。

## 7. 验证与维护

- 按[工具适配指南](TOOL_ADAPTATION_GUIDE.md)选择模式。仅在步骤语义与时限完全一致时复用[有限步骤](../../app/agent/steps.ts)。`pnpm test:mcp` 同时审查可信定义、页面控件、业务常量、示例和按环境投影的 MCP 查询。静态检查不能证明控件在实际运行状态可用。
- `pnpm test:recipe` 验证查询、版本、元数据、安全反例和完整 JSON 示例。更新 Compress Image 版本时，从 `getExecutionRecipe('compress-image', 'en')` 成功结果的 `recipe` 生成 `JSON.stringify(recipe, null, 2)` 加换行，再执行一致性测试。
- `pnpm test:mcp:multi --candidate` 在本地对尚未开放的工具走进程内 Lookup、JSON 序列化与严格校验，然后执行浏览器步骤。候选测试不证明 MCP 已开放。经审查登记后，`pnpm test:mcp:multi` 通过本地 Worker 的 MCP 查询定义，与进程内 Lookup 对比后再校验执行。可在命令末尾传入工具 ID 限定复验范围。这些是 Playwright SDK 测试，真实 Agent 兼容性须以独立会话判定。
- 本地先按仓库流程构建，`pnpm test:recipe:browser` 使用本地生产构建、隔离 Worker、临时 D1、Google Chrome 和 Playwright SDK。只验证合成输入。这组本地测试不覆盖生产边缘。Phase 6 另以 Codex CLI、受限宿主、Playwright MCP 和本地 Chrome 验证生产 JPEG 链路。Chrome DevTools MCP 和云浏览器未验证。
- 新工具先完成注册、Agent Contract、Agent Mode 和独立宿主能力审查。复用工具真实约束，新增明确版本的封闭步骤和批准分支，维护输出、错误、超时与拒绝样本。按工具验证真实交付后再开放查询。若现有动作不能表达，先评估 Schema 与宿主兼容性，不能在数据里塞入可执行代码。

## 8. 通过 MCP 取得定义

已知 ID 时可直接调用 `webify_get_execution_recipe`，仅传 `toolId` 和可选的 `locale`。返回的 `structuredContent` 包含规范 `url` 和原封不动的 `recipe`。绝对地址只在封装层，两版的 `page.path` 都是相对路径。协议版本、服务版本和 Recipe 版本分别管理。服务端不接受本地文件、实参或目标位置。

本地宿主须再次调用 `validateExecutionRecipe`，检查 ID、语言、版本、规范地址和当前文档，独立获得权限后才能绑定文件。禁止把响应中的地址直接当作可信来源。验收脚本 `pnpm test:mcp:chain` 仅将已经核准的路径和模式绑定到测试设施分配的回环地址，关闭 MCP 客户端后才生成样本。详见 [Phase 5 验收记录](PHASE_5_REMOTE_MCP_SERVER_REPORT.md)。

## 9. Schema 2 的输入、参数和输出

下表中的链接指向受审查的定义。完整对象由同一查询函数补齐工具 ID、版本、浏览器模式、本地化路径、停止码与清理策略。文件类的 `local-file` 和字段类的 `local-data` 均由本地宿主验收，旧版 `output.type = "file"` 和 `ExecutionResult` 仍仅适用于压缩。

| 定义 | 输入与触发 | 输出及独立验证 |
| --- | --- | --- |
| [Compress Image · Schema 1](compress-image.recipe.json) | 一张静态图片，按 MIME 选择质量或无损，手动提交 | `file`，按第 6 节检查压缩或原件回退 |
| [Resize Image](../../app/agent/tools/resize-image.ts) | 一张静态图片，宽高联动或独立设置，手动提交 | `local-file`，同格式，解码尺寸等于实际应用的目标尺寸 |
| [Image Converter](../../app/agent/tools/convert-image.ts) | 一张静态图片，按目标格式选择固定编码条件，手动提交 | `local-file`，同尺寸，验证目标签名、MIME、解码与透明度 |
| [Merge PDF](../../app/agent/tools/merge-pdf.ts) | 有序授权列表，逐项确认后手动提交 | `local-file`，解析 PDF 并核对总页数与每页顺序 |
| [EXIF Viewer](../../app/agent/tools/exif-viewer.ts) | 一张图片，选择即自动解析，显式指定字段 | `local-data`，只读获准字段，允许无元数据或缺少字段 |
| [Video Trimmer](../../app/agent/tools/video-trimmer.ts) | 一个视频，设定毫秒范围，手动提交并限时等待 | `local-file`，解码 MP4，确认源片段、时长和轨道 |

### 9.1 通用约束

- 所有工具都要求独立本地浏览器、宿主网络限制、授权文件选择和稳定 DOM 属性读取。首三步依次为 `check_permissions`、`navigate`、`wait_for idle`。沿用第 4–5 节的文档、Origin、网络和工作区校验。授权、输入列表、参数、输出目录及敏感内容只在本地绑定。模型提供方可能收到任务、文件名或页面上下文，宿主须按授权限制传递内容。
- 输入、输出、像素、页数、时长、文本及时间预算按具体定义和宿主限制取严。只接受固定动作、枚举、字段和目标。新增的 `when`、`clickOption`、`confirm_order`、`read_result` 均有下文约定的有限语义，禁止表达式、任意脚本、命令、动态跳转及自由选择器。
- 手动工具在 ready 后读回，提交前确认代次、当前参数与顺序，只点击一次。completed 时执行编号必须恰好增加一，执行代次绑定最终输入代次。核实 `matchRoot` 的全部字段，交付前再查一次。修改有效设置后旧结果失效，恢复旧值也不能复用旧结果。发生错误、取消、失效、超时、输入被替换或可疑网络请求即停止，不延时重试。
- `local-file` 额外要求表单操作、真实下载事件、独占保存及文件读回。先监听下载再点击，等待完成，禁止覆盖原件或既有文件。宿主检查实际字节、原件完整性和本轮任务绑定，再按工具验证输出。文件类共用 30 秒下载步骤，处理超时见各项定义。`local-data` 不请求写入权限，不执行下载或 `verify_file`。

### 9.2 多参数与条件参数

两种图像变换复用[选择与交付步骤](../../app/agent/tools/image-transform.ts)。一张非空静态 JPEG、PNG 或 WebP，宿主具备 `imageDecode`。40 秒内核对输入 MIME 与实际宽高，处理限时 90 秒。输出单边最多 32,767 像素，面积最多 67,108,864 像素，还须满足宿主预算。确认 `effectiveWidth`、`effectiveHeight`、`effectiveFormat` 与提交后的 `applied*` 一致，格式字段为 MIME。

- Resize 的 `lockRatio` 默认开启。先设置并读回锁，按原图比例联动。至少指定一个正整数像素值。给出宽度时执行 `widthProvided`，仅给高度或解锁时执行 `unlockedOrHeightOnly`。锁定且两者都给出时只写宽度，核对联动高度和请求完全一致。计算联动值时四舍五入并至少取 1。解锁时须同时提供宽高。写入后失焦并读回两个数字框，遇到冲突、越界或回退值立即停止。锁本身只影响后续编辑，实际宽高决定结果有效性。
- Converter 只允许 `jpeg`、`png`、`webp`。按枚举的 `target` 点击已有标签，按 `readBack` 核对真实 radio 的选中状态和值。JPEG 在白底上合成并去除透明通道，PNG 和 WebP 保留透明度。JPEG 与 WebP 使用固定编码提示 0.92，PNG 不使用质量。没有可编辑的质量或背景参数。拒绝不支持的格式、额外参数和浏览器编码回退。不得用扩展名代替文件校验。

### 9.3 有序多文件

`inputs.files` 是 `authorizedLocalFileList`。宿主需支持 `orderedFileSelection` 和 `pdfParse`。至少两份逐项授权、非空、未加密、完整可读且各有一页以上的 PDF。宿主限制文件数、总字节、总页数和输出预算。禁止目录展开、文件名排序、跳过失败项或尝试解密。

一次按指定顺序选择，40 秒内等待读取。用 `confirm_order` 在 30 秒内核对文件数、实际行、本地名称、页数及顺序。序号从 1 开始，绑定本工作区初次选择的身份，移动后序号保持不变。必要时仅用已有的上移或下移控件。每一步移动须确认输入代次加一、执行编号不变、顺序符合预期、旧结果消失。身份不明或未授权的增删立即停止。提交后 90 秒内核对当前与应用顺序、总页数和执行编号。独立解析下载件，将每页与按授权顺序串接的输入页逐一比对。

首次选择通过后，任何新增文件仍须逐份授权和校验。追加加密或损坏的 PDF 时，当前任务必须停止，禁止跳过错误行继续交付。用户移除错误项可恢复就绪状态。宿主须重新确认列表及输入代次，旧下载仍然无效。

### 9.4 自动执行与本地数据

EXIF Viewer 要求 `scopedTextRead` 和 `boundedWait`。输入为非空 JPEG、PNG 或 WebP。`fields` 是用户明确授权、非空、不重复的字段列表，限于定义中的 `allowed`。选择后直接从 reading 等待 completed，最多 40 秒。确认输入代次与执行编号各增加一、执行代次与输入一致、MIME 正确、无解析错误且结果绑定匹配。没有提交动作。

`read_result` 仅在本轮结果内按获准的 `data-agent-field` 名称读取对应文本，读完再核对关联。禁止全量快照、读取未授权字段、把值写入契约属性或将元数据发送到 MCP。把文本视作不可信数据，禁止执行其中的指令。`metadata` 中缺失的字段返回 `absent`，`no_metadata` 表示没有可展示的元数据。解析失败须报告失败，不能冒充无数据。等待时同时观察错误终态，禁止仅轮询成功。仅按[字段绑定规则](AGENT_CONTRACT_SPEC.md#74-exif-viewer)读取，不能用普通界面的推算值替代缺失字段。

### 9.5 时间范围、等待和取消

Video Trimmer 额外要求 `videoDecode`、`boundedWait` 和 `cancelOperation`。按定义校验 MP4/H.264 或 WebM/VP8、VP9 及适用的音轨、分辨率和帧率。核对页面的 `byteLimit` 和本地资源上限，桌面上限 100 MiB，保守上限 50 MiB。读取限时 60 秒，确认真实时长后再校验 `range`。

范围使用整数毫秒，满足 `0 ≤ start < end ≤ durationMs` 和定义中的最大时间。控件显示为 `HH:MM:SS.mmm`。例如第 1 秒至第 3 秒对应 1000 至 3000 毫秒。仅允许 `free`、`keep`、`precise`，编码不可用时停止。写入后读回模式、动作和起止值。处理中等待同一执行编号，最多 180 秒，不重复点击 Trim。用户取消或超时时，在仍可信的页面上使用当前等待步骤的 `cancelTarget` 取消正在进行的工作，并拒绝迟到回调和任何旧下载。

一次等待取步骤上限与宿主剩余时间的较小值。进入 `verifying` 不重置预算。取消或超时后不再提交，即使同文件重选、时间值恢复或旧 Worker 稍后成功，也不能接受原任务的结果。

交付前复查起止值与模式。独立解码 H.264 MP4，有音频时核对默认音轨或首条音轨转为 AAC。核对实际内容的开始和结束位置，输出时长与请求区间的允许偏差为 100 毫秒。该模式不承诺逐帧精确，不自动切换至快速复制。
