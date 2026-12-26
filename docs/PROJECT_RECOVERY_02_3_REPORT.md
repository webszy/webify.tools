# Webify Recovery 02.3 · 离线可靠性修复

2026-12-26，北京时间。**本地生产构建离线验收 PASS。** REC-006、REC-007、REC-009 均已解决。主工作区脱敏套件仍有 1 项因 REC-008 缺少 LOG 夹具而失败，使用核对过的原样本在隔离副本中通过。未提交、推送、部署或登记公开更新。

## A. Git 基线

| 项目 | 核查结果 |
|---|---|
| 分支及提交 | `main`，`c819906975d727497bbc542d550bcebd9a800900`。本地 `origin/main` 指向同一提交，左右独有提交 0/0。本阶段未刷新远端 |
| 02.1 相关历史 | 仓库里没有独立的 02.1 报告。可核实的是上述合并提交保留了 HEIC Story，当前无冲突、无暂存项。Recovery 01 原审计中的分叉描述属于合并前状态。未据此推断线上版本或其他问题已解决 |
| 02.2 | [原报告](PROJECT_RECOVERY_02_2_REPORT.md) 记录 REC-003、REC-004 本地通过。保留原来的文档元数据改动、PDF 测试和夹具。原报告提到的 320 px 西语公共页头省略、Dockbar 换行及 REC-008 仍单独保留 |
| 开始时的工作区 | 已跟踪改动为 `app/i18n/document-metadata.ts`、`app/processing/document-metadata/{engine.test,ooxml,pdf}.ts`、`public/llms-full.txt`。未跟踪项为 `.openidea/`、文档元数据的 `fixtures/` 和 `pdf.test.ts`、01 与 02.2 两份报告。结束时初始清单中的 9 份文件 SHA-256 全部一致，`.openidea/` 未纳入修改 |

已阅读项目说明、组件、SEO 和 LLMS 规范、[Recovery 01](PROJECT_RECOVERY_01_REPORT.md) 与 02.2 报告，使用 CodeGraph CLI 核对注册表、组合函数、Worker 依赖和脚本。下文证据均相对本地 Git 忽略目录 `.cache/project-recovery-02-3/`，基线在 `baseline`、`before.sha`。构建包含工作区已有 02.2 改动。

## B. 问题修复记录

### REC-006 · Increase / Decrease Video Volume

- **复现**　修复前两页在线选片后分析均为 `ready`，`data-offline-ready` 仍为 `false`。缓存仅有 `ffmpeg-core.js` 和 `ffmpeg-core.wasm.gz`，断网重载两个文档都报 `ERR_INTERNET_DISCONNECTED`。见 `probe.log`、`timings.log`。
- **根因**　旧 SW 的页面表达式少了 `/video-tools/`。实际发信页面未通过 `CACHE_LOUDNESS` 的来源校验，导航也没有进入回退逻辑。两个核心文件来自先前的自动写入。旧代码还会跳过不合法的 URL，成功条件缺少页面及处理 Worker 校验，固定 `v1` 缓存无法区分构建。
- **修改**　只接受注册表中两个工具的五语正式路径。校验发信页面、页面本身、当前构建的 meta、FFmpeg Worker、核心 JS、WASM 和应用静态依赖。缓存完成后才写入公开页面，移除日常网络请求的自动写入。按构建激活、清理和复核就绪状态。涉及 F 中的共用模块、音量代码和 E2E。
- **结果**　正常及禁用 HTTP Cache 各完成两种模式、每种连续两次处理，8 份输出均完整解码，音量方向及目标正确。五语十页均完成禁用 HTTP Cache 后的离线导出。详见 D。

### REC-007 · Sensitive File Redactor 和共用的 Sensitive Text Redactor

