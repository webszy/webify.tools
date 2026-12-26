# Webify Project Recovery 02.4 — Test Reliability

2026-12-26，Asia/Shanghai。**本地必需验收 PASS**。仅覆盖本阶段测试可靠性。可选 FlowCraft 参考 **BLOCKED**。没有向线上发起冒烟测试，没有提交、推送、部署、创建工作流、启动 MCP Phase 3 或登记公开更新。

## A. Git 基线

- `main`，`c819906975d727497bbc542d550bcebd9a800900`。父提交 `561fe5e`、`2191c71`。与本地 `origin/main` 左右独有提交 0/0，未刷新远端。合并前的分叉已解决。没有独立 02.1 报告，不推断生产版本。
- 开始时无暂存或冲突。19 份已跟踪修改涉及 02.2 文档元数据、llms 生成物、02.3 两类离线实现与测试。9 个未跟踪条目包括 `.openidea/`、三份报告、文档元数据 PDF 测试和夹具目录、三个离线 TS 文件。完整清单在证据目录 `baseline`。核对初始 27 份文件摘要，26 份未变，仅继续修改 `scripts/sensitive-redactor-offline.e2e.mjs`，保留原有禁用 HTTP 缓存、离线 Worker、命名和长文本验证。
- 重新核对 [Recovery 01](PROJECT_RECOVERY_01_REPORT.md) 第 13–17、23 节和问题表、[02.2](PROJECT_RECOVERY_02_2_REPORT.md)、[02.3](PROJECT_RECOVERY_02_3_REPORT.md)、AGENTS、package scripts、测试规范和代码。CodeGraph MCP 未提供，已用已建索引的 `codegraph explore` 及源文件复核。前序结论与本轮复跑分列于 G。
- 仅为验证真实索引检出，暂存 `.gitignore` 和 `sample.log`。其他文件留在工作区。旧 HEAD 和远端仍不含新样本。后续合入时需连同 F 的脚本、可执行位与前置离线源码一起提交。

## B. 问题修复详情

### REC-008　缺失合成样本 · 本地解决

`*.log` 忽略了生成器要求的 LOG。`app/processing/redaction/hardening.test.ts` 动态读取 `sample.格式`，格式审计、脱敏综合、交互与离线套件也需要它。主树修复前 43/44，失败为 ENOENT。保留全局规则，仅白名单放行 `!/app/processing/redaction/fixtures/sample.log`。由同目录已跟踪 `source.txt` 按 `generate.mjs` 的 CRLF、UTF-16LE、BOM 规则还原，未采用开发日志。356 字节，SHA-256 为 `ac90c2237d1beaacc35ebcf5de5bb0c1684504e917cf55ae552a2a6bda4cd8a2`，符合 `manifest.json`。纯索引副本与工作版本均 44/44、9 格式 × 2 策略导出重读 18/18。两个独立断网入口各下载重读 9 份。

核对 `git ls-files` 与引用、绝对路径和历史输出目录。索引内 fixtures 目录共 53 份文件，含说明、许可证、生成器、协议与样本，并非 53 份数据。逐份与隔离检出比对摘要。额外的 02.2 PDF 样本和对应测试均未跟踪，未复制到验收副本。没有将该测试计入本轮通过数。现有 Face Blur 原脚本依赖带来源说明的 NASA 真实照片，本轮没有使用、改写或新增这类输入。未发现本阶段所测入口还需手工生成输入或先运行另一测试。其他套件遗留平台约束见 D、H。

### REC-010　环境与模拟边界 · 本地解决

- `scripts/lib/local-e2e.mjs` 提供实际请求地址、canonical、输出目录、Chrome 及清理入口。拒绝非回环、凭据、路径、查询串，入口健康检查不跟随重定向。新 Context 无登录、旧 Cookie 和存储依赖。Chrome 禁用外部解析并限制代理出口。默认在 `.cache/e2e` 使用独立证据目录，保留显式目录参数。`scripts/lib/chrome-macos.sh` 仅在 macOS 处理 Chrome 标准错误管道。
- `video-mute.e2e.mjs` 原先把本地 canonical 当成固定真值，且要求特定 Mac 工具和应用路径。现按站点配置断言五语 SSR，使用 Node 创建超限文件，等待水合，核对真实下载轨道、格式、取消恢复、窄屏及文件名泄漏。开发与生产构建均通过，验证期间 canonical 为 `https://webify.tools`，请求只发向本机。
- `sensitive-redactors.e2e.mjs` 在空白页提前读剪贴板曾抛 TypeError，现先安装上下文错误监听，再检查安全上下文及 API，并在工具页要求可用。`sensitive-redactor-interactions.e2e.mjs` 区分真实读写与人为延迟的成功/拒绝。综合 45 项、交互 7 项通过。`sensitive-redactor-format-audit.mjs` 不再默认写历史审计目录。
- `sensitive-redactor-release.e2e.mjs` 从原来 GA 关闭时必等到超时，改为核对运行时配置。开启测试 ID 时要求应用发起脚本请求，关闭时显式加载第三方隔离探针，仅模拟匹配的 GA JS 响应。两种配置各 8 项通过。检查新文档、敏感标记、请求、日志、存储、实际 CSV/XLSX/DOCX 导出与取消。`sensitive-redactor-offline.e2e.mjs` 使用真实 SW、关 HTTP 缓存、断网和重载，未使用请求路由伪造缓存命中。文件算法、下载事件及结果均未替换。**这些结果不证明生产 GA 或全部线上隐私行为。**

### REC-011　SVG Animation Presets · 本地解决

01 记录页面未收到 `/_nuxt/builds/meta/<buildId>.json` 就断网，触发 ERR_INTERNET_DISCONNECTED / NUXT_E5002。`scripts/svg-animation.e2e.mjs` 现在确认水合完成、当前构建 ID 对应的同源清单成功响应和资源计时 responseEnd，再等待预览文档、真实动画与稳定暂停状态。Nuxt 清单属于宿主页，导出文件没有 SW 注册或预缓存前提。独立离线 Context 从磁盘打开下载的 SVG 和 HTML，核对 Chrome 离线、动画 running、减少动态效果、零额外请求，另测 img 像素变化、CSS 与安全样本。保留宿主页错误断言。文件选择和下载先注册事件，失败也关闭临时 HTTP 服务。无需更改产品。连续三次均 6 组功能和 20 组布局通过，首败见 C。

### REC-012　视觉检查 · 核心解决，外部参考 BLOCKED

