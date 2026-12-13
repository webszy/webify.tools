# Webify MCP — Phase 1 Browser Execution Proof of Concept

2026-12-13，Asia/Shanghai。范围为本地开发版的 **Compress Image 单图任务**。依据 [Phase 0 调查](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md)、[本地工具定义](../../scripts/mcp-poc/fixtures/compress-image.tool.json) 和 [脱敏实测记录](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json)。源码路径相对仓库根目录，行号从 1 开始。

沿用 Phase 0 的证据分级。**VERIFIED** 表示本轮观测或测量，**CODE-CONFIRMED** 表示由源码确认，**DOC-CONFIRMED** 表示有文档依据，**INFERRED** 表示推断或设计建议，**UNKNOWN** 表示证据不足。表头或段首的等级对整表或整段生效，局部标记优先。

## 1. Executive Summary

**VERIFIED**　Codex 在授权的本机 Node 交互会话中，分步调用项目已有 Playwright SDK，操作新启动的 Google Chrome。它读取本地 JSON，选择合成 JPEG，把画质设为 65，提交一次并验证独立保存的文件。输入 166,372 字节，输出 25,904 字节，解码尺寸 320 × 192。关闭两个浏览器上下文后，基线和修订版 Recipe 的输出逐字节相同，原件未变。

**INFERRED**　可继续做单图、单任务验证。最高优先级是让页面明确指出“下载属于哪次提交”。当前把画质从 65 改为 73，页面仍报告 `success`，实际还能下载画质 65 的旧字节。主机也必须有独立的落盘证明。

| 验收问题 | 判断和证据 |
|---|---|
| 1. 当前 Agent 能执行吗 | **VERIFIED** Codex 逐步决策、本地 SDK 作为浏览器接口的组合可以。**UNKNOWN** 原生浏览器 MCP、远端发现互通和其他宿主。 |
| 2. 哪些步骤可重复 | **VERIFIED** 打开规范路径、选取单图、设置和读回质量、显式提交、检测下载、独占保存和读回。修订后 SDK 验证覆盖五种语言 × 四个视口。 |
| 3. 哪些步骤需要快照 | **VERIFIED** 修订版正常路径全程未用快照或截图。基线主动读了三次工作区无障碍快照。**UNKNOWN** 仅支持快照引用的客户端。 |
| 4. 能确认本轮结果吗 | **VERIFIED** 在空工作区、单一输入、参数不变、只提交一次的隔离条件下可核对。**CODE-CONFIRMED** DOM 没有输入或执行代次。**INFERRED** 共享页面、竞态或任意恢复现场仍缺少充分证据。 |
| 5. 能确认真实交付吗 | **VERIFIED** 本组合能。原件回退、同名冲突、目录拒绝写入和浏览器拒绝下载有各自独立的判定。 |
| 6. Recipe 能降低探索吗 | **VERIFIED** 本次成功分支可省去局部快照。首版因定位不唯一中止。**UNKNOWN** 净 Token、时间和跨任务收益。 |
| 7. 必要的页面改造 | **INFERRED** 提供稳定的控件标识、就绪信号、执行与输入代次、已应用参数、过期标记、结果类型及错误和取消语义。见 §14–15。 |
| 8. 是否有客户端限制 | **VERIFIED** 禁止下载时仍能收到下载事件。**INFERRED** 网页无法替客户端授予目录权限、证明本机位置或补出磁盘读回能力。缺失时停止或交还用户。 |
| 9. 是否调整产品承诺 | **INFERRED** 保留“Discover remotely. Execute locally.”及开发中状态。明确本地处理依赖浏览器实际位置和授权，自动交付还依赖宿主核验，未变小会提供原件。暂无依据宣传全面兼容或量化节省。 |

## 2. Phase 0 Findings Verification

**CODE-CONFIRMED**　复核 [压缩页](../../app/pages/image-tools/compress-image.vue)（下称 `Page`）和 `app/processing/image-compression/`（下称 `IC/`）。与 Phase 0 最终快照 `f69b7a545abbb47855da0e5195501994724ebfd9` 对比，表内调用链无源码差异。未重复调查其余工具。