- **修复前对照**　在相互隔离的 Chrome 环境打开英文文件页，点击原有离线准备按钮。普通缓存下九种格式及长文本通过。禁用 HTTP Cache 后，页面仍处于 SW 控制，scope 为 `/en/privacy-tools/`，缓存有 241 个条目，含 10,465 字节的 `/_nuxt/redaction.worker-BtMycW6u.js`。断网重载的页面和预加载脚本均来自 CacheStorage，首次扫描 TXT 的另一条脚本请求却报 `ERR_ABORTED`，界面进入错误态，等待审阅 45 秒超时，下载数 0。见 `before-warm/`、`before-cold/{events.jsonl,offline-report.json,run.log}`。
- **已验证的故障点**　直接构造模块 Worker 时，入口 URL 位于语言分类 scope 之外。页面预加载成功无法保证该 Worker 的入口请求也成功。在相同构建、相同缓存限制下，仅将本次扫描改为由继承受控页面环境的本地模块入口导入原 URL，就观察到第二个由 SW 提供的 200 响应，TXT 进入审阅。该对照在 `probe.log`。没有额外启动用于预热的处理 Worker。
- **证据边界**　这组对照将故障定位到入口加载路径。没有证据证明是 Chrome 某一内部缺陷、特定请求头、`Vary` 或 CacheStorage 丢失造成的。也未用预加载命中来替代真实扫描验证。
- **修改**　文件扫描、长文本和原有显式准备使用同一个 Vite 构建入口。受控时只把固定同源模块的 import 写入临时 Blob，构造后释放 URL。真实模块用 `import.meta.url` 报告自己的地址，并列出预热时加载的适配器。未扩大隐私页 scope。原有 Worker 取消、超时、文件校验和重建确认仍生效。
- **请求复核**　`worker-request/run.log` 中在线预加载是同源 GET，`Sec-Fetch-Dest=script`、`Sec-Fetch-Mode=cors`。缓存键的 Request 为 `credentials=omit`、`mode=no-cors`、空 destination，响应是 `basic`、`text/javascript`、无 Vary，大小 10,465 字节。修复后的 `redaction.worker-mes78S46.js` 在离线重载及首次扫描时分别返回 SW 200。自动化接口对这两次请求没有提供完整的 Sec-Fetch 头。禁用 HTTP Cache 的两个入口都通过了首次 TXT、连续九格式及长文本验证。涉及 F 中共用模块、脱敏代码和测试。

### REC-009 · Video Loudness Discovery

旧脚本在第 15 行断言 `/{locale}/{mode}-video-volume`，与注册表不符，直接中止。见 `before-discovery/run.log`。仅修正 `scripts/video-loudness-discovery.e2e.mjs`，读取 `tools`、`supportedLocales`、`defaultLocale` 和 `buildLocalePath`。

| 检查 | 实测 |
|---|---|
| canonical | `https://webify.tools/{locale}/video-tools/increase-video-volume` 和 `https://webify.tools/{locale}/video-tools/decrease-video-volume`。`en`、`zh-cn`、`zh-tw`、`ja`、`es` 共 10 个路径在本机构建均直接返回 200，SSR canonical、分类页链接和 Sitemap 一致 |
| 默认语言与尾斜杠 | 2 条无语言前缀的分类路径均 301 到带 `/en/` 的英文页，10 条带尾斜杠的正式路径均 301 到去掉尾斜杠的页面 |
| 无分类历史路径 | 裸路径 2 条及五语路径 10 条均返回 404。记录实际行为，保留现有路由 |
| 发现文档 | Sitemap XML 有效，295 个 URL 无重复。简版 LLMS 有两个英文入口，完整版覆盖 10 个页面且完整 URL 路径集合与 Sitemap 相同。两份 UTF-8 响应与源文件、构建文件逐字节一致。robots 中的 Sitemap 地址正确 |

证据为 `discovery/public-resources.json` 和 `discovery/sitemap-dev.xml`。文件名沿用原脚本，实际请求端口为 8787。没有访问正式站点或修改注册表、SEO、GEO、站点发现文档。

## C. 离线架构与隐私检查