`scripts/visual-upgrade.e2e.mjs` 和 `scripts/visual-tools-regression.e2e.mjs` 原来在启动前读取固定的 FlowCraft clone 和 CSS。现在独立核验 Webify 首页、搜索、Dock、溢出、控件可见性、工具状态、真实下载以及发现文件。五语 35 个首页视口、工具报告 21 项通过，外部主机或异常响应为零。保留原输出目录参数，未覆盖历史截图。`scripts/visual-reference.mjs` 独立读取用户提供的本地快照，缺失或不完整时报 BLOCKED，采集成功仅返回 CAPTURED，需人工比较。本机未提供，退出 2。未宣称像素一致或设计相似。

### REC-026　测试进程、网络和 Worker · 本地解决

1. 01 的 Document Viewer 首次 Vite 预构建同期出现水合告警、Dock 超时。开发版先等待 Vite/Nitro 启动，正式构建单独验收。`scripts/mcp-poc/{locale-continuity,result-validity}.e2e.mjs` 先等水合退出再查 Dock。首次 dev 冷启动与预热对照各 5/5，冷启动日志确有 Markdown 等依赖优化。历史因果仍属推断，未改 Nuxt 配置。
2. 01 的四条传输异常曾在最后一次检查后写入。`scripts/mcp-poc/local-session.mjs` 保留请求白名单、禁止重定向及零重试，约束同源并发、避免跨操作复用旧连接，失败响应只处理一次。先释放等待中的 Worker，等待路由完成，再关 Context、重新断言异常计数并复制结果。收尾超时抛错。以上两份脚本和 `compress-image.e2e.mjs` 均读取最终快照。构建版先验证 modulepreload 对应 DOM 链接，单独统计真正发起的 Worker 请求，取消场景仍严格要求 1 次。合成文件和临时输出随实验结束删除。
3. `scripts/lib/local-worker.mjs`、`scripts/with-local-worker.mjs` 先应用独立本地 D1 迁移，动态端口，独立注册表、持久化目录。等待 Ready、实际统计 API 返回可解析的 200，再启动子进程，成功后再查 API。正常和失败均停止 Wrangler，等待关闭、删除专属目录。主动 SIGINT 的 130 与意外退出分开判断，逾时终止也算失败。进程隔离保证子脚本异常不会绕过父进程清理。由实际配置抽取必要绑定与路径，跳过 Wrangler 二次打包，直接装载 278 个 Nitro ESM 模块，不启动 esbuild 文件监听。即使父命令退出码为 0，捕获到致命错误、死锁或未处理拒绝也会失败。第三方运行时仍可能发生独立故障。
4. 01 曾遇到 Chrome 退出耗时。此次在独立测试中实际观察到 Chrome 已退出，Crashpad 和 GoogleUpdater 仍持有同一 stderr 管道。仅加浏览器开关未解决。macOS 启动器将 Chrome stderr 写入独立临时文件，浏览器结束即回放到 Playwright，并返回原退出码、删除文件。不改用户浏览器或更新进程。`scripts/local-e2e.test.mjs` 模拟 setup 抛错和真实 Playwright 等待超时，验证断开、Context 为零、端口拒绝连接与目录消失。Face Blur 本身沿用 01 记录，未据此宣称复测其素材。


## C. 可重复性验证

### 隔离取材与安装

验证环境 macOS arm64，Node 24.18.0、pnpm 11.24.0、Nuxt 4.5.2、Playwright Core 1.61.0、Google Chrome 159.0.8154.113、Wrangler 4.114.0。安装使用已有 pnpm store，未拷贝 node_modules，未改变 lockfile。两个新目录都排除 `.env`、`.dev.vars`。离线冻结安装清空其余环境后显式注入 PATH、HOME、CI、TMPDIR 和测试配置，未用真实生产密钥。

- **只含索引的副本**。`git ls-files -z -- ':!.env' ':!.dev.vars'` 送入 `git checkout-index --prefix="$C/index/" -z --stdin`。没有任何本机未跟踪样本，53/53 摘要一致。`pnpm install --frozen-lockfile --offline` 在受限沙箱首次无法打开 pnpm store SQLite，授权使用相同缓存后安装 1055 包、下载 0。按索引原脚本复测脱敏和格式审计，原脚本显式指定新输出目录。
- **当前修复副本**。同法独立检出和冻结安装，叠加已跟踪的 app、public、scripts 本地差异，只额外带入 02.3 的 `app/composables/useOfflineAvailability.ts`、`app/processing/offline-controller.ts`、`app/processing/redaction/worker.ts` 以及 F 中新测试源码。未带入历史截图、未跟踪夹具、.openidea、原 .cache 或构建物。生产构建 ID `f2f456e5-d7ff-4571-aa02-a9a950d4b0a5`。各套件独立 Node 进程、Chrome 上下文和证据目录。构建和本地服务器是显式前提，无需先执行其他测试。
- **网络边界**。开发服务 `127.0.0.1:48742`，复用构建服务 `127.0.0.1:48741`，受管服务使用动态回环端口。正式域名仅供元数据比较。字体、图标、FFmpeg、PDF、Worker 等使用本地构建资源。所测核心工作流无需广告、FlowCraft、外部字体、第三方 API 或实际统计服务。启用的 GA 替身仅在隔离用例内。MCP 测试保留拦截计数像素和统计列表，拒绝非 GET、意外路径、重定向、广告及外部统计。它们不能证明生产无流量。Wrangler 自身曾提示可用新版本，托管入口关闭遥测及版本横幅。这是工具层的可选行为，未将整个宿主机称作断网。无 pnpm 缓存的机器安装依赖仍需包源。
- **本机证据**。`.cache/project-recovery-02-4/` 处于 Git 忽略范围。`runs` 记录标签、退出码、整秒墙钟耗时，`results/<标签>/run.log` 保留输出、JSON 和截图，MCP 原件在各自 `raw/`，汇总为 `network.json`。`baseline`、`before.sha`、`fixture-sha`、`index-*.log`、`install.log`、`dev.log`、`worker-build.log`、`migrate.log`、`reference.log` 与 `matrix2-sample.log` 留作追溯。不提交运行日志、截图或用户目录。仅删除本次工作区和临时服务状态。

### 独立执行和连续验证

下表每一列都是新的进程，无自动重试。重复执行的入口只在 E 中计一次。三次通过表示此轮未再复现。对动画、网络收尾、Worker 取消和启动器分别验证，未以三次结果推断没有其他偶发失败。

