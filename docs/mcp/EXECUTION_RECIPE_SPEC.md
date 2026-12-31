# Webify Execution Recipe · Schema 1–9

**Discover remotely. Execute locally.** 注册表包括一份 Schema 1、五份 Schema 2、三份 Schema 3、两份 Schema 4、三份 Schema 5、两份 Schema 6、七份 Schema 7、五份 Schema 8、五份 Schema 9 和一份 Schema 10 定义。项目内的纯查询不需要文件、浏览器、网络、数据库或登录。[Remote MCP Server](REMOTE_MCP_SERVER_SPEC.md) 复用这项查询，并按环境与验收状态筛选可发现的工具。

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

`schemaVersion` 决定宿主能理解的数据类型和动作，`recipeVersion` 固定单工具的步骤、约束和交付策略，`contractVersion` 对应页面稳定属性。三者独立、精确匹配。Compress Image 保留 `"1"`、`"1.0.0"`、`"1"` 和原 JSON。第 9 节的五项使用 Schema 2，第 10 节的三项使用 Schema 3，第 11 节的两项使用 Schema 4，第 12 节的三项使用 Schema 5，第 13 节的两项使用 Schema 6，第 14 节的七项使用 Schema 7，第 15 节的五项使用 Schema 8，第 16 节的五项使用 Schema 9，第 17 节使用 Schema 10，均为 Recipe `1.0.0` 和 Contract `1`。历史 `0.2.0-poc` 仅保留为对照。

宿主调用 `validateExecutionRecipe(value, supportedSchemas)` 时传入自己实际支持的版本列表。当前校验器默认识别 `['1', '2', '3', '4', '5', '6', '7', '8', '9']`。例如旧宿主传 `['1', '2']`，收到 Schema 3 时在导航和选文件前返回 `unsupported_schema_version`。声明的 Schema 与注册工具不匹配时同样停止。禁止改写版本、忽略新动作或用其他工具代办。即使版本可识别，仍须逐项具备该工具的宿主能力。

## 3. 封闭结构

本版每个工具版本只有一条允许的序列。TypeScript 类型 `ExecutionRecipe`、`RecipeStep` 和 `RecipeAction` 来自同一份定义。运行时按语言和已批准的工具生成预期结构，逐字段检查完整 JSON 值。对象键顺序无关，数组的元素、长度和次序固定。不接受缺失或多余键、类型转换、非数据属性、稀疏数组、自定义原型、循环或替代流程。校验通过后返回全新的标准数据，避免保留调用方引用或暴露元数据引用。只向校验器传递解析后的 JSON 数据，不加载可执行模块。

以下字段表和第 4–6 节保留 Schema 1 的 Compress Image 流程。Schema 2–10 复用顶层结构、授权和停止原则，分别见第 9–17 节。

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

已知 ID 时可直接调用 `webify_get_execution_recipe`，仅传 `toolId` 和可选的 `locale`。返回的 `structuredContent` 包含规范 `url` 和原封不动的 `recipe`。绝对地址只在封装层，各版的 `page.path` 都是相对路径。协议版本、服务版本和 Recipe 版本分别管理。服务端不接受本地文件、实参或目标位置。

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

## 10. Schema 3 的重算、生成与目标约束

Schema 2 的严格宿主只理解已审查的条件、步骤和检查项。它会把文件下载理解为验证已完成的结果后再点击，无法表达“该次点击才生成最终文件”。它也没有最新重算编号、有限 HEX、十进制目标大小或超限拒交的语义。Schema 3 沿用全部动作名称、文件授权、`local-file`、来源及停止规则，仅增加下述封闭取值和顺序。每项仍须严格匹配完整定义。缺少任一必需能力即停止。

| 正式 JSON | 触发与等待上限 | 交付前的独立核验 |
| --- | --- | --- |
| [Make Picture Black and White](make-picture-black-and-white.recipe.json) | 选择即预览，有效变化重算。首次及最新预览各 90 秒，单次生成下载 90 秒 | 原图尺寸、格式、线性 sRGB 的 Rec. 709 灰度、二值包含等号、透明度或 JPEG 白底。有损格式按编码误差验收。 |
| [App Icon Alpha Remover](app-icon-alpha-remover.recipe.json) | 选择即检查及编码，改色自动编码。首次和最终等待各 40 秒，下载 30 秒 | 要求 `pngStructure`。检查 PNG 签名、块及 CRC、原始尺寸、8 位 RGB、Color Type 2、无 tRNS，并核对背景合成。全不透明的 RGBA 仍不合格。 |
| [Compress Image to Target Size](compress-image-to-target-size.recipe.json) | 读取 40 秒，手动提交一次，处理 90 秒，下载 30 秒 | 核对实际字节、格式、尺寸授权、适用背景、是否原件回退和实际缩小。 |