| 环节 | 实际行为 |
|---|---|
| 注册和范围 | 保留音量工具原有 `/` scope，覆盖根路径下的 FFmpeg 模块 Worker。脱敏保留 `/{locale}/privacy-tools/`。两个 SW 仅处理同源允许路径的 GET，排除带查询串的资源、API、跨域和写操作。日常请求优先联网，网络失败时读取本构建缓存 |
| 写入范围 | 由合法页面发起显式消息。仅写入无凭据下载的公开空页面、同源应用构建文件、图标、当前 meta。音量另含固定 0.12.10 的两个 FFmpeg 文件。脱敏涵盖同一语言的两个页面、入口、动态模块和样式。没有从当前 DOM、编辑器、用户文件或 Blob 生成持久缓存。单独准备的英文音量页为 110 项，脱敏为 244 项 |
| 升级 | 注册 URL 携带 Nuxt buildId，使用 `updateViaCache: none`。等待目标版本激活且控制当前页面，再发消息。两个工具分别使用独立前缀加构建号，激活时只清理同前缀旧版本。HTML 必须匹配构建号。实测版本 `c46d2736-d07f-4757-8fa6-aa9c04acd9c1` |
| 就绪 | 引擎加载或显式预热成功后执行缓存。写入成功的页面缓存键通过仅存本地的 `x-webify-required` 记录公开依赖路径。逐项核对清单、当前页面、激活状态和控制器。在挂载、网络切换、重新聚焦、页面或控制器变化时复核。离线新建音量引擎前再查一次。脱敏 Worker 加载错误会撤销就绪并显示原有的联网重试提示。未延长超时 |
| 执行 | 音量使用现有 FFmpeg Worker、同源核心 JS 和解压到内存中的 WASM。脱敏处理 Worker 通过同源模块导入加载入口和适配器。所有成功场景都实际执行任务。缓存清单只做缺项检查，没有对每个缓存体重新计算完整性摘要 |
| 网络与内容 | 测试使用合成文件。离线专项中未发现携带用户文件名、内容、脱敏结果的网络请求，未发现外联或 HTTP 写请求。检查缓存键及缓存体中的合成私有标记，未发现命中。视频页有匿名 `/api/stats/{tool}?t=…` GET，离线时失败，未进入缓存。公共图标请求与工具统计不含选片数据。两份脱敏页无 API 请求 |

升级和缺失测试使用独立 Context，实际注册带旧构建号的 SW，放入旧缓存并由当前版本接管。核对版本、旧条目清理、非法 URL 消息被拒绝，再删除真实 WASM 或 Worker 条目。覆盖已加载页面和离线刷新后的缺项提示。若浏览器清除了整份页面，离线导航可能无法打开，页面内提示也无法执行。升级试验使用同一份脚本的不同构建标识，未发布两个线上版本。

## D. 验收矩阵

**环境和判定**　使用 Google Chrome 159.0.8154.113 及 Playwright 的独立临时用户目录。专项成功用例不使用页面路由模拟，也不在测试中提前创建业务 Worker。正常组使用浏览器默认缓存，禁用组等页面显示就绪后，通过该页面 CDP 会话执行 `Network.enable` 和 `Network.setCacheDisabled({ cacheDisabled: true })`，再执行 `context.setOffline(true)`。禁用组保留真实 Service Worker 和 CacheStorage。普通缓存组与禁用组不共享 Context。

### D.1　联网准备、断网重载、首个任务、连续执行和下载

下表每行分别核对首次联网处理或准备、缓存就绪、重载、首次任务、连续任务、输出。音量的准备由在线选片分析触发，脱敏由用户点击准备触发。首次在线实际处理另在 `dev/result.json` 和 `loss3/result.json` 验证。

| 工具 | HTTP Cache | 联网与就绪 | 断网重载与首次执行 | 同页后续执行 | 输出复核 | 结果 |
|---|---|---|---|---|---|---|
| Increase Video Volume | 正常 | 分析完成，就绪 | 重新选片，改为 −18 LUFS，实测 −17.99 | 重选，−16.00 | 两份 MP4 可解码 | PASS |
| Increase Video Volume | 禁用 | 分析完成，就绪 | 重新选片，实测 −17.99 | 重选，−16.00 | 两份 MP4 可解码 | PASS |
| Decrease Video Volume | 正常 | 分析完成，就绪 | 重新选片，改为 −20 LUFS，实测 −20.01 | 重选，−16.00 | 两份 MP4 可解码 | PASS |
| Decrease Video Volume | 禁用 | 分析完成，就绪 | 重新选片，实测 −20.01 | 重选，−16.00 | 两份 MP4 可解码 | PASS |
| Sensitive File Redactor | 正常 | 文件页准备成功 | 首次 TXT 可审阅、应用 | 继续处理其余 8 种格式 | 9 份均重新解析，无剩余匹配 | PASS |
| Sensitive File Redactor | 禁用 | 从文件页和文本页各独立准备一次 | 两次首次 TXT 均成功，观察到扫描阶段的 SW 200 | 各连续处理 8 种 | 两组共 18 份重新解析，无剩余匹配 | PASS |
| Sensitive Text Redactor | 正常 | 与文件页同时准备 | 离线进入文本页，邮箱被替换 | 约 7 万字符经 Worker 处理 | 核对实际文本，下载不适用 | PASS |
| Sensitive Text Redactor | 禁用 | 从两个入口分别准备 | 文本页重载成功，短文本替换正确 | 长文本保留原长度量级并以 `[REDACTED]` 结尾 | 核对实际文本，下载不适用 | PASS |