| 流程 | 第一次 | 第二次 | 第三次 | 核验 |
|---|---|---|---|---|
| SVG，固定构建服务 | PASS 48s | PASS 48s | PASS 48s | `svg-verified-1..3`，每次 6+20，文件真实离线 |
| SVG，独立构建服务 | PASS 73s | PASS 63s | PASS 58s | `done-svg-1..3`，每次 6+20，最终启动器另测 46s |
| 四工具五语矩阵 | PASS 53s | PASS 47s | PASS 64s | `stable-2..4`，每轮 20 份最终快照。本地资源 2191/2188/2192，异常均为 0 |
| 压缩取消与交付 | PASS 109s | PASS 69s | PASS 15s | `done-agent-1..3`，每次 16 个场景，首轮另有 20 个布局/语言组合 |
| 最终启动器下的压缩 | PASS 55s | PASS 13s | PASS 13s | `mac-contract`、`mac-agent-2..3`，同样的场景与矩阵划分 |
| 资源释放 | PASS 8s | PASS 9s | PASS 13s | `mac-close-1..3`，每次 4 项，含预期失败和超时断言 |
| 最终 ESM 服务清理 | PASS 8s | PASS 11s | PASS 10s | `esm-close-1..3`，每轮均 4/4 |
| 最终 ESM 四工具五语矩阵 | PASS 55s | PASS 50s | PASS 44s | `esm-matrix-1..3`，每轮 20/20，本地资源 2193/2193/2188，每轮拦截 50 次计数请求，错误、拒绝、敏感标记、广告、外部分析均为 0 |

### 首败和异常日志

- 01 原报告中的 GA、空白剪贴板、canonical、FlowCraft、预构建、尾部计数和 SVG 清单问题均作为历史记录。02.3 的离线结果未替代此次复跑。修复前 `before-redactor.log` 仍有 1 项失败。
- `svg-1` 5s，暂停仍有一帧待处理，66.72 与 49.92 不等。改等 paused 且 pending 为 false，保留严格相等。`svg-final-1/2` 分别 51s、48s，空 D1 上统计请求 503。迁移临时 D1 后 `svg-final-3` 58s 通过，再重新开始独立的连续验证。未过滤 503。
- `agent` 12s，构建版两个同名请求导致 2 ≠ 1。`agent-probe` 8s、`agent-headers` 6s、`agent-load` 6s 保留诊断失败。页面在选文件前已有同名 modulepreload。证明来源后，仍要求点击触发的请求严格为 1。
- 早期平台代理启动探针超过 7 分钟未返回，单独结束，不计为通过。`worker-cli` 2s 首次错误地把主动 SIGINT 返回的 130 当成崩溃。之后仅接受由管理器主动停止的正常退出或中断，异常会向上传递。
- `network-1/2/3` 65s 通过、188s 失败、55s 通过。第二次日语 Video Contact Sheet 出现 socket hang up 和 ERR_FAILED，保存失败图后卡住，终止该轮独立 Chrome。`matrix-1/2/3` 54s 通过、200s 中止、101s 通过。第二次虽已有 20 条结果，旧进程等管道未退出，按失败记。
- `done-network-1/2/3` 11s、61s、87s 全部失败。依次出现重复 abort 已处理的 route 并引发未处理拒绝、Wrangler ProxyController 报 Network connection lost 并返回本地 JS 500 后退出、日语页面 socket hang up 后水合超时。首轮遗留的独立 Wrangler 已核对端口后终止。修复包括隔离注册目录、子进程失败传递、请求只回复一次、并发限制到六条及完整清理。无法把第三方代理内部断连唯一归因于某一项。
- `stable-1` 150s，Chrome 后台进程仍占 stderr，20 项完成后终止等待中的测试子进程，父进程收到失败并清理。改用 macOS 独立管道后重新开始三次。未更改系统更新设置。最终环境清理见 E。
- `done-red` 91s 的脚本退出码为 0，45 个场景执行后，esbuild watcher 却打印 `all goroutines are asleep - deadlock!`。人工复核判为失败，不计入通过。直接使用 `--no-bundle` 的首次启动探针 `nobundle` 1s 缺失 `chunks/nitro/nitro.mjs`。临时配置加入 ESM 分块规则后 `chunks` 2s 通过。最终 `esm-red` 93s、`esm-offline` 9s、`esm-ga` 18s 和六轮资源及矩阵验证核对应用层结果与完整结束日志。
- 其他提示包括 Node 的 TS 实验特性、Nuxt devtools 插件、构建块大小及插件耗时。开发版独立静音检查中的未迁移计数服务记录两次 `count unavailable`，不作为统计功能通过证据。正式构建回归使用有迁移的临时 D1 并检查健康状态。

## D. Test Inventory

逐项比对 package.json 66 项 scripts，全部 40 个 `test:*`、3 个 `check:*` 均有入口，另含 lint、typecheck、build、生成器检查、数据库与部署预检。用实际命令展开通配符，核对 97 份已跟踪单测文件、02.2 未跟踪 PDF 测试和本轮新增生命周期测试，共 99 份。37 份 `*.e2e.mjs` 全部映射。19 份未被原 package scripts 覆盖的已跟踪单测按模块合并列出。以下包含聚合、子集、辅助入口和当前空缺，不把行数当测试通过数。

`dev`、`preview`、`preview:worker`、`generate` 属于启动/生成。`postinstall`、`copy:pdfjs`、`copy:ffmpeg`、`copy:mediapipe`、`cf-typegen` 是准备步骤。`db:generate`、`db:studio`、`db:deploy-local`、`db:deploy`、`db:seed:generate`、`db:seed-local`、`db:seed`、`deploy` 为操作命令，不作为测试运行。辅助库、别名加载器和样本生成器随其调用方验收。

**命令约定**。在仓库根目录执行，`N` 是以下 shell 函数，`$O` 每次使用新的可写目录。D 为 dev，W 为本机构建 Worker，D/W 可任选，建议构建表示本轮或历史用 W 验证。S 只作 canonical 值，T 指 `WEBIFY_TEST_ORIGIN`，C 为可选 `CHROME_PATH`。mac 指脚本依赖 Mac 版应用路径，FF 指 ffmpeg/ffprobe。环境列未特别说明均无需生产凭据。外网列表示测试逻辑必需的网络，不涵盖初装、浏览器更新或未隔离时可能发出的可选流量。CI 条件项需预置对应程序、限制出口、准备本地环境并分配独立输出。旧脚本的 `$D/$W` 也必须使用回环地址。