### 10.1 自动重算与下载顺序

- 只有 `select_files.trigger=automatic` 表示选取即执行。`set_parameter.trigger=onEffectiveChange` 表示有效值变化会触发重算。选取后确认新输入和首个任务，按适用条件操作，读回最终参数。首次等待可依次经过 `whileState` 指定的多个状态。手动路径继续按一次 `click` 确认 E+1。
- `latestExecutionId` 要求同一工作区和输入、最终有效值与应用值一致、执行代次匹配、最新编号稳定。黑白预览实际启动时计数，图标在调度时计数。允许防抖合并和跳号，参数未实际变化时可保持编号。不得用固定延迟、历史预览或事件次数推算成功。
- 普通 `download` 在已验证的结果上执行。`download.generate=true` 则在确认当前预览和参数后记录 R 和 E，先订阅下载事件，再激活一次控件。等到生成任务 R、E+1 完成，核对根、结果和按钮，禁止再次点击。下载和处理共享剩余预算，后续检查不能重置截止时间。
- `stagedDownload` 要求先隔离下载件。核对一次事件、来源、完成、签名、解码、业务条件、输入完整性与任务绑定后，才在获准目录独占创建，读回后再复核。超时、取消、冲突或失败均丢弃临时文件，禁止覆盖。仅对同一工作区内仍在执行且声明 `cancelTarget` 的任务尝试取消，其他情况终止等待并关闭隔离文档。没有取消确认时不得报告已取消。

### 10.2 条件与归一化

- 只对 `binary` 绑定整数阈值，按定义检查范围和步长。使用实际可选格式。读回 `option-*`、有效值、应用值和实际输出。不得忽略不适用参数。
- `hexColor` 只表示不透明 RGB。图标选择白、黑或自定义，只有自定义接受 HEX。按 [normalizeOpaqueHex](../../app/processing/png/composite.ts) 处理可选井号的三位或六位值，失焦确认，如 `#aBc` 规范为 `#AABBCC`。目标压缩只接受明确授权的六位 `#RRGGBB`。不得把不合法草稿解释为旧值或白色。拒绝 Alpha、CSS 名称、表达式及 URL。
- `fileSize` 使用十进制数字文本和 `kb` 或 `mb`，最多三位小数。按 [parseTargetSize](../../app/processing/target-size/units.ts) 与[业务常量](../../app/processing/target-size/constants.ts) 归一到整数 Bytes，含边界 1,000–20,000,000。100 KB 为 100,000 B，1.5 MB 为 1,500,000 B。不接受 KiB/MiB。以整数字节复核页面和下载件。
- 默认 `keep` 和 `allowResize=false`。只按明确授权改变格式或缩小尺寸。仅当实际输出为 JPEG 且输入可能透明时要求授权背景，缺少决定时停止。不得为了达标自行改变这些选择。
- `achieved` 要求实际字节不超过目标且全部授权条件成立。`preservedOriginalBytes=true` 时还须逐字节确认原件，明确无额外体积收益。用户要求进一步缩小时，文件未变小就停止。`missed` 只读候选字节及 `quality-floor` 或 `png-lossless`，不点击、不交付。当前定义没有超限交付分支。

## 11. Schema 4 的有界列表和源像素矩形

Schema 3 的严格定义没有列表长度与成员编号、互斥的文件权限分支、源像素四元组和整组校验时机。旧宿主只声明支持 1–3 时在导航前返回 `unsupported_schema_version`。新定义仍使用既有 Action 和输出介质，禁止解释任意条件、选择器或鼠标坐标。原有工具不迁移。

### 11.1 [Palette Extractor](palette-extractor.recipe.json)