**音量复核**　输入为 6 秒、160×120、H.264/AAC 的合成 MP4。提升前 −24.04 LUFS，降低前 −10.05 LUFS。提升两次的真峰值分别为 −11.83、−9.85 dBTP，降低两次分别为 −15.76、−11.58 dBTP。通过 ffprobe 检查视频编码、分辨率、时长和单条 48 kHz 音轨，FFmpeg 全片解码，视频流 SHA-256 与原件一致。独立响度测量与目标相差不超过 0.01 LU，界面显示与测量一致。另在恢复测试中检查浏览器输出播放器能播放、播放时间前进。非英语的 8 个音量页面全部禁用 HTTP Cache、离线重载、调到 −18 LUFS 并下载解码，简繁中文、日语、西语显示符合本地数字格式。

**文件复核**　依次输入 TXT、Markdown、LOG、JSON、CSV、DOCX、XLSX、XLS、DOC。在需要重建时勾选确认。每份下载重新传给 `prepareFile` 和 `scanDocument`，默认检测剩余匹配均为 0。DOC 按现有功能重建为 DOCX。留档文件用输入格式作为前缀，区分 DOCX 原生输入与 DOC 重建的同名结果。三轮共 27 份，不改变工具向用户建议的下载名。

**下载留档**　最终 27 份脱敏输出和 8 份视频共 35 份。逐份核对实际文件与测试记录的字节数，另对 8 份 MP4 重查 H.264/AAC 轨道并用 FFmpeg 严格解码。相对路径、字节数与 SHA-256 见 `verified-downloads.json`。

### D.2　缺项、恢复和升级

四行均从联网正常处理开始。先激活旧标识，升级到本次构建，再删除指定资源、禁用 HTTP Cache、断网、重载并实际执行。恢复联网后，使用页面操作重试，随后再次离线重载。

| 工具 | 升级和缓存范围 | 缺失时的实际结果 | 联网恢复及再次断网 | 下载或输出 | 结果 |
|---|---|---|---|---|---|
| Increase Video Volume | 旧缓存清理，拒绝含 API 和查询参数的消息 | 删除 WASM 后取消就绪，报告本地引擎加载失败 | 重试分析后就绪，再选片并提升 | MP4 可播放、可下载 | PASS |
| Decrease Video Volume | 同上 | 删除 WASM 后取消就绪，引擎加载失败 | 重试后就绪，再选片并降低 | MP4 可播放、可下载 | PASS |
| Sensitive File Redactor | 旧缓存清理，拒绝非法消息 | 删除入口后撤销就绪，提示联网重试，扫描进入错误态 | 重新准备后再离线扫描、应用 | TXT 内容为 `[REDACTED]` | PASS |
| Sensitive Text Redactor | 同上 | 删除入口后撤销就绪，长文本处理进入错误态 | 重新准备，长文本 Worker 和后续短文本成功 | 文本结果正确，下载不适用 | PASS |

证据包括 `{up,down}-{normal,disabled}/chrome-offline-results.json`、`{file-normal,file-disabled,text-disabled}/offline-report.json` 和对应下载目录、`loss3/result.json`、`loss3/*-missing.png`、`loss3/*-recovered.png`、`locales/locale.json`、`events.jsonl`。专项报告保留页面请求结果，Context 事件另含 SW 先尝试网络时的断网错误。以页面最终响应、扫描处理和输出校验判定，不把网络回退尝试误计为用户任务失败。

## E. 测试汇总

**统计口径**　主工作区两套 Node 测试共 58 项，57 通过、1 失败、0 跳过。单独复验的隐私测试包含在 58 项内。补齐原夹具的隔离副本 44/44 通过。另计最终浏览器与发现验收 14 轮，14 通过、0 失败、0 跳过。质量命令 3/3 通过。各轮中的响应式检查点、文件数量、上述矩阵和调试对照不重复相加。

