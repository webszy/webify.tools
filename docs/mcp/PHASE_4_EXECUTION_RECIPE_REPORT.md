# Webify MCP Phase 4 · Execution Recipe

**2026-12-26 · 本地验收 PASS**。正式支持 Compress Image 单图，使用授权的本地浏览器。真实 Chrome 在本地生产构建上完成 4 次文件交付，另有 32 个拒绝或失败场景按预期停止。生产站点、生产边缘层和远程客户端未验证。

## A. Git 基线及 Phase 3 前置状态

本地 `main` 与跟踪引用 `origin/main` 均为 `027f2c549fbcfd88438bd843359143935598855a`，含 Phase 2 和 Recovery。生产发布记录为 `b98088020d4347ec5dd600ef52a84ddd41503d96`，后续 `027f2c5` 为发布后补录。Phase 3 来自已有的本地工作区，未误计入上述提交。

已核对项目规则、[Phase 0 的草案和安全边界](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md#9-draft-execution-recipe)、[Phase 1 浏览器试验](PHASE_1_BROWSER_EXECUTION_POC_REPORT.md)、[Phase 2 契约报告](PHASE_2_AGENT_CONTRACT_REPORT.md)、[Agent Contract](AGENT_CONTRACT_SPEC.md) 和 [Phase 3 验收](PHASE_3_AGENT_MODE_REPORT.md)。复用 Phase 2 五语言四视口及 Phase 3 开发环境、生产构建的 SSR、隔离与契约结果。未重跑全站矩阵、Recovery、Extended Tests 或远程 CI。

## B. Execution Recipe 架构

工具页面继续处理文件、参数、任务和下载。内部定义仅描述受支持的动作。本地宿主检查权限、操作页面并独立验收。沿用 Phase 2 的 [0.2.0-poc](../../scripts/mcp-poc/fixtures/compress-image.contract.json) 流程，当前测试代码直接取得正式版本，历史 Fixture 仅供追溯。没有新工具注册表、页面、依赖或服务端入口。

## C. Schema Definition

详见[正式规范](EXECUTION_RECIPE_SPEC.md)和[实现](../../app/agent/recipe.ts)。Schema 1、Recipe 1.0.0、DOM v1 独立校验。类型从同一份受审定义推导。每种语言只允许一个完整结构，按已批准的数据深度逐项验证。字段、步骤顺序、超时、目标、条件、输出检查和停止策略全部固定。返回独立副本，不能通过修改查询结果污染下一次查询。

## D. Compress Image 完整 Recipe

以下英文样本从 `getExecutionRecipe('compress-image', 'en')` 的成功结果生成，仅调整排版。可直接读取的 [JSON 文件](compress-image.recipe.json) 受单测比对。

```json
{
  "schemaVersion": "1",
  "recipeVersion": "1.0.0",
  "toolId": "compress-image",
  "contractVersion": "1",
  "executionMode": "local-browser",
  "page": {"path":"/en/image-tools/compress-image","locale":"en","locales":["en","zh-cn","zh-tw","ja","es"],"mode":"agent"},
  "requiredCapabilities": ["isolatedLocalBrowser","restrictedNetwork","authorizedFileSelection","domAttributes","formControls","downloadEvents","exclusiveLocalSave","fileReadBack","imageDecode"],
  "inputs": {"file":{"type":"authorizedLocalFile","count":1,"staticOnly":true,"minBytes":1,"mimeTypes":["image/jpeg","image/png","image/webp"]}},
  "parameters": {"quality":{"min":40,"max":100,"step":1,"default":82,"type":"integer","whenMime":["image/jpeg","image/webp"]},"lossless":{"whenMime":"image/png","fixed":true}},
  "steps": [
    {"action":"check_permissions","input":"file","output":"separateDirectory","budgets":["bytes","pixels","time","outputBytes"]},
    {"action":"navigate","redirects":false,"timeoutMs":45000},
    {"action":"wait_for","state":"idle","require":["uniqueRoot","knownVersion","agentMode","noResult"],"remember":["workspace","inputRevision","executionId"],"timeoutMs":30000},
    {"action":"select_files","target":"source-file","input":"file"},
    {"action":"wait_for","state":"ready","require":["nextInputRevision","sameExecutionId","matchingMime","noResult"],"timeoutMs":40000},
    {"action":"set_parameter","whenMime":["image/jpeg","image/webp"],"target":"quality","ifOmitted":"verifyDefault","commit":"blur","readBack":["quality","quality-slider","effectiveQuality"]},
    {"action":"verify","whenMime":["image/png"],"effectiveMode":"lossless","absent":["quality","quality-slider","effectiveQuality","appliedQuality"]},
    {"action":"click","target":"submit","count":1,"require":["sameInputRevision","sameExecutionId","confirmedParameters"]},
    {"action":"wait_for","state":"completed","require":["sameInputRevision","nextExecutionId","matchingExecutionRevision","confirmedParameters","matchingAppliedParameters"],"timeoutMs":90000},
    {"action":"verify","targets":["result","download"],"matchRoot":["inputRevision","executionId","appliedMode","appliedQuality","outcome"]},
    {"action":"download","target":"download","recheckCurrentResult":true,"listenBeforeClick":true,"count":1,"timeoutMs":30000},
    {"action":"verify_file","require":["downloadCompleted","sameFormat","decodedDimensions","pngPixelsIfApplicable","smallerOrByteIdenticalFallback","exclusiveSave","diskReadBack","sourceIntact"]}
  ],
  "output": {"type":"file","count":1,"sameFormat":true,"sameDimensions":true,"outcomes":["compressed","unchanged"],"overwrite":false},
  "stopOn": ["permission_denied","missing_host_capability","resource_limit","invalid_recipe","unsupported_schema_version","unsupported_recipe_version","unsupported_tool","unsupported_locale","contract_version_mismatch","agent_mode_mismatch","unexpected_navigation","unexpected_network_request","ambiguous_target","invalid_input","parameter_mismatch","quality_not_applicable","input_revision_changed","execution_mismatch","stale_result","cancelled","timeout","processing_failed","download_failed","output_collision","output_verification_failed"],
  "onStop": {"cancelIfProcessing":true,"releaseTemporaryFiles":true,"closeIsolatedContext":true,"retry":false,"deliver":false}
}
```

## E. Action 类型与本地执行映射

[参考宿主](../../scripts/mcp-poc/recipe-host.mjs)实际序列化并解析项目内的 Recipe，再次校验后按 `steps` 顺序运行，按 `whenMime` 选择互斥分支。下表为[契约辅助函数](../../scripts/mcp-poc/compress-image-contract.mjs)和[本地实验室](../../scripts/mcp-poc/local-session.mjs)的映射。

| Action | SDK 处理 |
| --- | --- |
| `check_permissions` | `authorize`、`resolveQuality`、`checkDirectory`。先检查授权、能力和预算，再建立工具上下文并核对独立输出目录。 |
| `navigate` | `navigateToTool` 使用受信回环 Origin、定义中的语言路径和 mode。检查 SSR、最终地址和初始工作区。 |
| `wait_for` | `waitState`、`inspect`、`checkPicker`，读取定义中的状态和时限。允许直接观察到 completed。 |
| `select_files` | `bindFile` 使用输入槽位对应的文件和指定原生控件，随后比对实际 MIME。 |
| `set_parameter` | 用 `checkQuality` 核对默认值，显式输入通过 `setQuality` 填写和 blur，复核数字框、滑块和有效质量。 |
| `verify` | PNG 分支检查 lossless 及质量项缺失。结果分支用 `outcome` 比对两个目标和根的完整绑定。 |
| `click` | `start` 复核输入、编号、参数和可用性，仅一次 submit。 |
| `download` | `requestDownload` 再次验明当前结果，在点击前监听下载，核对事件数量与绑定。 |
| `verify_file` | `save`、`verifyBytes`、`preserved` 检查下载完成、签名、解码、尺寸、体积或原件字节及 PNG 像素，独占创建并读回。 |

## F. 查询及版本管理

`getExecutionRecipe(toolId, locale)` 只读取注册表、元数据和语言规则，查询路径没有启动浏览器、读取用户文件、数据库或网络的依赖。五语可查，其他工具一律 `unsupported_tool`。未声明语言、旧 PoC 版本、未来版本和契约不匹配均被拒绝。Playwright SDK 单独核对本机支持的版本、ID、能力及路径。

## G. 安全与授权边界

- 定义不含用户路径、内容、哈希、句柄或真实任务参数。实验室仅授权一个已登记合成文件和独立目录。权限、能力与预算不能由定义自行提高。测试限额为输入和输出各 2 MiB、1,048,576 像素、单任务 120 秒，不是产品上限。
- 浏览器使用独立上下文，禁用 Service Worker，限制 DNS 和代理出口。只放行本地指定页面的一次导航和允许的同源资源，拒绝自动重定向、上传、额外文档和非必要请求。测试 GA 使用测试标识。
- 最终 18 个浏览器场景记录 1,133 次 HTTP 尝试，1,131 次同源放行，另 2 次由负向测试主动触发并阻止。意外请求探针产生 1 条浏览器错误，计入原始记录。正常交付场景 255 次同源请求，无拒绝、错误、统计、广告、工具计数或文件上传。控制端 Worker 健康检查独立计数。
- 每次等待和交付复核文档、根和当前任务。超时尝试取消，停止后关闭上下文，不回退、不反复点击、不覆盖同名输出。失败结果不带路径。宿主错误与页面错误分开记录。

## H. 真实浏览器执行及下载验证

本地生产构建，Playwright Core 1.61.0，Google Chrome 159.0.8154.113。每行各一次真实下载。输入代次、执行编号和执行代次均为 1。所有原件保持完整，输出均通过格式、尺寸和磁盘读回检查。

| 合成证据 | 语言 | 实际参数 | 尺寸 | 输入 B | 输出 B | 结果 |
| --- | --- | --- | --- | ---: | ---: | --- |
| `jpeg.jpg` | en | 显式 65 | 320 × 192 | 166,372 | 25,904 | compressed |
| `webp-default.webp` | zh-cn | 省略，读回 82 | 288 × 176 | 40,766 | 24,652 | compressed |
| `png.png` | ja | lossless，无 Quality | 256 × 160 | 22,503 | 8,073 | compressed，逐像素一致 |
| `original.jpg` | en | 显式 100 | 320 × 192 | 2,320 | 2,320 | unchanged，逐字节一致 |

原件回退只说明交付了原件，要求严格缩小时目标未达成。实际合成文件和 `results.json` 保存于本机 `.cache/mcp-phase4/sdk-JyO2Go/`，未加入仓库。普通模式回归的 JPEG 也为 25,904 B，记录在原脚本的 `.cache/mcp-phase3/sdk-3wIuq4/results.json`。

## I. 异常场景验收

| 范围 | 场景数 | 结果 |
| --- | ---: | --- |
| 逐项缺少宿主能力 | 9 | missing_host_capability，未打开工具文档 |
| 浏览器、文件或目录未授权 | 3 | permission_denied，未选择文件 |
| 输入字节、像素、输出空间或时间预算不足 | 4 | resource_limit，预检停止 |
| PNG 带 Quality、越界整数 | 2 | quality_not_applicable、parameter_mismatch |
| 损坏 JPEG | 1 | 宿主 invalid_input，页面 unsupported_format |
| 版本或模式被篡改 | 2 | contract_version_mismatch、agent_mode_mismatch，零下载 |
| 输入代次改变、目标重复 | 2 | input_revision_changed、ambiguous_target |
| 处理中改参、实际超时 | 2 | 改参触发 cancelled，原应用值 82、有效值 73。独立 5 秒预算触发 timeout，并确认请求取消 |
| 完成后改参、下载绑定错号 | 2 | stale_result、execution_mismatch，旧件零下载 |
| 拒收下载、损坏下载件、同名冲突 | 3 | download_failed、output_verification_failed、output_collision，各收到 1 个事件，交付均为 0，冲突哨兵未变 |
| 额外请求和意外导航 | 2 | unexpected_network_request、unexpected_navigation，在回环测试内阻止 |

故障注入仅来自[本地测试脚本](../../scripts/mcp-poc/execution-recipe.e2e.mjs)。处理中控件确实禁用，测试端通过固定 input 事件模拟并发更新。损坏下载件的用例只改写测试的临时下载副本。实际业务操作不用翻译、坐标或任意脚本入口。

## J. Recipe 大小及执行效率

按紧凑 JSON 的 UTF-8 字节计量。共 9 种 Action、12 条静态步骤，每个成功案例走 11 条。可见文本为 idle 时 `body.innerText.trim()` 的 UTF-8 字节数，在浏览器中只取长度。

| 场景 | Recipe B | 可见文本 B | 主动浏览器操作 | HTTP 尝试 |
| --- | ---: | ---: | ---: | ---: |
| 英文 JPEG 显式质量 | 3,206 | 405 | 6 | 63 |
| 简体中文 WebP 默认质量 | 3,212 | 383 | 4 | 63 |
| 日文 PNG | 3,206 | 484 | 4 | 66 |
| 英文原件回退 | 3,206 | 405 | 6 | 63 |

主动操作包括导航、绑定文件、单击提交与下载。显式输入另计填值与失焦。状态轮询、属性读取、SSR 检查、事件监听和离线解码不算主动操作。额外页面截图和辅助功能快照均为 0，契约属性已足以定位与验收。没有逐场景模型用量数据，不推算 Token 节省比例。

## K. 测试结果

| 命令 | 最终结果 |
| --- | --- |
| `pnpm test:recipe` | 8/8 组，覆盖五语查询、版本、业务常量、JSON 示例、额外字段、环、非法目标与动作、空缺步骤、条件、超时、覆盖和参数负例 |
| `pnpm lint`、`pnpm typecheck` | 均退出 0 |
| `BUILD_ENVIRONMENT=production pnpm build` | 退出 0，Build ID `c571265b-3912-455c-9e7c-8b08add4ac97`，基线 `027f2c5`，`dirty: true`。保留大分块和构建插件耗时提示 |
| `pnpm test:recipe:browser` | 36/36，18 个预检拒绝和 18 个真实工具上下文，全部按预期结束 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/with-local-worker.mjs mcp-poc/compress-image --smoke` | 普通模式 1/1。只回归受影响的共享 SDK 流程 |

Node 24.18.0、pnpm 11.24.0。构建和浏览器采用测试 GA 标识 `G-WEBIFYTEST`、`NUXT_SERVER_API_ENABLED=false` 和 `NUXT_PUBLIC_SITE_URL=https://webify.tools`。Worker 运行在随机回环端口，使用一次性本地 D1。构建后细分的 PNG 拒绝码和测试宿主调整仅由本地脚本消费。扫描构建中 228 个客户端及 282 个服务端 JS/MJS 文件，均未发现 Recipe 特有动作、能力或校验字符串。

本机证据在 `.cache/mcp-phase4/`。首次 `lint.log` 退出 1，移除未用导入后 `lint3.log` 退出 0。首次 `browser.log` 退出 1，在导航后立即篡改版本时请求清理超时。稳定的篡改场景移到 idle 后，`browser2.log` 通过 34 项。增加实际超时、损坏文件和 PNG 专用拒绝码后，`browser3.log` 通过 36 项。另对初始化未完的退出路径调整关闭顺序，保持网络拦截至文档关闭。`early2.log` 单独在导航后立即篡改版本，记录版本拒绝、零下载、上下文已关闭，退出 0。其余记录见 `schema2.log`、`typecheck2.log`、`build.log`、`normal.log`。没有用自动重试或删除交付检查消除失败。

## L. 本阶段变更文件

- 新增 `app/agent/recipe.ts`、`app/agent/recipe.test.ts`，提供定义、类型、查询、校验和测试。
- 新增 `scripts/mcp-poc/recipe-host.mjs`、`scripts/mcp-poc/execution-recipe.e2e.mjs`，仅供本地验收。
- 调整 `scripts/mcp-poc/compress-image-contract.mjs`、`scripts/mcp-poc/compress-image.e2e.mjs`、`scripts/mcp-poc/agent-mode.e2e.mjs` 和 `scripts/mcp-poc/local-session.mjs`，复用正式定义和分步验证。`scripts/with-local-worker.mjs` 与 `package.json` 增加测试入口。
- 新增 `docs/mcp/EXECUTION_RECIPE_SPEC.md`、`docs/mcp/compress-image.recipe.json` 和本报告。更新 `docs/mcp/AGENT_CONTRACT_SPEC.md`。未更改 Phase 3 页面、图片处理算法或其他工具。

## M. Phase 5 接入准备情况

单工具查询与精确版本校验可作为后续只读发现的数据来源。尚未接入任何 Remote MCP Server、HTTP API、MCP SDK、WebMCP、通用 Runner 或其他工具。Playwright MCP、Chrome DevTools MCP 维持未验证。仅证明本机 SDK 对合成文件的交付，不推及生产边缘、云浏览器或任意本地目录。未提交、推送、部署或登记 Changelog。未开始 Phase 5。

## N. Token Usage

统计截止北京时间 2026-12-26 16:21:35.197。主会话以 Phase 4 用户任务开始前的最后一次统计为基线，单独加上本阶段两个子任务。累计差值与逐次用量之和已核对。Input 包含 Cached，Total 为 Input 加 Output。未计入此前阶段及截止点之后的报告收尾和回复。以下为开发用量，不用于估算单次 Recipe 的执行成本。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话 | 8,698,153 | 34,025 | 8,577,949 | 8,732,178 |
| 两个子任务 | 2,149,131 | 5,112 | 2,075,424 | 2,154,243 |
| 本阶段合计 | 10,847,284 | 39,137 | 10,653,373 | 10,886,421 |

Source 为 Codex 任务用量统计。TokenRecord ID 为 `codex-mcp-phase-4-execution-recipe-20261226`。仅用于本报告，未写入公开 Changelog 或 Token Usage。
