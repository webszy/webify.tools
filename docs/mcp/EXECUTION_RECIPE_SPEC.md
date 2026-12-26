# Webify Execution Recipe · Schema 1

**Discover remotely. Execute locally.** 唯一适配的工具是 Compress Image。项目内的纯查询不需要文件、浏览器、网络、数据库或登录。[Remote MCP Server](REMOTE_MCP_SERVER_SPEC.md) 在生产 Worker 复用这项查询。实验预览按部署版本显式启用，配置文件默认关闭。

[完整 JSON 示例](compress-image.recipe.json) · [类型、定义和校验器](../../app/agent/recipe.ts) · [Agent Contract v1](AGENT_CONTRACT_SPEC.md) · [验收记录](PHASE_4_EXECUTION_RECIPE_REPORT.md)

## 1. 谁负责什么

| 层 | 职责 |
| --- | --- |
| [工具实现](../../app/pages/image-tools/compress-image.vue) | 校验文件、执行压缩、维护业务状态、使旧结果失效、提供下载。 |
| Execution Recipe | 以 JSON 描述一条经审查的有限流程、适用条件与交付要求。不包含用户实参、凭据、命令或回调。 |
| 已授权本地宿主 | 独立验证定义，取得浏览器、文件与目标目录授权，控制网络、时限和磁盘，操作原有控件并核验输出。本仓库的[参考适配器](../../scripts/mcp-poc/recipe-host.mjs)只接收本地实验室生成的合成样本。 |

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

两个接口返回判别联合 `{ ok: true, recipe }` 或 `{ ok: false, error }`。仅对[工具注册表](../../app/data/tools.ts)中已开放、本地处理、已接入契约和 Agent Mode 且有明确 Recipe 的工具提供定义。禁止从 ready、分类或 URL 推导。未适配的 ID 返回 `unsupported_tool`，未知语言返回 `unsupported_locale`。查询只接受工具 ID 与语言，不把用户实参、文件路径或执行数据作为发现参数。

Schema、单工具 Recipe 和 DOM 契约单独版本化，当前只接受字符串 `"1"`、`"1.0.0"`、`"1"` 的组合。精确匹配，无版本猜测、升级或兼容降级。历史 `0.2.0-poc` 仅保留为对照。

## 3. 封闭结构

本版每个工具版本只有一条允许的序列。TypeScript 类型 `ExecutionRecipe`、`RecipeStep` 和 `RecipeAction` 来自同一份定义。运行时按语言和已批准的工具生成预期结构，逐字段检查完整 JSON 值。对象键顺序无关，数组的元素、长度和次序固定。不接受缺失或多余键、类型转换、非数据属性、稀疏数组、自定义原型、循环或替代流程。校验通过后返回全新的标准数据，避免保留调用方引用或暴露元数据引用。只向校验器传递解析后的 JSON 数据，不加载可执行模块。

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

所有目标都是有限控件 ID，按工作区内的 `data-agent-id` 匹配，没有任意 CSS 入口。`require`、`remember`、`readBack`、`absent`、`matchRoot` 均为固定检查项，宿主必须完整实施。唯一分支是 `whenMime` 对已核实 MIME 的成员检查。禁止引用远程 Schema、代码、表达式、模板、URL、文件目标或下一步索引。即使某个修改单独看类型正确，调换顺序、改变超时或删除一项安全检查也会使整个版本无效。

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

- `pnpm test:recipe` 验证查询、版本、元数据、安全反例和完整 JSON 示例。更新版本时，从 `getExecutionRecipe('compress-image', 'en')` 成功结果的 `recipe` 生成 `JSON.stringify(recipe, null, 2)` 加换行，再执行一致性测试。
- 本地先按仓库流程构建，`pnpm test:recipe:browser` 使用本地生产构建、隔离 Worker、临时 D1、Google Chrome 和 Playwright SDK。只验证合成输入。这组本地测试不覆盖生产边缘。Phase 6 另以 Codex CLI、受限宿主、Playwright MCP 和本地 Chrome 验证生产 JPEG 链路。Chrome DevTools MCP 和云浏览器未验证。
- 新工具先完成注册、Agent Contract、Agent Mode 和独立宿主能力审查。复用工具真实约束，新增明确版本的封闭步骤和批准分支，维护输出、错误、超时与拒绝样本。按工具验证真实交付后再开放查询。若现有动作不能表达，先评估 Schema 与宿主兼容性，不能在数据里塞入可执行代码。

## 8. 通过 MCP 取得定义

已知 ID 时可直接调用 `webify_get_execution_recipe`，仅传 `toolId` 和可选的 `locale`。返回的 `structuredContent` 包含规范 `url` 和原封不动的 `recipe`。绝对地址只在封装层，Schema 1 中的 `page.path` 仍是相对路径。协议版本、服务版本和 Recipe 版本分别管理。服务端不接受本地文件、实参或目标位置。

本地宿主须再次调用 `validateExecutionRecipe`，检查 ID、语言、版本、规范地址和当前文档，独立获得权限后才能绑定文件。禁止把响应中的地址直接当作可信来源。验收脚本 `pnpm test:mcp:chain` 仅将已经核准的路径和模式绑定到测试设施分配的回环地址，关闭 MCP 客户端后才生成样本。详见 [Phase 5 验收记录](PHASE_5_REMOTE_MCP_SERVER_REPORT.md)。