| 命令或入口 | 总数 | 通过 | 失败 | 跳过 | 说明和证据 |
|---|---:|---:|---:|---:|---|
| `pnpm test:video-loudness` | 14 | 14 | 0 | 0 | `units-video` |
| `pnpm test:sensitive-redaction` 主树 | 44 | 43 | 1 | 0 | `units-main`，`hardening.test.ts:96` 缺少 `sample.log`，关联 REC-008 |
| 同命令，隔离副本 | 44 | 44 | 0 | 0 | `units-isolated`，含取消竞态、九种格式、UI、安全和隐私 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test scripts/sensitive-redactor-privacy.test.mjs` | 1 | 1 | 0 | 0 | `privacy.log`，复验隐私响应头 |
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 3 | 3 | 0 | 0 | `lint-delivery.log`、`typecheck.log`、`build2.log`，生产预设 cloudflare-module |

| 浏览器与发现测试 | 轮数 | 通过 | 失败 | 跳过 | 复核内容 |
|---|---:|---:|---:|---:|---|
| `scripts/video-loudness.e2e.mjs` 全套 | 1 | 1 | 0 | 0 | `video-final/chrome-results.json`，164 个响应式检查点、44 张截图、18 次下载。含取消、重选、恢复、语言切换和不同编码 |
| 同脚本独立离线组 | 4 | 4 | 0 | 0 | 双方向 × 两种缓存，8 次下载 |
| `scripts/video-loudness-discovery.e2e.mjs` | 1 | 1 | 0 | 0 | 10 个正式页、12 个重定向、12 个旧路径 404 和发现文档 |
| `scripts/sensitive-redactor-offline.e2e.mjs` | 3 | 3 | 0 | 0 | 文件入口正常和禁用，文本入口禁用，各复核文件与长短文本 |
| `scripts/sensitive-redactor-interactions.e2e.mjs` | 1 | 1 | 0 | 0 | `interaction/interaction-chrome-report.json`，7 个场景，包含五语四档宽度、真实剪贴板、文件下载、错误、重试和过期任务 |
| 本地补充 `matrix.mjs`、`locales.mjs`、`debug.mjs`、`dev.mjs` | 4 | 4 | 0 | 0 | 四工具升级与恢复、非英文 12 个流程、Worker 请求观察、四工具 dev 在线处理。开发版结果在 1440、768、390、320 px 无横向溢出 |

### 复跑方式

Node 24.18.0、pnpm 11.24.0、Nuxt 4.5.2、Wrangler 4.114.0。`E` 是本机证据目录，`ROOT` 是仓库根目录，`O` 是 `http://127.0.0.1:8787`。实际运行通过本机 `local.cjs` 或 `dev.cjs` 限制 Chrome 只访问对应回环端口，独立临时用户目录，记录请求。未使用外部文件处理服务。生产配置文件未改动。

```sh
export ROOT="$PWD" E="$PWD/.cache/project-recovery-02-3" O=http://127.0.0.1:8787
export NUXT_PUBLIC_SITE_URL=https://webify.tools NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled NUXT_SERVER_API_ENABLED=false
pnpm build
pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8787 --inspector-port 9297 --persist-to "$E/state-evidence" --var NUXT_PUBLIC_GA_MEASUREMENT_ID:disabled --show-interactive-dev-session=false
# 开发版另行启动
pnpm dev --host 127.0.0.1 --port 43139 --no-fork
```

以下为测试入口，复跑时使用新的证据子目录。专项视频在 `--offline-only` 基础上分别加或不加 `--decrease`、`--no-http-cache`。脱敏三组尾参数依次为 `file`、`file --no-http-cache`、`text --no-http-cache`。

```sh
node scripts/video-loudness-discovery.e2e.mjs "$O" "$E/discovery"
node scripts/video-loudness.e2e.mjs "$O" "$E/video-final"
node scripts/video-loudness.e2e.mjs "$O" "$E/down-disabled" --offline-only --decrease --no-http-cache
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-interactions.e2e.mjs "$O" "$E/interaction"
(cd "$E" && node --experimental-transform-types --import "$ROOT/scripts/alias-register.mjs" "$ROOT/scripts/sensitive-redactor-offline.e2e.mjs" "$O" "$E/file-disabled" file --no-http-cache)
node "$E/matrix.mjs" "$O" "$E/loss3" increase decrease file text
node "$E/locales.mjs" "$O" "$E/locales"
node "$E/debug.mjs" "$O" "$E/worker-request"
node "$E/dev.mjs" http://127.0.0.1:43139 "$E/dev"
```