1. 输入为一张获准的静态 JPEG、PNG 或 WebP，至多 25 MiB、单边 8192、1600 万像素。先确定唯一的 `output`。默认 `data`，仅授予限量文本读取。选择 `css`、`json` 或 `png` 时，另需用户授权的独立目录、输出预算、下载监听、隔离暂存、独占保存与磁盘读回能力。PNG 另需解码能力。禁止访问剪贴板。
2. 选图后自动提取。等待当前输入，再设置 `count`（4、6、8、12，默认 6）和 `ignoreWhite`（默认关闭，开启时排除三通道均 ≥ 250 的像素）。两者只在有效变化时重算。仅数据分支设置 `format`（默认 hex，亦可 rgb 或 hsl），表示变化保留执行编号。读回后等待最新编号的 `completed`，两次等待各限 40 秒，按 [DOM 绑定](AGENT_CONTRACT_SPEC.md#79-palette-extractor) 复核。
3. `read_result` 仅读当前结果中 1 到 N 的成员文本。N 必须是 0 至请求数之间的整数，且不超过 12。每个编号唯一、无缺号，语法与请求一致。按原顺序返回参数关联、格式、实际数量、值和结果分类。按不可信文本处理，禁止整页快照、补齐或复制元素。采样长边上限 160 像素，量化后允许不足。零项对应 `empty`，读取前后复核同一任务和表示。
4. `fileOutput` 仅对获准的单一文件成立。为验证文件，只在新页面默认 HEX 下读所需的有序颜色。空列表停止，不触发下载。监听后只点击对应控件一次，限 30 秒。对 CSS 严格按惰性 UTF-8 声明解析，对 JSON 核对有序颜色对象和主色，对 PNG 解码检查色块数量和颜色。下载前后再次核对绑定，确认原件完整、文件无冲突、写后读回一致。只交付所选文件。

### 11.2 [Crop Image](crop-image.recipe.json)

- 输入沿用静态 JPEG、PNG、WebP，单边 ≤ 32767，面积 ≤ 64 × 1024² 像素，宿主另限字节和资源。选图后在 40 秒内读到方向修正后的实际宽 W 和高 H。当前只接受用户确认的明确矩形。只给出主体、构图喜好或比例时，先确认四个坐标值。
- `sourcePixelRectangle` 的原点为左上角，x 向右、y 向下，单位为源图整数像素。范围采用左闭右开、上闭下开，即 `[x,x+width) × [y,y+height)`。x、y 非负，右边 ≤ W，下边 ≤ H，两边长均 ≥ `min(8,W,H)`。四个值必须是安全整数，经过现有 `outputCrop` 取整与限界后完全相等。比例默认 free。选择 1:1、4:3、16:9、9:16 时必须精确满足比例，禁止静默修正。
- 先验证整组，再选比例，依次填 width、height、x、y。`validateAfter=allFields` 允许填写同一组时出现暂时不完整的草稿。完成后按 [DOM 契约](AGENT_CONTRACT_SPEC.md#710-crop-image) 复核实际源矩形。更换输入、其他错误或最终不一致即停止。预览缩放、CSS 像素、DPR 和手柄位置均不参与计算。输出格式必选。PNG 不接收质量，JPEG 和 WebP 使用 1–100 的整数，默认 90。
- 复用 `generateDownload`，确认 R 和 E 后先监听，仅激活一次。生成与下载共用 90 秒预算。核对 R、E+1、应用参数、字节数、签名和 MIME。宿主须有 `sourcePixelComparison` 能力，独立解码原件与输出，按确认的区域索引源像素，核对尺寸、颜色和 Alpha。JPEG 按白底合成，有损误差按编码设置与合成样本确定。不得用预览或仅用尺寸验收。验证后独占保存，复读和清理沿用第 10 节。

## 12. Schema 5 的交付与惰性验证

Schema 4 的严格定义只允许一次任务选择一种输出，无法表达有限成员间的整组验证，也缺少归档、惰性解析和有限文本的约束。Schema 5 保留已有 Action、`local-file`、自动重算与生成即下载。所有新字段都属于三份确定的定义，不能传表达式、插件、任意选择器、路径或命令。只支持 1–4 的宿主在导航前返回 `unsupported_schema_version`。即使版本可识别，也要先检查 `requiredCapabilities`、用户授权和本地预算。缺少专用检查就停止。普通解码只能覆盖图像验证中的一部分。

### 12.1 [Sprite Normal Map Generator](sprite-normal-map-generator.recipe.json)

1. 以 [settings.ts](../../app/processing/sprite-normal-map/settings.ts) 为准。单张静态 PNG 至多 64 MiB，检查 CRC。按整张源图和业务 f32 平滑填充计算，含边界至多 4,194,304 像素。开启 `sheet` 才接受帧宽高，均为至少 1 的整数源像素，各自整除对应边长。
2. `strength`、`detail`、`smoothing`、`volume` 默认分别为 1.5、6、0.6、1.15。上限均为 8，平滑下限 0.6，其余为 0。均无量纲，步长 0.05，精度最多两位。通过百分之一刻度往返相等及相对最小值的步长检查，禁止以舍入接受其他任务。`directx` 和 `sheet` 默认关闭。读回控件和有效参数，等待最新 E 完成，核对实际应用值。
3. `artifactGroup` 限一个输入和同一 E。`members` 必须显式授权 1–3 个不同成员。`normal` 为 PNG，`color` 和 `frames` 分别为分帧时的 PNG 和 JSON。`count=requestedMembers`。每件点击一次，提前监听，整组共用 30 秒下载验证期限、64 MiB 输出上限及宿主更严预算。每次读写都重查任务绑定，不允许额外下载。
4. `spriteConsistency` 验证实际件数、成员、字节、两图尺寸、RGBA8 解码、法线方向、透明区域、帧边界和源颜色。JSON 按 `columns` 和帧宽高推导行优先坐标，核对整图尺寸、帧数、顺序、延时和边界。只验证获准成员及其可核对的关系。签名、后缀或相同尺寸不足以证明同一来源。
5. [宿主](../../scripts/mcp-poc/staged-download.mjs)预检冲突，使用隔离下载及受限内存。整组验证通过后在授权的独立目录逐一独占创建、读回。失败停止并报告实际已保存成员。没有文件系统事务或跨文件回滚保证。不得删除既存文件或将部分交付记作成功。

### 12.2 [Favicon Generator](favicon-generator.recipe.json)

- `output` 只选一项。完整包默认 `zip`，单独 `ico` 或 `html` 各触发一个下载，不访问剪贴板。预览稳定后先监听再生成，只接收同一 R 的下一 E。
- 单张静态 JPEG、PNG、WebP 或经现有净化的 SVG。20 MiB、单边 8192、1600 万像素。UTF-8 SVG 另限 1 MiB、1500 个元素、深度 32、样式长度 32768。`fit` 默认 contain，可选 cover。内边距 0–30 整数百分比，默认 10。默认透明，实色背景才传 `color`。颜色限定六位 HEX 含 `#`，读回小写。ZIP 才配置主题色、清单背景色与名称。
- 名称与短名称为单行字符串，分别至多 120 与 40 个 UTF-16 代码单元。拒绝非法代理项、换行与 NUL。去首尾空白后空值使用当前语言控件的占位文本。用 JSON 字符串转义和 UTF-8 编码，禁止插入 HTML 或解释为指令。
- `zipStructure` 仅接受当前导出器的平坦 STORE 包。比对中央目录、本地头、偏移、长度、CRC、结束记录和完整清单。只允许唯一的普通文件名，拒绝目录、穿越、绝对路径、链接、重复、压缩、嵌套和额外字节。总展开量至多 8 MiB，压缩比上限 1。只在内存中检查。
- `icoStructure` 检查每个目录项、偏移、图像长度及内嵌 PNG 的真实尺寸、像素。相同尺寸与包内 PNG 对照。`manifestReferences` 按 [model.ts](../../app/processing/favicon/model.ts) 的当前尺寸和名称核对 UTF-8 JSON、颜色、用途及引用。`inertHtml` 只接受预期的 link 声明及属性，ZIP 内逐项查目标，独立 HTML 只核对声明。仅矢量包包含 `favicon.svg`，用 `inertSvg` 核查。详见 [包验证器](../../scripts/mcp-poc/favicon-verify.mjs)。

### 12.3 [SVG Optimizer](svg-optimizer.recipe.json)

- 输入及净化后的 SVG 上限 5 MiB。只接受保留精度或 2–5 位，默认保留。多轮、移除元数据和移除普通注释默认关闭，保留受保护的许可注释。禁止自定义插件。要求严格视觉等价时先停止。
- `inertSvg` 使用 [受限 XML/CSS 校验器](../../scripts/mcp-poc/svg-inert.mjs) 解析下载字节。拒绝非法 UTF-8、DTD、外部实体、处理指令、错误根或命名空间、脚本、事件、非授权资源和无法安全检查的 CSS。宿主限制为 2 MiB、最多 8192 个 `<` 字符、4096 个元素、深度 64、每元素 128 属性和 65536 字节 CSS。Favicon 还检查局部复用引用的唯一性、目标、环和展开预算。始终关闭脚本与资源加载。
- Optimizer 允许保留输入已授权的 HTTP(S) 或 mailto 锚点。逐字核对且永不跟随，不能承诺没有外部引用。检查尺寸、viewBox、几何精度及元数据与注释策略。按真实输入减输出字节报告 `smaller`、`same_size` 或 `larger`。不可为缩小而追加优化或承诺视觉无损。

## 13. Schema 6 的容器与动画验证

前五版严格定义无法要求宿主独立识别 HEIF 的选中项，也无法按实际动画类型要求合成帧与时间验证。Schema 6 只扩充两份封闭定义中的输入、能力和验证语义。无新增 Action。只识别 1–5 的宿主在导航前返回 `unsupported_schema_version`。不得移除验证条件或降级为通用图片解码。

两项都是单一授权文件、空参数、单一 `local-file`。先检查输入、输出目录、预算与本地验证器。选图后等待 `ready`，读回 MIME、方向修正后的尺寸及分支属性。限一次提交，处理上限 90 秒，宿主预算可缩短。等待超时或用户取消时只允许取消本次任务并停止交付。下载前核对任务，先监听事件，再单击当前入口。隔离验证真实下载，复核绑定、独占落盘、读回复核并保留原件。

### HEIF 输入与固定 JPEG

[HEIC to JPG](heic-to-jpg.recipe.json) 需要 `heifDecodeVerification` 和 `sourcePixelComparison`。核对 `ftyp` 主品牌、独立解码结果、实际选图与方向。容器标签仅用于分类。当前单图入口取解码器返回的第一个图像项，不保证它是主图。拒绝全部图像或序列导出。无法确认选中项、方向、内存或解码预算时，在选择文件前停止。页面画布限制和宿主资源上限独立，未新增产品文件大小限制。

预览是 PNG。交付文件为固定质量 0.92、白底合成的 JPEG。按签名、MIME、独立解码、实际字节数、方向、尺寸和有损容差内的源像素核验。不得承诺全部元数据保留或清除。

### slimdeer 的有限格式分支

[历史 ID 的定义](compress-image-with-pngdeer.recipe.json)从[业务常量](../../app/processing/pngdeer/constraints.ts)读取字节、单边、画布像素乘帧数及 JPEG 限制。文件在本地预检后按内容选择下列唯一分支。页面读回必须吻合。缺少该分支能力或用户要求严格无损时停止，不能将 `automaticLossy` 推断为无损。

| 分支 | 宿主能力 | 下载验证 |
| --- | --- | --- |
| JPEG | `jpegVerification` | 签名、实际解码、精度与分量、方向、显示宽高、灰度或彩色模式及有损容差内的内容。 |
| PNG | `pngStructure` | 签名、块结构与 CRC、静态属性、宽高、像素及透明度。 |
| APNG | `pngStructure`、`apngFrames` | 另核对画布、帧数、顺序、默认图参与方式与像素、循环次数和各帧等价时长。按偏移和 Blend 合成后比较可见 RGBA，再按 Dispose 处理下一帧。延时分母 0 按 100 处理，以分数交叉相乘比较。 |

同一格式与尺寸是必要条件。`compressed` 要求严格变小并通过相应验证。`unchanged` 必须与原件逐字节相同。若下载件验证失败，停止并清理临时件，不得自行改报原件回退。

## 14. Schema 7 的文档输入和结果

新定义复用已封闭的动作集合。旧版本无法要求逐成员旋转、实测 PDF 放置矩阵、严格页组或本地文本输入。宿主仅支持 Schema 1–6 时须在导航前返回 `unsupported_schema_version`。具备版本支持但缺少该分支的本地能力时返回 `missing_host_capability`。所有实参都留在宿主，MCP 只接收已有公开查询字段。每个入口分别校验完整定义、构建版本所提供的控件和验收资格。

### 14.1 有序图片、几何与打印

[Image to PDF](image-to-pdf.recipe.json) 和三个打印入口复用 `authorizedLocalFileList`、`confirm_order` 与 `orderedFileSelection`。仅按授权顺序绑定静态 JPEG、PNG 或 WebP，不展开目录或自动排序。当前每张不超过 25 MiB、1600 万像素和单边 8192 px。共 1–20 张。逐项对照序号、位置、类型、源像素尺寸，任何读取失败、丢失或多出成员都停止。移除、重排后重新绑定。Image to PDF 另限整批 80 MiB、4000 万像素。选 A4、Letter 或 Fit，边距 0 或 10 mm，每图一页，固定纸张按图片方向调整，Fit 按 96 px/in 计算。

[Smart Print](smart-print.recipe.json)、[Save Your Paper](save-your-paper.recipe.json)、[Chinese Homework Printer](chinese-homework-printer.recipe.json) 共享 `perImageRotation`、`printLayout`。默认 A4 纵向、自动、边距 10 mm、间距 5 mm。也可横向或每页 1、2、4、6 张。边距为 [0,105) mm，间距为非负毫米数。两项均要求有限数、精确读回和业务布局有效。`rotations` 按唯一成员序号设置顺时针 0、90、180、270 度。禁止按当前下标绑定。低质量、极低质量或小边距提示须有显式接受，不能用接受警告绕过无效输入。自动排版不保证全局最少页数。此流程不授权调用打印设备。

`pdfPageGeometry` 以 72 pt/in 处理 PDF 坐标。用[原几何模块](../../app/processing/pdf-image/geometry.ts)或原打印引擎取得期望值。下载后独立读取 PDF 页框、绘制操作、变换矩阵及解码像素。逐页检查图数、次序、四角、方向、边距、排版间隔及边界。当前[合成样本宿主](../../scripts/mcp-poc/ordered-images.mjs)对几何允许 0.001 pt 偏差，对无损 RGB 逐像素比较，不接受额外绘制、裁切或空白页。不能验证其他素材时须停止。

### 14.2 页组、页集合和交付

- [Split PDF](split-pdf.recipe.json) 的 `pageGroups` 按 1 基闭区间表示。`every` 明确授权全部页面各成一份。`ranges` 的每组是一个单页或一个升序连续区间，保持组序，全局拒绝越界、重复和重叠。`[[4,5],[1,2],[7]]` 对应 `4-5,1-2,7`，不得填补缺页。核对实际页数后用原解析器往返校验。`part-{position}` 和 `download-{position}` 的位置仅取 1 至本次已核对的组数，无自由字符串插值。当前宿主最多 100 组、总计 64 MiB，并取宿主可用预算的更小值。复用第 12 节 `artifactGroup`，下载前后复核整组任务，每份独立解析并比对源页内容、顺序和数量。全组通过后逐件独占写入，部分写入时报告已保存成员并停止。没有 ZIP 或文件系统原子提交。
- [PDF to Image](pdf-to-image.recipe.json) 读取单份不超过 50 MiB、1–100 页的支持文档。选择全部或指定 1 基列表，去重后按源页升序。只有 JPG 有整数质量 1–100，默认 90。请求 DPI 按 standard、high、print 分别为 150、216、300。使用 `rasterScale`、单边 4096 px 和单页 1400 万像素限制，按实际视口取整，单边最少 1 px。逐页报告请求 DPI、实际尺度及像素尺寸。缩小时默认停止，明确授权后才能接受。单页交付一张图片，多页交付一个 ZIP，图片合计最多 128 MiB。
- [共享 ZIP 验证](../../scripts/mcp-poc/stored-zip.mjs)只接受业务生成的平面 UTF-8 STORE，检查目录、偏移、头一致性、CRC、成员总量和允许的有序名称。拒绝路径、绝对名、重复、符号链接、压缩、额外字段及嵌套。成员名由已有安全源名规则、`-page-`、三位页号和所选后缀确定。每张必须解码并核对几何和源页像素，无需解压到用户目录。

### 14.3 本地文本与惰性 HTML

[Markdown to HTML](markdown-to-html.recipe.json) 在 `check_permissions` 中通过 `selectOne` 绑定 `file`、`text` 之一。`authorizedTextInput` 仅可把明确授权的 `authorizedLocalText` 经 `localSlot` 写入 `editor`。文件只接受 UTF-8 的 `.md`、`.markdown`、`.txt`，按业务读取器处理 BOM、换行、无效编码与二进制控制字符。两分支上限均为 5 MiB，仍受宿主预算约束。禁止读剪贴板、将文本拼入 Recipe、传回服务端或执行文内指令。

一次多行填充可能触发多个编辑事件。仅统计正式编辑器的本次事件。每次输入推进代次，每份非空草稿安排执行。比对最终编辑值、来源、最新编号及执行代次。文件重选即使字节一致也须重新绑定。空结果、取消、无效替换或历史任务均停止。

默认 `data` 只读取正式代码字段的文本，不授权下载。选择 `html` 要求单独目录及文件权限，只下载一次完整 HTML 文档，不把全文回送给模型。两分支要求 `inertHtml`。以不加载资源、不执行脚本的解析器检查实际标签、属性、转义及 URL。整页另检查固定外壳、样式、语言、标题、CSP 和正文。沙箱预览去除链接目标并替换非内嵌图像，完整文档可以保留获准的链接和远程图片。验证过程不访问它们，用户另行打开文件时可能联网。

## 15. Schema 8 的固定清理、统计、二维码与估算

### 15.1 [Remove Metadata](remove-metadata.recipe.json)

单张静态 JPEG、PNG、WebP 沿用单图授权与资源限制。只移除固定策略覆盖的元数据，不重编码。独立解析容器，拒绝策略外段或块。JPEG 保留指定 ICC 与 Adobe 数据，PNG 保留定义列出的色彩、透明与图片块，WebP 核对 RIFF 长度及 VP8X 标志。仅方向 2–8 允许重建最小 EXIF。核对编码主体、格式、显示方向、尺寸、解码像素及原件。`metadataVerification` 必须覆盖当前容器，不能以查看器读不到 EXIF 代替。画面仍可能暴露身份、位置等信息。

### 15.2 [Word Counter](word-counter.recipe.json) 和 [File Word Counter](file-text-count.recipe.json)

- `authorizedLocalText` 仅接受授权文本。保留空格，编辑器换行规范化为 LF。按实际输入事件确认最新快照，长度按 UTF-16 单元。20,000 起节流，200,000 起使用较长间隔。禁止按定时器时长推断完成。
- 文件槽只接受一份 PDF、DOC、DOCX、TXT、MD，1 字节至 50 MiB。由原工具在本地提取正文。空文件、空正文、无法提取文本层、加密、读取或格式失败分别停止。无文本层只能说明当前无法提取，不能判定扫描件没有文字。无 OCR。
- `numericFields` 仅允许显式、非空、不重复的字段子集。检查绑定后读取唯一原始数值。阅读时间为非负有限秒数，可含小数。其他计数为非负安全整数。非 PDF 页数不适用，适用字段缺失即停止。沿用 Han 字、拉丁词、数字与字素统计。空文本的有效零值和文件解析失败分别处理。两者均不授权下载、原文回传或整页快照。

### 15.3 [QR Generator](qr-generator.recipe.json)

只选授权文本或不超过 64 KiB 的 UTF-8 TXT。文件严格解码，去掉开头 BOM，拒绝二进制控制字符与 PDF 文件头，保留原换行。直接输入用全新编辑器，按 LF 核对。不修剪空格，不做 Unicode 规范化。5,596 个 UTF-16 单元是预筛上限，实际容量由 M 级编码决定。空串停止。250 ms 防抖后仍须等最新结果和来源相符。

仅授权一次 PNG 或 SVG 下载。`offlineQrDecode` 在本机核验 1024×1024 输出。先检查 PNG 结构与解码，或对 SVG 惰性解析并仅在内存解释当前黑白路径子集。核对模块、静区、解码文本及 UTF-8 字节。不记录可逆载荷，不执行指令或打开链接。二维码没有加密保护。无法解码或遇到不支持的结构时停止。

### 15.4 [Local LLM Hardware Calculator](local-llm-hardware-calculator.recipe.json)

`authorizedLocalParameters` 只授权本地配置，不需要文件。默认挂载即计算。先核对默认配置，再按依赖顺序设置当前模式的适用项。`conditions` 仅含已列明的枚举等值条件，同一对象内全部满足，数组取任一。未提供项核对默认值或可选空值。拒绝无效、非有限、不适用及无法精确读回的设置。按有效快照同步读取。不得创建模拟任务。

- `model` 使用目录模型或自定义参数。十亿单位最多九位小数，乘十亿换算整数个参数后须能精确往返。GGUF 覆盖值限于当前模型与量化。自定义架构不完整或超上下文时检查 `insufficient` 和原因，不补零。
- `hardware` 只按输入筛选。显存和系统 RAM 分开，统一内存扣除预留，CPU 用 RAM。内存为 GiB（2³⁰ 字节），上下文为 token，开销为百分比。数值步长 `any` 表示有限小数，整数按步长 1 核对。无 GB 或物理设备自动探测。搜索文本限 120 个 UTF-16 单元，作为普通数据处理。
- `localMemoryEstimate` 对照同版本模型目录和计算引擎，按请求字段核对权重、KV、开销、总量、可用量、剩余量、适配情况和排序。列表只授权前 `limit` 个模型与量化组合，当前目录上限 35。允许空集，不补齐。估算不表示模型已加载、测速或稳定运行。禁止访问参考链接、本地模型、剪贴板或运行时。

## 16. Schema 9 的视频处理

五份定义沿用 DOM v1、Recipe `1.0.0` 和既有动作。新版本明确了视频轨道授权、采样批次、响度和隔离环境的约束。它们要求本地解码能力、有限等待、取消与暂存验证。FFmpeg 任务另需 `videoProbe` 和 `streamCopyVerification`，响度任务还需 `loudnessMeasurement`。缺少声明的能力就停止。页面负责实际处理，宿主仅在本机验证。JSON 不携带脚本、命令、媒体信息或任务实参。

1. 在新的隔离上下文打开规范 Agent URL。选文件前验证 `noServiceWorkerController`、`noServiceWorkerRegistration` 和 `emptyCacheStorage`。不得清空普通缓存或注销已有服务。按页面实际 `byteLimit`（适用时）和宿主较小的授权预算检查文件。期间只允许必要的公共同源资源。
2. 按 [DOM 绑定](AGENT_CONTRACT_SPEC.md#726-remove-audio-from-video)区分读取、自动分析、手动提交和自动首批。等待状态与编号，不依赖进度百分比。取消、超时、选择失败或快照不一致时停止，不重复点击。下载前后复核来源、编号、参数、分类和字节数。
3. [移除音轨](video-mute.recipe.json)只复制第一条有效非封面视频，移除全部音频。[提高音量](increase-video-volume.recipe.json)和[降低音量](decrease-video-volume.recipe.json)复制同类视频，仅处理第一条默认音轨或首音轨。先把本地探测结果与页面比对，逐索引确认额外轨道移除授权。响度输出还会移除章节及全局元数据。实际文件须解码，核对容器、轨道、视频压缩数据、尺寸与时长。调整后另测方向、目标误差及真峰值。`limited` 只能报告读数与限制，禁止按达标结果交付。
4. [视频联系表](video-contact-sheet.recipe.json)按等分区间中点采样，按行排列，质量只适用于 JPEG。用现有布局规则核对画布、间距、标签、背景和源帧对应关系。[帧提取](video-frame-extractor.recipe.json)在授权的首批自动提取 10 帧后，默认设置复用该编号，否则改参并只手动提交一次。单帧取中点，多帧按计数覆盖起点至安全末点，间隔模式从零开始。两者均不承诺逐帧精确。
5. 帧输出为原尺寸 JPEG。仅按请求顺序展开唯一的 1 基 `position`，验证成员时间、字节、图像和同批次编号。全批授权才可选 STORE ZIP，按位置升序核对安全路径、名称、CRC、个数和每张图。文件组合和归档解压总量分别受 64 MiB 宿主上限及实际预算约束。整批暂存验证后逐件排他写入并读回，部分写入需报告实际状态，不能声称原子提交。

## 17. Schema 10 的音频剪辑

[Audio Trimmer](audio-trimmer.recipe.json) 增加 `audioDecode` 和按原顺序核对保留采样的要求。仅支持 1–9 的宿主必须拒绝。沿用第 16 节的浏览器隔离与第 10 节的下载暂存，按[页面契约](AGENT_CONTRACT_SPEC.md#730-audio-trimmer)执行。

- 一份本地 MP3、PCM WAV 或 AAC M4A，单音轨、单声道或立体声。先核对实际容器、编码、采样率、时长及文件和输出预算。上限取宿主和页面中较小者。
- 整数毫秒区间为左闭右开。显式选择 `keep` 保留区间或 `remove` 删除区间并顺序衔接前后部分。禁止空结果。使用 `targets` 中与选项同位置的单选控件，核对固定增益及淡入淡出设置。
- 仅交付原采样率和声道数的 16 位 PCM WAV。下载后独立解析、解码并核对保留的内容、接点、时长（容差 100 毫秒）、字节数与原件完整性。无法确认时停止。普通页面还可选择的有损编码和音效不在此版本授权范围内。