```sh
N() { node --experimental-transform-types --import ./scripts/alias-register.mjs "$@"; }
D=http://127.0.0.1:48742
W=http://127.0.0.1:48741
S=https://webify.tools
O=$(mktemp -d)
export NUXT_PUBLIC_SITE_URL="$S" WEBIFY_TEST_CANONICAL="$S" WEBIFY_TEST_ORIGIN="$W"
export NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled NUXT_SERVER_API_ENABLED=false NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
# 全新、无 .env / .dev.vars 的源码副本
pnpm install --frozen-lockfile
pnpm build
# 任选一个独立套件，使用动态回环端口，无需提前启动 W
N scripts/with-local-worker.mjs svg-animation "$O/svg"
N scripts/with-local-worker.mjs sensitive-redactor-offline "$O/file" file --no-http-cache
N scripts/with-local-worker.mjs sensitive-redactor-offline "$O/text" text --no-http-cache
WEBIFY_TEST_MOCK_GA=1 N scripts/with-local-worker.mjs sensitive-redactor-release "$O/ga"
N scripts/with-local-worker.mjs mcp-poc/result-validity --matrix document-viewer file-text-count convert-image video-contact-sheet
```

若使用表中直接调用，另开终端启动 `pnpm dev --host 127.0.0.1 --port 48742 --no-fork` 或先 `pnpm exec wrangler d1 migrations apply DB --local --persist-to "$O/state"`，再以同一目录启动 `pnpm exec wrangler dev --local --ip 127.0.0.1 --port 48741 --persist-to "$O/state" --var NUXT_PUBLIC_GA_MEASUREMENT_ID:disabled`。使用后停止自己启动的服务。CLI 地址优先于 T，其次 `WEBIFY_TEST_PORT`，普通脚本默认 3001，原 MCP 兼容默认 43138 且限定 IPv4 回环。canonical 按 `WEBIFY_TEST_CANONICAL`、`NUXT_PUBLIC_SITE_URL`、项目默认 `http://localhost:3000` 解析。实际生产烟测单独授权。

### D.1 Unit Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:unit` | `pnpm test:unit` | 单元 | 基础处理、SVG/PNG、工具文案、i18n、站点与计费 | 否 | 否 | 否 | 否 | 无 | 是 | 只覆盖列出的文件，服务用替身 |
| `test:video` | `pnpm test:video` | 单元 | 视频帧提取 | 否 | 否 | 否 | 否 | 无 | 是 | 采样与边界 |
| `test:video-mute` | `pnpm test:video-mute` | 单元 | 视频静音 | 否 | 否 | 否 | 否 | 无 | 是 | 分类、轨道、取消 |
| `test:video-loudness` | `pnpm test:video-loudness` | 单元 | 视频音量 | 否 | 否 | 否 | 否 | 无 | 是 | 响度、模式与离线规则 |
| `test:video-trimmer` | `pnpm test:video-trimmer` | 单元 | 视频剪辑 | 否 | 否 | 否 | 否 | 无 | 是 | 时间范围与引擎状态 |
| `test:black-white` | `pnpm test:black-white` | 单元 | 黑白转换 | 否 | 否 | 否 | 否 | 无 | 是 | 不含浏览器下载 |
| `test:llm-hardware` | `pnpm test:llm-hardware` | 单元 | 本地模型硬件估算 | 否 | 否 | 否 | 否 | 无 | 是 | 估算规则 |
| `test:android-tv-debloat` | `pnpm test:android-tv-debloat` | 单元 | Android-TV | 否 | 否 | 否 | 否 | 无 | 是 | 清单与命令文本，不操作设备 |
| `test:sprite-normals` | `pnpm test:sprite-normals` | 单元 | 精灵法线贴图 | 否 | 否 | 否 | 否 | 无 | 是 | 处理算法 |
| `test:png` | `pnpm test:png` | 单元 | PNG合成 | 否 | 否 | 否 | 否 | 无 | 是 | 透明度与格式 |
| `test:svg` | `pnpm test:svg` | 单元 | SVG处理 | 否 | 否 | 否 | 否 | 无 | 是 | 清洗、动画和导出 |
| `test:metadata` | `pnpm test:metadata` | 单元 | EXIF/图像元数据 | 否 | 否 | 否 | 否 | 无 | 是 | 含 exif-viewer.test.mjs 和合成夹具 |
| `test:document-metadata` | `pnpm test:document-metadata` | 单元 | 文档元数据 | 否 | 否 | 否 | 否 | 无 | 是 | 02.2的pdf.test.ts和配套PDF尚未跟踪 |
| `test:redactor` | `pnpm test:redactor` | 单元 | 截图遮盖 | 否 | 否 | 否 | 否 | 无 | 是 | 与文本及文件脱敏分开 |
| `test:pdf` | `pnpm test:pdf` | 单元 | PDF处理/拆分 | 否 | 否 | 否 | 否 | 无 | 是 | 包括处理器释放 |
| `test:text-stats` | `pnpm test:text-stats` | 单元 | 文字统计 | 否 | 否 | 否 | 否 | 无 | 是 | 包含词数正文测试 |
| `test:file-text` | `pnpm test:file-text` | 单元 | 文件字数 | 否 | 否 | 否 | 否 | 无 | 是 | 包含正文与样本检查 |
| `test:document-viewer` | `pnpm test:document-viewer` | 单元 | 文档预览 | 否 | 否 | 否 | 否 | 无 | 是 | 与安全子集重叠 |
| `test:markdown-to-html` | `pnpm test:markdown-to-html` | 单元 | Markdown转换 | 否 | 否 | 否 | 否 | 无 | 是 | 清洗与导出 |
| `test:document-field-extractor` | `pnpm test:document-field-extractor` | 单元 | 字段提取 | 否 | 否 | 否 | 否 | 无 | 是 | 合成文档 |
| `crop` | `N --test app/processing/image-crop/*.test.ts` | 单元 | 裁剪几何 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `pngdeer-unit` | `N --test app/processing/pngdeer/*.test.ts` | 单元 | JPEG 与 PNG 输入检测 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `smart-print-pdf-unit` | `N --test app/processing/smart-print/*.test.ts` | 单元 | 打印 PDF | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `contact-sheet-unit` | `N --test app/processing/video-contact-sheet/*.test.ts` | 单元 | 联系表布局和命名 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `video-frames` | `N --test app/processing/video-frames/*.test.ts` | 单元 | 采样与定位 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `video-thumbnail` | `N --test app/processing/video-thumbnail/*.test.ts` | 单元 | 封面裁剪、命名、文字 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `sheet-layout` | `N --test app/utils/contact-sheet-layout.test.ts` | 单元 | 联系表尺寸 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `print-layout` | `N --test app/utils/print-layout/*.test.ts` | 单元 | 自动、固定网格与页面 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `smart-print-utils` | `N --test app/utils/smart-print-*.test.ts` | 单元 | 打印显示与质量 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |

### D.2 Integration Tests 与工程检查

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:analytics` | `pnpm test:analytics` | 集成 | 前端统计事件 | 否 | 否 | 否 | 否 | 无 | 是 | 本地模拟发送 |
| `test:tool-stats` | `pnpm test:tool-stats` | 集成 | 工具计数 | 否 | 否 | 否 | 否 | 无 | 是 | API 与统计展示 本地替身，不代替 D1 |
| `test:images` | `pnpm test:images` | 集成 | 图像转换和输出 | 否 | 否 | 否 | 否 | 无 | 是 | 套件内含 image-transform-output.test.mjs |
| `test:components` | `pnpm test:components` | 集成 | 文件与预览组件 | 否 | 否 | 否 | 否 | 无 | 是 | file-image-components、image-preview-components，非真实布局 |
| `smart-print-state` | `N --test scripts/smart-print-state.test.mjs` | 集成 | 批量状态与释放 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `pngdeer-wasm` | `N --test scripts/pngdeer-wasm.test.mjs` | 集成 | 已跟踪 WASM 和无共享内存 | 否 | 否 | 否 | 否 | 无 | 是 | 独立入口，未注册 pnpm |
| `lint` | `pnpm lint` | 集成 | 静态规则 | 否 | 否 | 否 | 否 | 无 | 是 | ESLint，需 Nuxt prepare |
| `typecheck` | `pnpm typecheck` | 集成 | Nuxt 与 TS | 否 | 否 | 否 | 否 | 无 | 是 | 需生成类型 |
| `build` | `pnpm build` | 集成 | 生产构建 | 生成 | 否 | 否 | 否 | 无 | 是 | 本地编译，不部署 |
| `db:check` | `pnpm db:check` | 集成 | Drizzle 迁移 | 否 | 否 | 否 | 否 | 无 | 是 | 只检查迁移目录 |
| `local-e2e` | `node --test scripts/local-e2e.test.mjs` | 集成 | 地址、成功/异常/超时释放 | 是 | 自启 | 是 | 否 | 无 | 条件 | 本地 D1 与 Chrome，校验端口和目录释放 |
| `with-local-worker` | `N scripts/with-local-worker.mjs video-mute` | 集成 | 提供隔离构建测试入口 | 是 | 自启 | 是 | 否 | C | 辅助 | 参数可选白名单内套件，依赖 Wrangler 4.114.0 的 CLI 和 Ready 输出 |
| `video-loudness-feasibility` | `N scripts/video-loudness-feasibility.mjs $D` | 集成 | 音量可行性 | 否 | D | 是 | 否 | 无 | 暂缓 | mac，依赖Vite模块和固定历史输出目录 |
| `video-trimmer-diagnostics` | `N scripts/video-trimmer-diagnostics.mjs $D $O` | 集成 | 剪辑诊断 | 否 | D | 是 | 否 | 无 | 暂缓 | mac，FF，使用/@fs，可传--webm |

### D.3 Browser E2E Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:video-trimmer:browser` | `pnpm test:video-trimmer:browser $W $O` | E2E | 视频剪辑 · video-trimmer.e2e.mjs | 建议 | W | 是 | 否 | 无 | 条件 | mac，FF，另有--stability-only |
| `test:black-white:browser` | `pnpm test:black-white:browser $W $O` | E2E | 黑白图片 · black-and-white.e2e.mjs | 建议 | W | 是 | 否 | 无 | 条件 | mac，真实图片输出 |
| `test:qr:browser` | `pnpm test:qr:browser $W $O` | E2E | 二维码 · qr-generator.e2e.mjs | 建议 | W | 是 | 否 | QR_BROWSER_PATH 可选 | 条件 | 默认Chrome，其他引擎需单配 |
| `test:llm-hardware:browser` | `pnpm test:llm-hardware:browser $W $O` | E2E | 设备估算 · local-llm-hardware.e2e.mjs | 建议 | W | 是 | 否 | 无 | 条件 | 不检测真实设备 |
| `test:android-tv-debloat:browser` | `pnpm test:android-tv-debloat:browser $W $O` | E2E | Android-TV · android-tv-debloat.e2e.mjs | 建议 | W | 是 | 否 | 无 | 条件 | 只校验文案和命令，不执行 |
| `test:png:browser` | `pnpm test:png:browser` | E2E | PNG合成 · png-composite.browser.test.mjs | 否 | 无 | 是 | 否 | 无 | 条件 | mac，离屏合成，无站点 |
| `test:agent-contract` | `pnpm test:agent-contract` | E2E | 压缩交付和取消 · compress-image.e2e.mjs | 否 | D/W | 是 | 否 | T、C | 条件 | 16场景及20组合，要求IPv4回环 |
| `test:document-metadata:browser` | `pnpm test:document-metadata:browser $W $O` | E2E | 文档元数据 · document-metadata.e2e.mjs | 否 | D/W | 是 | 否 | C | 条件 | C，02.2合成文档 |
| `test:face-blur:browser` | `pnpm test:face-blur:browser $W $O` | E2E | 人脸遮挡 · face-blur.e2e.mjs | 建议 | W | 是 | 否 | C | 暂缓 | 原脚本使用NASA真实照片，本轮禁用作输入 |
| `test:markdown-to-html:browser` | `pnpm test:markdown-to-html:browser $W $O` | E2E | Markdown转换 · markdown-to-html.e2e.mjs | 建议 | W | 是 | 否 | C | 条件 | 浏览器预览和安全检查 |
| `test:document-field-extractor:browser` | `pnpm test:document-field-extractor:browser $W $O` | E2E | 文档字段 · document-field-extractor.e2e.mjs | 建议 | W | 是 | 否 | C | 条件 | 本地解析与下载 |
| `app-icon-alpha-remover` | `N scripts/app-icon-alpha-remover.e2e.mjs $W $O` | E2E | 图标透明度 | 建议 | W | 是 | 否 | 无 | 条件 | mac |
| `compress-image-to-target-size` | `N scripts/compress-image-to-target-size.e2e.mjs $D $O` | E2E | 目标体积压缩 | 否 | D | 是 | 否 | 无 | 条件 | mac，开发构建专用路径 |
| `contact-sheet` | `N scripts/contact-sheet.e2e.mjs $W` | E2E | 视频联系表 | 建议 | W | 是 | 否 | 无 | 条件 | mac，已跟踪短片，临时下载目录 |
| `favicon-generator` | `N scripts/favicon-generator.e2e.mjs $W $O` | E2E | 网站图标 | 建议 | W | 是 | 否 | 无 | 条件 | 本地打包和文件选择 |
| `palette-extractor` | `N scripts/palette-extractor.e2e.mjs $W $O` | E2E | 配色提取 | 建议 | W | 是 | 否 | C | 条件 | mac默认，C可替代 |
| `pdf-image` | `N scripts/pdf-image.e2e.mjs $W $O` | E2E | PDF与图片 | 建议 | W | 是 | 否 | C | 条件 | mac默认，C可替代 |
| `pngdeer` | `N scripts/pngdeer.e2e.mjs $W $O` | E2E | PNG/JPEG压缩 | 建议 | W | 是 | 否 | 无 | 条件 | mac，FF，Swift生成JPEG |
| `smart-print` | `N scripts/smart-print.e2e.mjs $W $O` | E2E | 图片打印 | 建议 | W | 是 | 否 | 无 | 条件 | mac，末参可选另两个打印别名 |
| `smart-print-pdf` | `N scripts/smart-print-pdf.e2e.mjs $W $O` | E2E | 打印PDF | 建议 | W | 是 | 否 | 无 | 条件 | mac，pdftoppm复核，多入口 |
| `svg-optimizer` | `N scripts/svg-optimizer.e2e.mjs $W $O` | E2E | SVG优化 | 建议 | W | 是 | 否 | 无 | 条件 | mac，默认固定/tmp |
| `video-mute` | `N scripts/video-mute.e2e.mjs $W` | E2E | 去音轨 | 否 | D/W | 是 | 否 | S、C | 条件 | FF，比较canonical，下载件在临时目录 |
| `video-tools-review` | `N scripts/video-tools-review.e2e.mjs $W $O` | E2E | 视频工具复核 | 建议 | W | 是 | 否 | 无 | 条件 | mac，FF，显式指定独立目录 |
| `mcp-poc/result-validity` | `N scripts/mcp-poc/result-validity.e2e.mjs --matrix document-viewer` | E2E | 跨工具结果有效性 | 否 | D/W | 是 | 否 | T、C | 条件 | 指定子集，完整集另需FF及sips，非全量CI门禁 |