| 环节 | 本轮核对 |
|---|---|
| 身份与路径 | `app/data/tools.ts:38` 定义 `compress-image`、`image-tools` 和基础路径。`app/middleware/locale.global.ts:6`、`app/utils/locale.ts:3` 处理语言。**VERIFIED** 本机 GET `/image-tools/compress-image` 返回 301 至 `/en/image-tools/compress-image`，后者 200。 |
| 页面与输入 | `Page:26,170,320`，`app/components/file/FilePicker.vue:82,116,165`。隐藏的单选 input 在选择后卸载，`change` 会清空值。支持 chooser 和直接选择。选图只验证与解码，仍需手动提交。 |
| 格式与边界 | `IC/image.ts:11,86,108,134` 检查非空、头部签名和 MIME、PNG 块和动画、WebP 动画位、解码尺寸。页面没有声明业务级字节和像素上限。读取超时 30 秒，不能据此推断整项任务有总超时。 |
| 参数 | `Page:34,93,144,388`，`IC/image.ts:17`。JPEG/WebP 画质默认 82，整数 40–100、步长 1。数字框失焦或 Enter 时舍入并钳制，编码值除以 100。静态 PNG 无画质控件。 |
| 触发、取消、资源 | `Page:206,255,296,379`。提交快照质量、清旧结果并递增 `generation`。忙碌文字延迟 180 ms。取消会中止并回到已选择，替换会清结果及 URL、重置质量。`IC/processor.ts:67,126` 在中止时销毁 Worker。 |
| Worker | `IC/processor.ts:52,79,87`，`app/processing/worker-client.ts:36,78`，`IC/image-compress.worker.ts:31,62`，`IC/png/optimizer.ts:19`。JPEG/WebP 探测 Worker 编码，部分能力或传输异常可回退 Canvas。PNG 转移缓冲并使用单线程 oxipng。**VERIFIED** 观察到 Worker 和 PNG WASM 资源，未插桩读取内部消息。 |
| 下载与回退 | `IC/image.ts:21,30` 和 `Page:55,274,361`。仅严格变小才下载候选 Blob。否则用原 File 和原名。预览大小可能是候选值。下载通过短暂的 `<a download>` 触发，不能确认最终路径。 |
| 改参旧件 | `Page:51,62,84,214,274,428`。改参只产生重压提示，提交时才清结果。**VERIFIED** 在 Phase 0 已知“按钮可点击”的基础上，本轮进一步比对了旧下载的真实字节。 |
| 既有测试 | [Phase 0 §15.2](PHASE_0_TECHNICAL_DISCOVERY_REPORT.md#152-压缩与下载实测) 记录 JPEG 65/83、WebP 55、PNG、原件回退、取消和重选。`scripts/visual-tools-regression.e2e.mjs:34` 也覆盖压缩。它会访问本地站点之外的设计参考和其他工具，故仅复用交互方式。本次重新合成样本，大小与上轮不直接比较。 |
| 介绍页及统计 | `app/pages/mcp.vue:60,137,158` 和 `app/i18n/mcp.ts:19,57,70` 说明拟议流程、逐张处理、待验证环境。`app/plugins/analytics.client.ts:17`、`app/layouts/default.vue:10`、`app/components/tools/OpenPixel.client.vue:4` 仍允许普通压缩页统计。见 §11。 |

**VERIFIED**　差异主要来自试验条件。此次用 320 × 192 JPEG 和 288 × 176 WebP，使用固定测试预算和新目标目录，拦截开发 WebSocket，增加冲突、真实写权限拒绝与浏览器拒绝下载。未将 Phase 0 的测量值当成本轮数据。

## 3. Test Environment

**VERIFIED**　macOS 27.0.1 arm64，Node 24.19.0，pnpm 11.25.0，Nuxt 4.5.2，Nitro 2.13.4，Vite 8.3.1，Vue 3.5.40。开发服务只监听 `127.0.0.1:43138`。复制当前工作区中受版本控制的应用、服务端、依赖声明及测试所需文件，复用已安装的 `node_modules`，未带入 `.env`、个人浏览器配置或工作区输出。对比了副本和工作区中的受控应用、服务端、共享代码与原脚本。

**VERIFIED**　`NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled`、`NUXT_SERVER_API_ENABLED=false`、`NUXT_TELEMETRY_DISABLED=1`、`WRANGLER_SEND_METRICS=false`。SSR 已核对 GA 禁用值。`NUXT_PUBLIC_SITE_URL` 使用项目正式规范域名以便检查元数据。所有网页测试的实际目的地均为本机开发服务。浏览器用 `channel: 'chrome'` 和独立的非持久上下文，开启 Chromium 沙箱，阻止 Service Worker。没有连接既有调试会话。

**VERIFIED**　`scripts/mcp-poc/local-session.mjs:14,81` 在独立的离线空白页用 Canvas 生成三种格式和低质量 JPEG，另生成 22 字节伪 JPEG。单个合成输入上限 2 MiB、1,048,576 像素，串行运行。每次创建私有目录，只允许本次生成对象及其原始字节，输入只读。每个会话有独立输出目录，无目录遍历或用户文件参数。

## 4. Agent Host and Browser Capabilities

| 入口 | 证据、版本与权限 |
|---|---|
| Codex | **VERIFIED** 当前对话可调用本机终端及交互会话。`codex --version` 为 `codex-cli 0.175.0`，仅指本机 CLI。**UNKNOWN** 当前桌面端精确构建与模型快照。 |
| Playwright MCP | **VERIFIED** 当前工具清单、`codex mcp list --json` 的浏览器相关项、PATH 和项目直接依赖未见可调用的 Playwright MCP。**UNKNOWN** 其他用户配置或缓存。 |
| Playwright CLI | **VERIFIED** 未发现 `playwright-cli` 或项目级 `@playwright/cli`。项目的 `playwright-core --help` 为 1.61.0 自带命令，没有本次所需的分步上传和落盘接口。 |
| Playwright SDK | **VERIFIED** `playwright-core` 1.61.0，实际启动 Google Chrome 158.0.8127.108。可创建独立上下文、拦截请求、操作控件、选择本地文件、捕获下载、保存及访问当前授权目录。 |
| Chrome DevTools MCP | **VERIFIED** 本会话工具、CLI 配置列表和项目依赖未发现可直接使用的实例，未启动。 |
| 其他浏览器工具 | **VERIFIED** 有桌面和浏览器控制入口。**UNKNOWN** 是否能在首次导航前同时保证独立临时配置、出站拦截及目标目录核验。未用其接触现有浏览器、Cookie 或登录态。 |

**VERIFIED · Agent-driven**　内置 Node 交互工具可加载项目包，尝试启动 Chrome 时收到 `EPERM`。通过已授权的终端操作改用系统 Node 的临时 REPL，关闭历史记录。Codex 分多次发出 Locator、FileChooser、Download 调用，读取上一步脱敏反馈，再决定下一步。会话共用本地测试辅助函数负责隔离、造样、保存和核验。没有把 JSON 交给程序自动解释执行。

**VERIFIED · SDK-driven**　§9 的重复场景由固定的 `compress-image.e2e.mjs` 直接调用 SDK，按已知条件断言。它只处理本工具的测试步骤。**UNKNOWN** 原生浏览器 MCP 工具调用、真实远端发现和其他 Agent 宿主的执行能力。

## 5. Mock Tool Definition

**CODE-CONFIRMED**　[compress-image.tool.json](../../scripts/mcp-poc/fixtures/compress-image.tool.json) 是本地发现响应样本，`fixtureOnly` 为真。`scripts/mcp-poc/compress-image.e2e.mjs:12` 核对唯一工具的 ID、分类、名称、描述、规范 URL 和可用状态，来源为 `app/data/tools.ts:38`、`app/i18n/en.ts:445`、`app/utils/locale-seo.ts:5`。未建立第二份工具目录。

**INFERRED**　输入 schema 描述本地授权槽位。`$files` 长度恰为 1，`$files[0]` 绑定一个文件。画质仅在 JPEG/WebP 生效，PNG 排除该字段。`$outputDirectory` 是宿主授权范围，`$localDevOrigin` 固定绑定本机回环地址。实际文件、路径、像素、大小和选项均无需回传发现服务。完整 `outputSchema` 见 Fixture 第 54 行，实测回执见 §10。

## 6. Mock Execution Recipe

**CODE-CONFIRMED**　以下为 Fixture 的完整 `executionRecipe`，版本 `0.1.1-poc`。CSS 仅描述现有 DOM，动作名供阅读。`document` 在文档级检查，其余控件限定在 `scope`。90 秒是实验等待上限。授权、目标校验和文件写入由本机执行环境负责。

```json
{
  "version": "0.1.1-poc",
  "toolId": "compress-image",
  "executionMode": "local-browser",
  "requires": ["isolatedLocalSession", "authorizedSyntheticFile", "authorizedSeparateOutput", "localRequestsOnly", "telemetryBlocked"],
  "scope": ".compression-tool",
  "steps": [
    { "action": "navigate", "origin": "$localDevOrigin", "path": "/en/image-tools/compress-image", "redirects": false },
    { "action": "wait_for", "document": ".dockbar-border-light", "withinScope": [".transform-arrow[data-state=idle]", ".compression-picker input[type=file]"], "require": "noOutputOrError" },
    { "action": "select_files", "target": ".compression-picker input[type=file]", "value": "$files", "count": 1 },
    { "action": "wait_for", "withinScope": [".transform-arrow[data-state=ready]", "form button[type=submit]:enabled"], "require": "selectedInputMatchesAndNoOutput" },
    { "action": "set_parameter", "whenMime": ["image/jpeg", "image/webp"], "target": "#compression-quality-value", "value": "$quality", "default": 82, "commit": "blur", "readBackBoth": ["#compression-quality-value", "#compression-quality"] },
    { "action": "wait_for", "whenMime": ["image/png"], "withinScope": [".compression-lossless"], "absent": ["#compression-quality-value", "#compression-quality"] },
    { "action": "click", "target": "form button[type=submit]:enabled", "count": 1, "require": "noOutputOrError" },
    { "action": "wait_for", "withinScope": [".transform-arrow[data-state=success]", ".transform-panel:last-child .compression-preview-content[aria-busy=false]", ".transform-panel:last-child .compression-file-action"], "require": "freshResultAfterSubmitWithSameInputAndSettings", "timeoutMs": 90000 },
    { "action": "read_result", "exactlyOne": { ".compression-file-savings": "compressed", ".compression-optimized": "unchanged" }, "reject": ".compression-status:not(.compression-status-hidden)" },
    { "action": "download", "target": ".transform-panel:last-child .compression-file-action", "listenBeforeClick": true, "count": 1, "destination": "$outputDirectory", "overwrite": false, "verify": ["downloadFinished", "exclusiveSave", "diskReadBack", "sameFormat", "decodedDimensions", "pngPixelsIfApplicable", "smallerOrByteIdenticalFallback", "sourceIntact"] }
  ],
  "stopOn": ["permissionDenied", "unexpectedRequest", "navigationChanged", "ambiguousTarget", ".file-picker[data-state=invalid]", ".compression-error[role=alert]", "cancelled", "inputOrSettingsChanged", "timeout", "collision", "downloadFailed", "verificationFailed"],
  "onStop": { "cancelIfProcessing": ".compression-actions button[type=button]", "closeIsolatedContext": true, "retry": false, "deliver": false }
}
```

**INFERRED**　`freshResultAfterSubmitWithSameInputAndSettings` 在本实验依靠新上下文、空输出、单次提交、文件标题本地比对、控件回读和无变更通知近似。标题相同不证明文件相同。`.dockbar-border-light` 仅是本版 Chrome 的挂载线索，来自 `app/components/home/Dockbar.vue:221,288`。不使用统计像素判断就绪。未知版本、越权目标及不匹配的页面应停止。本阶段没有生产级 Recipe 校验器或通用 Runner。

## 7. Baseline Execution Results

**VERIFIED**　英文，1440 × 960。已知工具地址，并按要求先读过源码和 Phase 0。基线未加载本次 Fixture，采用工作区局部无障碍树和可见按钮。不存在对应用内部函数、Vue 实例或 Worker 结果的直接调用。

| 操作 | 观察 |
|---|---|
| 探索 | 仅取工作区 `ariaSnapshot()` 三次，分别用于初始控件、选图后可用参数、结果和下载；只返回筛选后的控件行。全页快照和截图均为 0。 |
| 选择 | DOM 中有一个隐藏 input。先监听 `filechooser`，再点击可见选择按钮。`isMultiple()` 为假，绑定授权合成文件，核对选中标题与提交启用。 |
| 参数与执行 | `spinbutton` 默认 82，填入 65 并按 Tab。数字框和滑块均读回 65，提交前无下载。点击一次，观察到忙碌和本轮 `success`，无错误，存在唯一 Download。 |
| 下载与文件 | 点击前订阅下载，收到 1 个事件，确认浏览器完成，再写入独立目录，读回并解码。结果见 §1 和 [记录第 21 行](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L21)。 |

**VERIFIED**　首个环境预检在 15 秒内未出现客户端挂载标记，未选文件。一次重新加载成功后，另建独立上下文开始以上测量。此预检和后续复核单列在 §13。

## 8. Recipe-guided Execution Results

**VERIFIED**　Codex 从本地 JSON 读取定义、动作、目标及约束。核对工具、版本、固定本机路径和授权后，按步骤直接对隐藏 input 使用 `setInputFiles`。本轮 JPEG 的 PNG 分支不适用。通过数字框 `blur` 提交、回读两个值、检查唯一性、确认无错误及旧输出、显式单击并等待本轮结果。

| 版本 | 观察与处置 |
|---|---|
| `0.1.0-poc` | 第 8 步三个目标的实际匹配数为 `[1, 3, 1]`。`.transform-panel:last-child [aria-busy=false]` 同时匹配外层预览、ImageLoader 和状态节点。停止并关闭上下文，下载 0 次。见 `Page:351` 及 `app/components/image/ImageLoader.vue:146,172`。 |
| `0.1.1-poc` | 改成 `.compression-preview-content[aria-busy=false]` 后重新读取定义，开新上下文从头执行。匹配数 `[1, 1, 1]`，节省提示与回退提示分别为 `[1, 0]`。确认同一输入、两个值仍为 65、无过期提示，捕获 1 件下载并核验。 |

**VERIFIED**　两版均没有调用页面快照或截图。失败版本仅附加读取目标匹配数用于诊断，未在原任务中尝试其他下载按钮。修订后是单独一次试验。没有通过权限代理跳过确认，也没有触发远程脚本、服务或 Webify 执行接口。

## 9. Test Case Results

**VERIFIED · SDK-driven**　8 个指定场景和 1 个追加对照均达到预期判定。表中每行对应一项测试，包含停止后的独立诊断或恢复动作。`passed` 表示断言成立；具体任务是否交付取决于各自的 `result`。所有主记录和恢复记录的 `originalPreserved` 均为真。

| Case / 实测记录 | 参数及实测字节 | 判定与依据 |
|---|---|---|
| [01 正常压缩](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L150) | JPEG 65，166,372 → 25,904 | `delivered / compressed`。同格式，解码 320 × 192，与交互试验的尺寸和字节数一致。 |
| [02 原件回退](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L189) | 低质量 JPEG 再选 100，2,320 → 2,320 | `delivered / unchanged`。页面提示保留原件，建议名与输入相同。独立目录中的副本逐字节等于输入，减小目标未达成。 |
| [03 修改参数](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L230) | 65 → 73。旧下载 25,904，新任务 30,115 | `stopped / stale_result`。质量 73 尚未提交。专门的负向诊断把旧下载读入临时区，与 Case 01 输出逐字节相同，不发布到目标目录。重置、重选再提交 73 后，另一份回执确认新结果。 |
| [04 更换输入](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L291) | JPEG 65 → WebP 55，40,766 → 18,776 | 旧任务 `stopped / input_replaced`。原下载、预览和错误均清除，画质恢复 82。新文件可解码为 WebP 288 × 176，排除了误交付前一张 JPEG。 |
| [05 取消](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L348) | PNG，22,503 → 取消无文件。单独重试 → 8,073 | 在本地拦住 Worker 资源请求，看到 `processing`、忙碌提示和取消按钮后点击取消。恢复 `ready` 并显示取消提示，无下载。释放请求后另行重试，得到 256 × 160 PNG。解码到 RGBA 后逐通道相同。仅覆盖这一取消时点。 |
| [06 同名冲突](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L404) | JPEG 65，目标目录预置同名哨兵 | `failed / collision`。浏览器已完成下载，最终独占创建返回 `EEXIST`，目录只有原有文件，字节未变。 |
| [07 无效输入](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L437) | 22 字节伪 JPEG。恢复后 JPEG 83，166,372 → 38,499 | `failed / invalid_input`。观察到格式错误 `role=alert`，无可用提交和下载。重新选合法文件后可用。 |
| [08 目录拒绝](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L494) | JPEG 65，处理后将本次新建的空目录设为 `0500` | `authorization_required / output_denied`。写权限预检得到 `EACCES`，未发起下载，目录为空。未提权、改回权限或改道保存。 |
| [09 浏览器禁止下载](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L527) | JPEG 65，独立上下文 `acceptDownloads=false` | `failed / download_failed`。页面处理完成，捕获 1 次下载事件，`failure()` 非空，未发布文件。由此直接区分请求与完成。 |

**VERIFIED**　[20 组矩阵](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json#L560) 按 `app/config/locales.ts:1` 覆盖 `en`、`zh-cn`、`zh-tw`、`ja`、`es`。每种语言都从本语言地址直达，再通过语言菜单切换到下一种。核对标题、选择提示、质量、无效输入、准备中、取消按钮、重新压缩、下载、改参提示、预览和无障碍标签，并执行错误恢复、长文件名、重置、原文件重选。20 次实际下载均为 25,904 字节并解码成功。

| 视口 | 1440 × 960 | 768 × 1024 | 390 × 844 | 320 × 600 |
|---|---:|---:|---:|---:|
| 实测工作区宽度，px | 960 | 720 | 342 | 272 |
| 通过的语言数 | 5 | 5 | 5 | 5 |

**VERIFIED**　检查点包含工作区居中、页面横向溢出、操作按钮边界和实际点击、输出预览尺寸、关闭控件可操作性及 Escape 关闭。保存 29 张本地截图。矩阵验证常规流程和界面状态，取消完成及原件回退的专项断言仅在英文用例中执行。

## 10. File Delivery Verification

**DOC-CONFIRMED**　本机 `playwright-core` 1.61.0 的 `types/types.d.ts:19160,19203,19232` 说明下载事件发生在开始时，`failure()` 等待下载结束，`saveAs` 复制文件，浏览器上下文关闭后其临时下载会清理。**VERIFIED**　Case 09 以及上下文关闭后的 A/B 再读回分别验证了这一边界的两个方向。

**CODE-CONFIRMED**　[本地保存与验收](../../scripts/mcp-poc/local-session.mjs#L202) 先确认来源为本地 `blob:` 和预期事件。建议名必须符合本机根据合成样本推导的固定名称。用不同于输入的私有目录，检查真实目录和类型。下载先进入全新暂存目录，验证大小、文件签名、解码尺寸、相对字节数、PNG 像素或回退字节。通过同一文件系统的 `link` 独占创建目标，随后读回目标并与已验证字节比较，复查原件和路径，最后清理暂存链接。没有直接对建议路径调用覆盖式保存。

**VERIFIED**　下表记录实际回执，`1` 表示真，`0` 表示假。`fileSaved` 只计算授权目录里的最终文件。Case 03、04、05、07 的恢复动作另有 `recovery`，与被停止的原任务分开。

| 记录 | `processingCompleted` | `downloadRequested` | `downloadCompleted` | `fileSaved` | `outputVerified` | `outputCount` |
|---|---:|---:|---:|---:|---:|---:|
| 01、02，以及四次恢复 | 1 | 1 | 1 | 1 | 1 | 1 |
| 03 未提交的新参数、05 取消、07 无效 | 0 | 0 | 0 | 0 | 0 | 0 |
| 04 已替换的旧输入、08 无权限 | 1 | 0 | 0 | 0 | 0 | 0 |
| 06 冲突 | 1 | 1 | 1 | 0 | 0 | 0 |
| 09 浏览器拒绝 | 1 | 1 | 0 | 0 | 0 | 0 |

**VERIFIED**　Case 01 的本地结果如下。

```json
{
  "toolId": "compress-image",
  "status": "delivered",
  "reason": null,
  "processingOutcome": "compressed",
  "processingCompleted": true,
  "downloadRequested": true,
  "downloadCompleted": true,
  "fileSaved": true,
  "outputVerified": true,
  "originalPreserved": true,
  "outputCount": 1,
  "originalSizeBytes": 166372,
  "outputSizeBytes": 25904
}
```

**INFERRED**　`status` 描述交付，`processingOutcome` 描述文件处理。若要求必须减小，`unchanged` 要报告目标未达成，可交给用户决定是否另存。本实验选择保存独立副本。无法验证应返回 `unverified` 或明确失败，`outputCount` 只计已验证的交付件；未知大小记 `null`。没有把所有异常和超时包装为正式协议错误。测试断言失败时脚本以非零退出，证据中的 `passed` 为假，不能推断为成功。

## 11. Security Boundary Verification

**CODE-CONFIRMED**　`app/plugins/analytics.client.ts:3,17,44` 的普通压缩页不在 GA 豁免列表。`app/layouts/default.vue:10,23` 挂载 Open Pixel，`app/components/tools/OpenPixel.client.vue:4` 生成带时间值的 GET，`server/api/stats/[tool].get.ts:18` 可增加计数。`public/ads.txt` 和 `app/components/home/AdPlacement.vue:1` 存在，未发现压缩调用链主动加载广告。开发时处理失败可能在 `Page:243`、`IC/image-compress.worker.ts:110` 写控制台异常，因此 PoC 不保存完整异常、请求体或页面日志。

**VERIFIED**　[隔离策略](../../scripts/mcp-poc/local-session.mjs#L81) 在首次导航前生效。浏览器限制域名解析及代理出口。上下文只放行固定回环地址的五语言目标路径和所需资源，拒绝非 GET、带请求体、跨源、重定向及意外路径。计数请求在本机返回空响应，开发 WebSocket 不连接服务器。请求 URL、可读请求头及控制台检查合成标记。仅在独立离线空白页生成和解码文件。网页业务操作均由正常控件完成。

**VERIFIED**　最终 SDK 9 个场景和 20 组矩阵合计 29 个页面会话，拦截 49 次打开统计请求和 29 次开发 WebSocket。观察到的广告、GA/其他分析、意外请求、合成标记命中、页面/控制台及转发错误均为 0。两次成功交互各自拦截 1 次像素和 1 次 Socket。计数不包括失败预检、独立 SSR 校验和不持久化的 D1 单测。

| 主体 | 本轮边界与后续要求 |
|---|---|
| Webify 网页和本地浏览器 | **VERIFIED** 选图后网页可读文件与名称，页面显示预览，Worker 参与处理。受观察的页面请求未显示样本外发。没有自动访问生产服务。 |
| 未来 Remote MCP | **VERIFIED** 没有运行服务器、协议请求或上传。**INFERRED** 发现仅需公开 ID、语言和受限版本字段。路径、字节、名称、预览、哈希、错误详情和本地结果不随请求发送。 |
| Codex 及模型提供方 | **VERIFIED** 交互中可见指令、源码、选择器、少量经过过滤的控件文字、项目位置、权限提示和脱敏数值。文件绑定在本机对象内，未把图片字节、预览、实际样本路径和完整快照返回模型。**UNKNOWN** 提供方留存与后台遥测。 |
| 自动化提供方 | **VERIFIED** 本机 SDK 能接触选中文件、下载路径和内容。截图另存在本地缓存。**INFERRED** 云端会话、既有登录状态或会自动上传快照的客户端需独立审查。 |
| 覆盖边界 | **UNKNOWN** 操作系统级全部网络流量、生产边缘注入、供应商策略、被篡改页面和恶意并发文件系统攻击。合成样本白名单、有限预算与独立目录不能直接外推到任意用户路径。 |

## 12. Token Efficiency Observations

**VERIFIED**　同一 Codex 对话、同一 Node 交互进程、同一 Chrome 进程、相互隔离的上下文、相同 JPEG、画质 65、英文和 1440 × 960。A 已知地址并主动探索控件，B 读取本地定义。表中“交互批次”按从导航到验证期间实际向 Node REPL 发出一组或多组浏览器操作的终端调用计数。独立读取定义的调用另列。没有独立的原生浏览器 MCP 工具调用。

| 指标 | A 基线成功 | B 首版中止 | B 修订版成功 |
|---|---:|---:|---:|
| Input Tokens | Unavailable | Unavailable | Unavailable |
| Output Tokens | Unavailable | Unavailable | Unavailable |
| Cached Tokens | Unavailable | Unavailable | Unavailable |
| Browser Tool Calls，原生 MCP | 0 | 0 | 0 |
| 交互批次，含诊断 | 4 | 3 + 1 | 4 |
| 单独读取 Fixture | 0 | 1 | 1 |
| 局部无障碍快照 | 3 | 0 | 0 |
| 全页快照 / 截图 | 0 / 0 | 0 / 0 | 0 / 0 |
| 同版任务自动重试 | 0 | 0 | 0 |
| 导航到核验或记录中止 | 35.734 秒 | 33.096 秒 | 29.799 秒 |
| 从读取定义起计 | 不适用 | 73.569 秒 | 39.240 秒 |
| 结果正确性 | 已交付 | 安全停止，0 下载 | 已交付，与 A 字节一致 |

**VERIFIED**　A 之前有一次无文件预检超时和一次重新加载。B 首版遇到定位失败，修订后重新执行一次。从读取定义起计包括交互等待，首版还包含导航前一次过长终端输入被清除并分段重发，确认当时仍在空白页。计时来自本地单调时钟，不含启动浏览器、创建上下文和开发测试代码的时间。SDK 的 `elapsedMs` 单列，包含各用例的建会话及诊断或恢复动作。

**UNKNOWN**　当前环境没有提供可归因到 A/B 或整个开发任务的真实模型用量。宿主请求中的 `progressToken` 是进度标识，未用于计费。模型快照、缓存命中与采样参数不可核实。**INFERRED**　三次工作区快照可以在本样本中省去，但两次成功执行的浏览器交互批次数相同，另有读取 Recipe 的开销。同一对话存在先验知识、顺序效应和人工修订。样本只有一对，不给出效率百分比或营销结论。

## 13. Identified Blockers

| 问题与证据 | 原因与位置 | 最小应对 **INFERRED** |
|---|---|---|
| **VERIFIED** 改参后旧文件仍可下载 | `Page:62,88,214,274` 仅在重新提交时清理。内部 `resultQuality` 和 `generation` 未绑定到可供外部核验的结果。 | 先在本机发现改参立即停止。页面提供输入代次、提交 ID、已应用参数、过期标记，自动化下载必须与本轮一致。 |
| **VERIFIED** 取消后回到 `ready`，错误分支也可能回到 `idle` / `ready` | `Page:51,186,234,255`，`app/components/tools/TransformToolLayout.vue:4,33` 的箭头仅有四种视觉状态，且 `aria-hidden`。 | 在工具根节点另行暴露明确终态和短错误码，保留本地化消息。 |
| **VERIFIED** 初版结果选择器匹配 3 项 | 输出内容和两个内部加载节点共用 `aria-busy`。定位见 §8。 | 已在 Fixture 限定容器。正式适配优先给结果区域和按钮唯一 ID，不依赖结构顺序。 |
| **VERIFIED** 开发服务首次加载偶发未挂载 | 首次预检累计 811 次转发或浏览器错误计数。另一次无文件重启试验复现 200 但无挂载，记录到 403 次传输异常，数字为次数，非 HTTP 状态码；重复打开 1.539 秒后挂载，错误为 0。`local-session.mjs:110` 与 `Dockbar.vue:221`。 | 已将测试转发限制为同时 12 个请求并释放响应。新启动服务后，首个用例 7.787 秒内完成，随后全部通过。**UNKNOWN** 早期异常的底层原因和复现概率。将来应由压缩页提供自身就绪信号。 |
| **VERIFIED** 原件与候选可能不同 | `Page:276,369,371` 用候选大小展示，但可下载原件。 | 明示 `compressed` 或 `unchanged`。本机校验文件体积或逐字节相等，始终禁止覆盖。 |
| **VERIFIED** 无权保存、冲突、浏览器拒绝 | `Page:282` 只能请求下载。`local-session.mjs:202,228` 和 `compress-image.e2e.mjs:257,281,290` 捕获 `EEXIST`、`EACCES` 或浏览器失败。 | 能力检查前置，保存时再检查。不能独占创建、读回或证明完成时向用户说明缺口。网页无权提升客户端权限。 |
| **VERIFIED** 普通工具页会尝试计数 | `app/layouts/default.vue:23`、`OpenPixel.client.vue:4`。本轮靠隔离服务和拦截器排除副作用。 | 真实执行入口须在首个请求和首段脚本前落实独立的无广告、无非必要统计策略。 |
| **UNKNOWN** 原生客户端是否可以复现 | 当前可用的接口见 §4。未验证只提供快照引用的客户端能否选择隐藏 input、等待当前任务、识别落盘。 | 以每一种实际授权组合单独验收。缺少必要动作则降级为操作说明或用户接管。 |

**VERIFIED**　环境准备阶段，直接运行 pnpm 时它试图校验临时副本的依赖目录，被符号链接安全检查阻止。改用离线设置复用已安装包，没有安装或删除依赖。首次隔离单测遗漏 `docs/changelog-pending.json`，补齐副本后 238 项全部通过。D1 单测最初因沙箱禁止监听回环地址失败，通过授权后用无远端绑定、不持久化的本机实例重跑通过。上述问题未改动业务源码。

## 14. Agent Contract Draft

**INFERRED · 仅设计草案**　建议在现有 DOM 上加非视觉属性。以下名称均为候选，未接入生产页面。

| 所有者 | 候选属性或值 | 约束 |
|---|---|---|
| 公共 FilePicker | `data-agent-id="source-file"`、`choose-file` | 由使用方传入语义 ID 并转发至真实 input 和触发按钮。保留 `accept`、`multiple`、`disabled` 和现有授权行为。 |
| 公共 TransformToolLayout | `data-agent-id="input-panel"`、`output-panel`、`controls` | 只标区域。业务终态由工具页维护。 |
| 压缩页根节点 | `data-agent-tool="compress-image"`、`data-agent-state`、`data-agent-error` | `mounting → idle → reading → ready → processing → completed`，另有 `stale`、`cancelled`、`error`。就绪后才显示 `idle`。保留现有视觉箭头。 |
| 压缩页控件 | `data-agent-id` 取 `quality`、`quality-slider`、`submit`、`cancel`、`replace`、`download` | ID 在工具作用域内唯一。预览的操作使用不同作用域。翻译继续负责可见文字、ARIA 和提示，控件定位不依赖译文。 |
| 压缩页提交和结果 | `data-agent-input-revision`、`data-agent-execution-id`、`data-agent-applied-quality`、`data-agent-outcome` | 页内临时序号，只需在本页单调更新。结果和下载控件与同一提交绑定。PNG 使用 `lossless`，输出 `compressed` 或 `unchanged`。 |
| 本地宿主 | 本地权限、文件绑定、下载回执和 §10 的结果对象 | 只有宿主能确认文件交付。禁止把路径、文件名、文件摘要、预览、Blob URL 或跨会话标识放入新属性。 |

**INFERRED**　提交前记录输入代次、现有执行序号和读回的规范化参数。提交后必须观察到更新的执行序号，允许快速任务直接完成。只在当前输入、执行序号、已应用参数和下载绑定全相同，结果未过期、无错误时继续。点击前重新核对，保存后再次核验。输入替换或重置时递增输入代次，令旧结果失效。修改质量立即标记 `stale`。取消和错误保留本轮 ID 与明确终态，下一次提交前不复用。建议的简短错误码包括 `invalid_input`、`unsupported_format`、`processing_failed`、`download_failed`。

**INFERRED**　通过属性和现有插槽转发可维持当前布局及正常用户操作。普通界面可以保留现有“重新压缩”提示。自动化操作只接受本轮有效结果。不要在公共组件内推断压缩参数、回退或保存状态。先验证本工具，再根据第二个真实流程决定哪些字段值得共享。

## 15. Minimal Required Page Changes

**INFERRED**　按误交付风险排序，建议的首轮改动限定在以下位置。

1. `Page:34–65,144,206,227,255` 复用现有质量快照和异步代次，补充可观察的输入代次、提交 ID、已应用参数、结果类型、过期及取消状态。不能从下载按钮存在推导新任务完成。
2. `Page:274,300,320,365,379,424,432,439` 标识工具、就绪、错误、主操作和预览操作，明确当前可供自动化交付的目标。下载前拒绝与执行 ID 或参数不匹配的结果。
3. `FilePicker.vue:165` 和 `TransformToolLayout.vue:26` 只在确需穿透隐藏 input 或标识面板时提供可选属性。可先在压缩页已有包装节点内验证，避免批量触碰其他工具。
4. 广告与统计隔离、文件授权和磁盘证明分别由页面入口策略及本机宿主承担。无需改变压缩质量算法、Worker 协议、用户文件路径或现有工具路由。

## 16. Recommended Phase 2 Implementation

**INFERRED · 未执行**　优先验证一个有明确授权的真实客户端和最小页面契约，仍以单图压缩为范围。

1. 先在本地无广告环境实现 §15 的最小信号，复跑 01–09。增加同名同尺寸换图、任务中改参、取消后迟到结果、快速重复提交和下载中断。门槛是无过期交付、无覆盖、拒绝时无越权。
2. 选择能证明浏览器运行位置的一个原生客户端。先确认权限、出站和保存能力，再用同一份逻辑变量和合成样本验证。只能点击时，产品应提供手动保存提示和待确认状态。
3. 若以上条件满足，再另行验证发现协议与真实宿主联动。发现侧仅接触经过允许的公开信息，客户端负责本地绑定。独立对话、随机顺序、相同模型和可归因用量齐备后，再评估 Token 成本。

**UNKNOWN**　没有验证远端协议、生产边缘、其他浏览器、批量文件、真实目录授权、部分写入恢复或任意恶意输入。当前介绍页应继续保留“开发中”和“待验证”。本轮到此为止。

## 17. Modified Files and Test Evidence

**VERIFIED**　本任务增加以下五个文件。

| 文件 | 用途 |
|---|---|
| [scripts/mcp-poc/fixtures/compress-image.tool.json](../../scripts/mcp-poc/fixtures/compress-image.tool.json) | 仅用于测试的单工具定义、参数与输出 schema、完整声明式 Recipe |
| [scripts/mcp-poc/local-session.mjs](../../scripts/mcp-poc/local-session.mjs) | 隔离浏览器、网络限制、合成样本、受限文件绑定、独占保存与核验 |
| [scripts/mcp-poc/compress-image.e2e.mjs](../../scripts/mcp-poc/compress-image.e2e.mjs) | 固定 SDK 测试、负向诊断、回执断言和多语言视口矩阵 |
| [docs/mcp/PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json](PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json) | 脱敏交互实测、各场景与恢复回执、矩阵结果和检查统计 |
| [docs/mcp/PHASE_1_BROWSER_EXECUTION_POC_REPORT.md](PHASE_1_BROWSER_EXECUTION_POC_REPORT.md) | 本报告 |

**VERIFIED**　沿用仓库 `scripts/` 测试布局。未改生产页面、算法、登记表、广告或统计代码、依赖和锁文件。现有 `AGENTS.md`、Changelog 相关工作、Phase 0 报告及 `output/pdf/` 保持原状。未部署、暂存、提交或推送。未创建服务、SDK、通用 Runner 或生产 Manifest。

| 检查命令 | 结果 **VERIFIED** |
|---|---|
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 通过。构建有 Vite 大分块和插件耗时提示。检查构建目录未发现 PoC 文件名及测试专用标记。 |
| `pnpm test:unit`、`pnpm test:components` | 238/238、22/22，包含 catalog 与组件测试 |
| `pnpm test:analytics`、`pnpm test:tool-stats` | 5/5、7/7。后者使用本地临时 D1 和进程内请求，浏览器计数请求始终拦截 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --matrix` | 9/9 个场景达到预期，20/20 组语言和视口通过。详见 §9 |
| `pnpm check:seo` | 303/303 页及语言组合、512/512 条重定向、14/14 无效地址、295 条规范 URL。五语言压缩页元数据、H1、OG、索引、canonical 和 hreflang 通过 |
| `pnpm check:geo` | 295/295 个 SSR 用例，220 项工具说明。压缩页有 `WebApplication` 和 `BreadcrumbList`。只在副本重生成 llms，结果与仓库逐字节相同 |
| `pnpm check:llms`、`pnpm test:llms` | 同步校验通过，9/9 个测试通过 |
| 直接 GET 四份发现资源 | Sitemap、robots、两份 llms 均为 200。XML 解析成功，robots 指向规范 Sitemap。两份 llms 为 UTF-8 纯文本，简表 65 个链接均指向清单或索引资源。完整清单与 Sitemap 均为相同的 295 个唯一地址，含全部五条压缩路径 |

**复测方法**　使用本机已有 Chrome 和项目依赖。在不含 `.env` 的临时项目副本中保留 `app`、`server`、`shared`、`scripts`、`public`、配置及测试所需的 `docs/changelog-pending.json`、`drizzle` 等。复用项目已装依赖，不连接个人浏览器。若使用本次的依赖符号链接方式，仅在临时会话设置 `pnpm_config_verify_deps_before_run=false`、`pnpm_config_offline=true` 和 `pnpm_config_pm_on_fail=ignore`。开发服务按下列设置运行，确认实际监听地址及 SSR 配置后再运行测试。正式域名仅作 canonical 预期值。

```sh
export NUXT_TELEMETRY_DISABLED=1 NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled
export NUXT_SERVER_API_ENABLED=false WRANGLER_SEND_METRICS=false
export NUXT_PUBLIC_SITE_URL=https://webify.tools
pnpm dev --host 127.0.0.1 --port 43138 --no-fork
```

在另一终端执行 SDK 用例。下列发现校验在副本中按顺序执行，保持开发服务运行。脚本的导航地址锁定回环服务，若挂载失败、来源不匹配或发现异常流量，停止该次操作。不要改成生产地址。

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --matrix
pnpm check:seo http://127.0.0.1:43138 https://webify.tools seo.json
pnpm check:geo http://127.0.0.1:43138 https://webify.tools geo.json
pnpm check:llms
pnpm test:llms
```

**VERIFIED**　交互试验与 SDK 命令分开。复核交互试验时，按 §7–8 在可信本地 Node 会话导入 `createLab()`，用 `lab.session()` 分别创建两个上下文。只把 `await trial.input(lab.files.normal)` 的返回值用于本机文件选择，按本次选择器和步骤自行调用浏览器接口。下载后以 `lab.save` 核验，关闭 `trial` 和 `lab`。不要输出文件对象或字节到对话。脚本复跑无法重现模型思考时间或替代交互试验。

**VERIFIED**　项目本地缓存 `.cache/mcp-phase1/` 保留 `interactive.json`、`restart.json`、`inventory.json`、`seo.json`、`geo.json` 和检查日志。最终运行目录 `sdk-q1j0OC/` 含 `results.json` 和 29 张本地截图，包括 `en-1440-empty.png`、`zh-cn-390-result.png`、`ja-768-result.png`、`es-320-preview.png`。这些缓存和操作系统临时目录内的样本不属于源代码交付物。后续运行会创建新目录。

### Changelog

| 字段 | 值 |
|---|---|
| Update | Webify MCP Phase 1 Browser Execution PoC |
| Related tools | Compress Image |
| Development completed | Yes，2026-12-13，本地 PoC、测试和报告 |
| Changelog date (Asia/Shanghai) | N/A |
| Changelog recorded | No，按 `AGENTS.md` 仅新增工具登记。本次没有新增工具 |

### Token Usage

| 字段 | 值 |
|---|---|
| Input | Unavailable |
| Output | Unavailable |
| Cached | Unavailable |
| Total | Unavailable |
| Source | Unavailable |
| TokenRecord ID | N/A，未建立记录 |