- **夹具隔离**　`E/app/processing/redaction/fixtures/` 保存主树样本副本，只有缺失的 LOG 来自 02.2 的隔离样本。356 字节，SHA-256 为 `ac90c2237d1beaacc35ebcf5de5bb0c1684504e917cf55ae552a2a6bda4cd8a2`，与清单相同。也可按 `app/processing/redaction/fixtures/README.md` 在独立副本中重建并核对。离线脚本从该目录树读取样本，浏览器与导出解析仍使用本轮代码。主树没有增加 LOG 文件。
- **失败及重试**　首轮 build 暴露组合函数缺少显式导入和局部名称冲突，修正后重建通过。并发验证期间本机 Wrangler 退出，日志含 esbuild deadlock，部分轮次连接被拒绝或超时。重启隔离本地服务、降低并发，重跑完整音量脚本及受影响的所有专项。补充脚本首次尝试从水合后已释放的全局变量取版本，改从当前 Nuxt 实例读取后四项通过。原始退出码在 `checks`，结论以最后完整执行为准。
- **告警**　隔离环境统计接口 `/api/tool-stats` 在公共入口返回 503。离线统计 GET 失败，替换或释放预览对象时记录了本地 Blob 中止。完整视频脚本另有独立的 503 故障注入测试。独立离线用例未拦截或模拟成功响应。开发版出现 `[i18n] missing pages.loudness.ready` 警告，对应已有处理阶段文案，未改动此文案。没有新增未捕获页面异常或文件外发。通用处理阶段文案和统计服务不在此次离线修复范围内。
- **NOT RUN**　未重跑 44 工具全量交互、全站 SEO/GEO 扫描、其他浏览器或线上验收。按本阶段限制核对目标页面及发现入口。未测试真实双版本生产发布或浏览器完全清空站点数据后离线首次安装。

## F. 文件变更清单

| 路径 | 本次目的 |
|---|---|
| `app/processing/offline-controller.ts` | 仅供两组工具使用的构建版本、控制器、消息回执与缓存清单校验 |
| `app/composables/useOfflineAvailability.ts` | 监听就绪状态变化，清理监听器，忽略过期异步检查 |
| `public/video-loudness-sw.js` | 使用分类路径，收紧来源和缓存范围，校验依赖并隔离版本 |
| `app/processing/video-loudness/offline.ts` | 显式包含 FFmpeg 核心、WASM、应用构建与懒加载模块 |
| `app/composables/useVideoLoudness.ts` | 引擎启动前检查，准备完成后更新就绪，缺失时给出引擎错误 |
| `public/sensitive-redactor-sw.js` | 验证页面、构建、入口和依赖，完整写入后提交两个页面 |
| `app/processing/redaction/worker.ts` | 同源模块 Worker 创建及临时 URL 释放 |
| `app/processing/redaction/offline.ts` | 按当前控制器预热实际适配器、缓存和核验 |
| `app/processing/redaction/redaction.worker.ts` | 返回真实模块入口，避免把临时 Blob 地址当作缓存资源 |
| `app/processing/redaction/file-task.ts`、`app/composables/useFileRedaction.ts` | 给文件任务传入同一 Worker 创建函数 |
| `app/processing/redaction/task.ts` | 将共用入口应用于长文本 |
| `app/processing/redaction/lifecycle.test.ts` | 用注入的测试 Worker 验证取消与替换，避免改写全局对象 |
| `app/components/privacy/RedactionOffline.vue` | 复核并撤销失效的就绪状态，复用现有语言提示和按钮 |
| `scripts/video-loudness.e2e.mjs` | 独立双方向、禁用缓存、连续改参、输出保存和校验 |
| `scripts/sensitive-redactor-offline.e2e.mjs` | 禁用缓存、验证首次 Worker 响应、长文本结果和保留九份输出 |
| `scripts/video-loudness-discovery.e2e.mjs` | 注册表驱动的多语言、重定向和发现入口断言 |
| `docs/PROJECT_RECOVERY_02_3_REPORT.md` | 本报告 |

## G. Recovery 状态

| 编号 | 状态 | 判定依据 |
|---|---|---|
| REC-006 | RESOLVED | 两种模式均能断网重载、连续处理和下载，视频内容、响度及缺项恢复通过 |
| REC-007 | RESOLVED | 禁用 HTTP Cache 的首次扫描、九种格式导出重读及长文本 Worker 通过 |
| REC-009 | RESOLVED | 当前注册表对应的十页和发现入口全部通过 |

仍存在独立问题 REC-008。未开启 02.4，未修改处理算法、依赖、全局布局、生产配置或公开更新记录。

## H. Token Usage

| 字段 | 值 |
|---|---|
| Input Tokens | Unavailable |
| Output Tokens | Unavailable |
| Cached Tokens | Unavailable |
| Total Tokens | Unavailable |
| Source | Unavailable |
| Token Record ID | Unavailable |

执行环境没有提供可可靠归属于本次任务的增量，不估算。