### D.4 Offline Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `sensitive-redactor-offline` | `N scripts/sensitive-redactor-offline.e2e.mjs $W $O file --no-http-cache` | 离线 | 双入口断网 | 建议 | W | 是 | 否 | C | 条件 | 分别指定file和text，真实SW及CDP |
| `svg-animation` | `N scripts/svg-animation.e2e.mjs $W $O` | 离线 | SVG动画 | 建议 | W | 是 | 否 | C | 条件 | SVG/HTML断网、动态端口，主验收为Chrome |
| `video-loudness` | `N scripts/video-loudness.e2e.mjs $W $O` | 离线 | 视频增减音量 | 建议 | W | 是 | 否 | 无 | 条件 | mac，FF，--offline-only可配--decrease和--no-http-cache |

### D.5 Privacy & Security Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:document-viewer-security` | `pnpm test:document-viewer-security` | 隐私/安全 | 预览器安全 | 否 | 否 | 否 | 否 | 无 | 是 | 从预览套件选取四文件 |
| `test:sensitive-redaction` | `pnpm test:sensitive-redaction` | 隐私/安全 | 文本及文件脱敏 | 否 | 否 | 否 | 否 | 无 | 是 | 含UI、隐私、生命周期与9格式样本 |
| `redaction-format` | `N scripts/sensitive-redactor-format-audit.mjs $O` | 隐私/安全 | 九格式双策略与载体扫描 | 否 | 否 | 否 | 否 | 无 | 是 | sample.log 必须包含在检出中 |
| `sensitive-redactor-interactions` | `N scripts/sensitive-redactor-interactions.e2e.mjs $W $O` | 隐私/安全 | 脱敏交互 | 建议 | W | 是 | 否 | C | 条件 | HTTPS或安全回环，真实及延迟剪贴板 |
| `sensitive-redactor-release` | `N scripts/sensitive-redactor-release.e2e.mjs $W $O` | 隐私/安全 | 敏感页隔离 | 建议 | W | 是 | 否 | C | 条件 | 仅模拟GA脚本，需分别测开关 |
| `sensitive-redactors` | `N scripts/sensitive-redactors.e2e.mjs $W $O` | 隐私/安全 | 文本和文件脱敏 | 建议 | W | 是 | 否 | C | 条件 | 需要安全上下文和剪贴板权限 |

### D.6 SEO & GEO Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:llms` | `pnpm test:llms` | 发现 | llms生成 | 否 | 否 | 否 | 否 | 无 | 是 | 含生成器子进程 |
| `test:geo` | `pnpm test:geo` | 发现 | 结构化数据 | 否 | 否 | 否 | 否 | 无 | 是 | 无需SSR |
| `check:seo` | `pnpm check:seo $D $S $O/report.json` | 发现 | 元数据、索引与映射 | 否 | D | 否 | 否 | S | 条件 | 显式传 canonical |
| `check:geo` | `pnpm check:geo $D $S $O/report.json` | 发现 | SSR、结构化事实与发现入口 | 否 | D | 否 | 否 | S | 条件 | 先生成 llms，会写 public，须在隔离副本执行 |
| `check:llms` | `pnpm check:llms` | 发现 | 生成物一致性 | 否 | 否 | 否 | 否 | 无 | 是 | 检查前保留原始文件，避免先生成覆盖差异 |
| `generate:llms` | `pnpm generate:llms --check` | 发现 | llms 生成器 | 否 | 否 | 否 | 否 | 无 | 是 | 与 check:llms 同入口，去掉 --check 会写文件 |
| `volume-discovery` | `N scripts/video-loudness-discovery.e2e.mjs $D $O` | 发现 | 音量发现与构建资源 | 是 | D | 否 | 否 | 无 | 条件 | 读取 .output/public 中的 llms |
| `trim-discovery` | `N scripts/video-trimmer-discovery.mjs $D $S $O` | 发现 | 剪辑发现 | 否 | D | 否 | 否 | S | 条件 | 传独立输出目录，避免覆盖历史 |

### D.7 Visual & Responsive Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `test:changelog:browser` | `pnpm test:changelog:browser $W $O` | 视觉 | 更新历史 · changelog.e2e.mjs | 建议 | W | 是 | 否 | C | 条件 | 读取已跟踪的changelog-pending.json |
| `dock-border-motion` | `N scripts/dock-border-motion.e2e.mjs $W $O` | 视觉 | Dock动画 | 建议 | W | 是 | 否 | 无 | 条件 | 默认输出到固定/tmp，显式传目录 |
| `dock-launcher` | `N scripts/dock-launcher.e2e.mjs $W $O` | 视觉 | Dock搜索 | 建议 | W | 是 | 否 | 无 | 条件 | 默认输出到固定/tmp，显式传目录 |
| `tool-content` | `N scripts/tool-content.e2e.mjs $W $O` | 视觉 | 全站工具说明 | 建议 | W | 是 | 否 | 无 | 暂缓 | 长耗时，隔离后分批 |
| `visual-upgrade` | `N scripts/visual-upgrade.e2e.mjs $W $O` | 视觉 | 首页与Dock | 建议 | W | 是 | 否 | C | 条件 | 五语七宽，结构和交互，无像素基线 |
| `visual-tools-regression` | `N scripts/visual-tools-regression.e2e.mjs $W $O` | 视觉 | 首页与四工具 | 建议 | W | 是 | 否 | C | 条件 | 五语四宽，下载与发现入口 |
| `mcp-poc/locale-continuity` | `N scripts/mcp-poc/locale-continuity.e2e.mjs document-viewer` | 视觉 | 语言连续性 | 否 | D/W | 是 | 否 | T、C | 条件 | 指定工具，检查四宽与切换保留 |

### D.8 Production Smoke Tests 与预检

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `check-deployment` | `node scripts/check-deployment.mjs` | 预检/烟测 | 部署配置预检 | 否 | 否 | 否 | 否 | 可选 API 开关 | 是 | 仅检查本地配置，服务开启时会提示认证配置 |
| `deploy:check` | `pnpm deploy:check` | 预检/烟测 | 构建和 Wrangler dry-run | 生成 | 否 | 否 | 可选版本检查 | 无 | 条件 | 不是线上烟测，禁用远程操作，隔离凭据 |
| `线上烟测` | 无专用自动化命令 | 预检/烟测 | 线上只读复核 | 否 | 否 | 视项目 | 是 | 需单独授权 | 否 | 沿用 01 的独立授权边界，不用本地脚本指向线上 |

### D.9 Optional External Reference Tests

| Suite | 命令 | 类型 | 覆盖 | 构建 | 服务 | 浏览器 | 外网 | 认证或环境 | 本地 CI | 限制 |
|---|---|---|---|---|---|---|---|---|---|---|
| `visual-reference` | `node scripts/visual-reference.mjs` | 可选研究 | FlowCraft 可选参考采集 | 否 | 否 | 是 | 否 | FLOWCRAFT_REFERENCE_DIR | 否 | 需本地快照、index.html 和三份 CSS。缺失 exit 2，采集后需人工对比 |


## E. 测试汇总

按入口去重，两个离线入口、GA 两种配置、环境对照、连续轮次和诊断脚本不重复计算。编译检查与可选外部条件分列。统计最终验收。首败和中间失败完整保留在 C，不计作一次新的套件。

| 口径 | 总数 | 通过 | 失败 | 跳过 | 阻塞 |
|---|---:|---:|---:|---:|---:|
| 本轮验收入口，包括可选参考 | 18 | 17 | 0 | 0 | 1 |
| 其中必需套件 | 17 | 17 | 0 | 0 | 0 |
| Node test 具体用例 | 107 | 107 | 0 | 0 | 0 |
| 脚本显式记录的 cases / scenarios | 96 | 96 | 0 | 0 | 0 |
| 以上可逐例统计部分合计 | 203 | 203 | 0 | 0 | 0 |
| 工程检查 | 3 | 3 | 0 | 0 | 0 |

具体测试用例包括 Node 的 44+22+17+20+4，另有脱敏 45+7+8、压缩交付 16、结果有效性 20。没有独立 case 计数的脚本按输出物或检查组报告，不把下载、断言、视口、同一路径重复执行混为用例。FlowCraft 在读取参考前置条件时阻塞，没有产生可计数的对比用例。

| 验收入口或命令 | 结果与证据标签 |
|---|---|
| `pnpm test:sensitive-redaction`、`pnpm test:video-mute`、`pnpm test:svg` | 44、22、17 全通过，`units-red/mute/svg` |
| `N --test app/processing/processing.test.ts app/processing/pdf/processors.test.ts` | 20/20，覆盖 dispose、取消、错误、消息错误和待处理任务，`units-worker` |
| `node --test scripts/local-e2e.test.mjs` | 4/4，`esm-close-1..3` |
| `N scripts/sensitive-redactor-format-audit.mjs $O` | 18 份导出重读通过，`format-final` 和 `index-format` |
| `N scripts/video-mute.e2e.mjs $W` | 五语 SSR、12 个 STEP 及下载探测通过，`dev-mute`、`mac-mute` |
| `N scripts/sensitive-redactors.e2e.mjs $W $O` | 45 场景、14 下载、125 布局，`esm-red` |
| `N scripts/sensitive-redactor-interactions.e2e.mjs $W $O` | 7/7，`mac-privacy` |
| `N scripts/sensitive-redactor-release.e2e.mjs $W $O` | 关闭和模拟开启各 8/8，`done-release`、`esm-ga` |
| `N scripts/sensitive-redactor-offline.e2e.mjs $W $O file --no-http-cache`，另换新目录传 `text` | 两入口各 3 组，18 份导出复读，`mac-offline`、`esm-offline` |
| `N scripts/svg-animation.e2e.mjs $W $O` | 每轮 6 组和 20 组布局，`mac-svg` 等，见 C |
| `N scripts/visual-upgrade.e2e.mjs $W $O`、`N scripts/visual-tools-regression.e2e.mjs $W $O` | 35 个首页视图、21 项工具报告，`done-home`、`mac-visual` |
| `pnpm test:agent-contract` | 16 场景、20 个矩阵组合。另两次直接调用相同脚本不带 `--matrix`，见 C |
| `N scripts/mcp-poc/result-validity.e2e.mjs --matrix document-viewer file-text-count convert-image video-contact-sheet` | 每轮 20/20，五语覆盖。无自动重试 |
| `N scripts/mcp-poc/locale-continuity.e2e.mjs document-viewer file-text-count convert-image video-contact-sheet` | 4 个工具，五语切换、每语四宽，`mac-locale` |
| `node scripts/visual-reference.mjs` | BLOCKED 1，未提供合法本地快照。`reference.log` |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | PASS。干净副本运行，无新增依赖。`lint-last`、`type-esm`、`build`，另有 `/bin/sh -n scripts/lib/chrome-macos.sh` |

表中为直接调用形式，动态 Worker 复跑用 D 中的 `with-local-worker.mjs` 加相同脚本名与参数。本轮不重复跑 44 工具全量 E2E。MCP 只回归共享会话的既有契约和 01 明确点名的 4 工具，无协议扩展。未修改 SEO、GEO、注册表或说明数据，不运行会重写生成物的全站检查。两项视觉检查仅验证自身对应的页面和发现入口。

复核了 `verified`、`verified-scripts.sha` 和各轮原始日志。19 个测试文件均与最终隔离副本一致。最终完整验收无未处理拒绝、死锁或意外 Worker 退出。开发与构建服务已停止。旧探针或手动中止轮次留下的目录均在本次临时根目录内，随副本删除。`git diff --check` 与 `git diff --cached --check` 通过。

## F. 文件变更清单

以下路径相对仓库根目录。前序变更不记为本阶段工作。

| 文件 | 用途 |
|---|---|
| `.gitignore`、`app/processing/redaction/fixtures/sample.log` | 保留全局规则，精确放行合成夹具 |
| `scripts/lib/local-e2e.mjs`、`scripts/lib/chrome-macos.sh` | 地址、canonical、独立证据目录、浏览器初始化及清理、Mac 子进程管道。保留 shell 文件可执行位 |
| `scripts/lib/local-worker.mjs`、`scripts/with-local-worker.mjs` | 可选本地生产构建入口，隔离临时配置、D1、浏览器测试子进程及 Worker |
| `scripts/local-e2e.test.mjs` | 回环约束、成功、初始化失败和超时验证 |
| `scripts/video-mute.e2e.mjs` | 配置、合成媒体、就绪、文件名探针与清理 |
| `scripts/sensitive-redactor-format-audit.mjs` | 独立证据输出 |
| `scripts/sensitive-redactors.e2e.mjs`、`scripts/sensitive-redactor-interactions.e2e.mjs` | 剪贴板可用性、监听时点与真实交互 |
| `scripts/sensitive-redactor-release.e2e.mjs`、`scripts/sensitive-redactor-offline.e2e.mjs` | 明确 GA 模拟、独立环境、真实 SW 与收尾 |
| `scripts/svg-animation.e2e.mjs` | 清单和动画就绪、离线文件隔离、夹具服务器退出 |
| `scripts/visual-upgrade.e2e.mjs`、`scripts/visual-tools-regression.e2e.mjs`、`scripts/visual-reference.mjs` | 站内视觉验收与可选外部研究分开 |
| `scripts/mcp-poc/local-session.mjs`、`scripts/mcp-poc/compress-image.e2e.mjs` | 网络收尾、预加载、Worker 门控、取消和资源释放 |
| `scripts/mcp-poc/result-validity.e2e.mjs`、`scripts/mcp-poc/locale-continuity.e2e.mjs` | 水合、最终网络快照与正常关闭 |
| `docs/PROJECT_RECOVERY_02_4_REPORT.md` | 九类清单、证据、前序状态及剩余问题 |

## G. Recovery 02 阶段总览

| 阶段 | 有证据的结论 | 未解决、阻塞或未验证 |
|---|---|---|
| 02.1 | 合并已完成，有两个父提交，保留 HEIC Story。本地 origin/main 同位 | 未见独立 02.1 验收报告。01 的生产对齐差异、生产 SHA 和其余问题不能从合并推导 |
| 02.2 | REC-003、004 文档元数据本地已修复。原报告 40/40，两环境各 18 流程、120 布局。总计 198 份独立解析 | 未部署。PDF 测试与夹具尚未进入索引，未把旧结果当作本轮复跑 |
| 02.3 | REC-006、007、009 本地通过。音量增减、双入口离线与发现路径见原报告。本轮另验证脱敏禁用 HTTP 缓存 | 未部署。三个未跟踪离线源码文件仍是完整工作版本的依赖。原 REC-008 已由本轮解决 |
| 02.4 | REC-008、010、011、026 和 012 核心部分有本地证据 | 外部参考 BLOCKED。当前测试修复未提交、未推送、未部署。其他平台和真实生产统计未验证 |

## H. Recovery 03 准备情况

- **可选作首批本地门禁**。锁文件安装和准备、Lint、Typecheck、Build、无浏览器单测及格式审计。需先保证新样本和所有前序必要源码已随版本交付。受管 Chrome 可加入静音、脱敏、SVG、Webify 核心视觉及生命周期检查。建议按运行时间拆分，保留每次退出码和诊断，避免多个长矩阵共用一个 dev 服务。
- **有环境前提**。固定 Node/pnpm/Chrome 版本与 Linux 沙箱权限，预装 ffmpeg、ffprobe 及对应编码器，按需安装 pdftoppm 或 Mac 工具。需本地回环端口、可写的缓存、D1 和临时目录。受管启动器依赖锁定 Wrangler CLI 的输出与当前可 JSON.parse 的配置。升级时验证启动信号、模块规则和退出码。未在 Linux、Windows、Firefox、WebKit 或真实手机上验收。
- **暂不设强制门禁**。FlowCraft 相似性研究、未授权生产烟测、依赖专属路径/真实照片的历史脚本、实验诊断、全站超长矩阵。清单内“条件”不表示已在 GitHub Actions 实测。先按入口约束外联，再评估并行上限和生命周期。
- **补充问题登记**。承接 REC-008，02.2 的 PDF 文件与测试、02.3 三个生产源码需纳入交付。承接 REC-010，旧脚本仍有 `/Applications`、`/tmp`、Vite `/@fs`、macOS textutil/Swift/sips、固定 `docs/audits` 输出路径和外部真实照片。额外工具应迁移到独立输出和合成素材。承接 REC-026，Wrangler 代理断连的上游原因仍待取证，直接运行未隔离的 Wrangler 仍可能触发 watcher 故障。CI 应保留严检而非自动重试。01 其余待办、早期 320 px 公共页头问题及凭据治理保持原状态。本轮未清理其他目录、修改产品或构建工作流。

## I. Token Usage

没有可核实的本阶段增量，未按日志大小、耗时或会话估算。测试维护不新增工具，不登记 Changelog 或 TokenRecord。

| 字段 | 值 |
|---|---|
| Input Tokens | Unavailable |
| Output Tokens | Unavailable |
| Cached Tokens | Unavailable |
| Total Tokens | Unavailable |
| Source | Unavailable |
| Token Record ID | Unavailable |
