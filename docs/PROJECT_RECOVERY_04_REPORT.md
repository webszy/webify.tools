# Webify Project Recovery 04 — Production Release & Acceptance

## A. Release Summary

**2026-12-26，生产发布 PASS，生产验收 PASS。** [webify.tools](https://webify.tools/) 已由 Cloudflare Worker `webify-tools` 第 58 版承接 100% 流量。线上构建信息、实际响应与下载结果一致。REC-001、002、003 已关闭。未发现仍影响本次发布的阻断项。

| 发布标识 | 核对结果 |
| --- | --- |
| 候选 | `main` 上的本地发布提交 `b98088020d4347ec5dd600ef52a84ddd41503d96` |
| Git tree | `cde95ccf32ddc70ecbfe1809b4fe604786262fca`，构建时 `dirty: false` |
| Production Build Version | `e6290070-53e7-4ccb-bf75-fa4965c0ba08`，构建于 `2026-12-26T05:28:22.531Z` |
| Cloudflare Version ID | `91bfcc90-d85e-49ed-a58d-a5159ab53dfc`，版本创建于 `2026-12-26T05:33:33.580671Z` |
| Cloudflare Deployment ID | `553ea130-b5fe-4ef3-90f2-c6b97cbbe693`，percentage，单版本 100% |
| 首次成功生产发布时间 UTC | `2026-12-26T05:33:34.275586Z`，取部署记录 `created_on`，在生产验收通过后登记 |
| Asia/Shanghai | `2026-12-26 13:33:34.275586 +08:00`，公开记录日期 `2026-12-26` |

### 候选范围与代码保存位置

- 阅读 [01 审计](PROJECT_RECOVERY_01_REPORT.md)、[02.2 文档](PROJECT_RECOVERY_02_2_REPORT.md)、[02.3 离线](PROJECT_RECOVERY_02_3_REPORT.md)、[02.4 测试](PROJECT_RECOVERY_02_4_REPORT.md)、[03 治理与第 I 节发布清单](PROJECT_RECOVERY_03_REPORT.md) 及 [AGENTS.md](../AGENTS.md)。仓库无独立 02.1 报告。以实际合并历史与代码核验压缩修复。
- 起点 `main` 与刷新后的 `origin/main` 均为 `c819906975d727497bbc542d550bcebd9a800900`，左右差异 0/0。该合并保留 `561fe5e`、`2191c71` 双方历史，包括 HEIC Story、`6bab411` 的过期结果保护、`0a4efc0` 的 v1 契约及 `f69b7a5` 的 MCP 介绍页。
- 开始时已暂存 96 项停止跟踪、`.gitignore` 修改及合成 LOG 新增，另有 56 项未暂存和 22 个未跟踪文件。仅检出原合并提交会漏掉 02、03 的修复。按原有变更范围建立一个本地发布提交，共 23 A、57 M、96 D。纳入文档引擎和合成样本、离线控制器与两个 SW、测试隔离与可执行脚本、CI、版本信息、五语说明、发现输出及阶段报告。96 项为既有的索引清理，保留本机文件。未改功能范围或合入其他分支。
- 提交前差异检查提示合成 PDF 的交叉引用表行尾空格及三个已有测试脚本末尾空行。保留已验收的原始字节。未修改依赖、锁文件、Cloudflare 配置或迁移。构建前后工作树干净，发布前再次校验 HEAD、制品和旧部署 ID。GitHub 仍在 `c819906`，本地领先 1 个提交。没有推送、改写历史、打 Git 标签或调整仓库设置。
- 发布后才在本地 [更新日志](../app/data/changelog.ts)、[五语文案](../app/i18n/changelog.ts) 与 [用量表](../app/data/token-usage.ts) 登记同一条发布记录 `image-download-document-and-offline-fixes`。保留原有日期和用量。该补录与本报告在发布提交之外，未再次构建或部署。线上 Changelog 页面可用，新条目要等下一次获准发布后才可见。

### 实际发布路径

按 [package.json](../package.json) 的 `deploy` 顺序分步执行，方便在构建与上传之间核对产物。原 03 产物基于未提交的工作树，无法代表本次干净提交。生产构建一次，直接上传同一份 `.output`。`--tag` 只标注 Worker 版本。

```sh
node --env-file-if-exists=.env scripts/check-deployment.mjs
export BUILD_ENVIRONMENT=production NUXT_SERVER_API_ENABLED=false NUXT_PUBLIC_SITE_URL=https://webify.tools CI=true
pnpm build
node_modules/.bin/wrangler deploy --message "Webify Recovery 04 b98088020d4347ec5dd600ef52a84ddd41503d96 build e6290070-53e7-4ccb-bf75-fa4965c0ba08" --tag "recovery04-b980880"
```

Node 24.18.0，pnpm 11.24.0，Nuxt 4.5.2，Wrangler 4.114.0。临时本地 Worker 以候选制品提供动态 Sitemap、LLMS、构建信息、压缩页 canonical，并验证业务入口关闭。未重复 dry run。1,322 个源文件摘要清单的 SHA-256 为 `c836294ef0cbedd74c1787ba32ccbfaab09c3e2374d0ea6b088e2cce983416f2`，1,075 个产物文件摘要清单为 `cff6bc3ff22f559190b561acbe211e241ab2e38e0c7c97d64da21ed1644f8166`。上传 164 个变动资源，352 个已存在。Worker 10,258.59 KiB，gzip 2,248.64 KiB。构建有大分块及插件耗时提示，见 REC-025。

## B. Production Before / After

| 项目 | 发布前 | 发布后 |
| --- | --- | --- |
| Worker 与流量 | `webify-tools` #57，100% | 同一生产服务 #58，100% |
| Deployment ID | `0fffef82-3ce6-4f5c-948e-9b0cb5ac15c6` | `553ea130-b5fe-4ef3-90f2-c6b97cbbe693` |
| Version ID | `9fcf4393-a501-4805-99e0-3b0d7b5b0bbe` | `91bfcc90-d85e-49ed-a58d-a5159ab53dfc` |
| 部署 UTC | `2026-12-14T00:03:39.699284Z` | `2026-12-26T05:33:34.275586Z` |
| 源码依据 | 旧版注释含 `77e8eb6721d76bc11fabd985e9dc05da035225c1` 和 slimdeer 日期补丁，无法证明整树相等 | 版本注释、构建元数据、Git HEAD 均为 A 节完整 SHA |
| Nuxt Build ID | `85d43009-f5eb-4a60-a893-0bd75cd911bf` | `e6290070-53e7-4ccb-bf75-fa4965c0ba08` |
| 基础页面 | 首页、压缩页 200。可服务，存在已知 P0 | 首页、压缩页 200。下载专项通过 |
| `/build-info.json` 与 `/en/mcp` | 均 404 | 均 200，版本可查，MCP 明示开发中 |
| 历史回归 | 01 记录两处旧下载、XLSX 误判、加密 PDF 分类及离线缺陷 | D 节分别验证实际输出，未在旧生产重复故障矩阵 |
| `/sitemap.xml` | 290 个 URL，207,788 B | 295 个，210,654 B。新增五语 MCP 的 canonical |
| `/llms.txt` 与 `/llms-full.txt` | 10,095 / 941,014 B | 10,316 / 990,476 B，与构建逐字节相同 |
| `/robots.txt` | 200，2,742 B | 200，内容未变，保留 Cloudflare 托管规则和正式 Sitemap 指向 |

**传播期间的首轮差异。** 05:33:45 UTC 开始的首次采样中，首页、压缩页、构建信息和 Sitemap 已更新，`/en/mcp` 仍为 404，完整 LLMS 与旧版逐字节相同。当次一致性检查 FAIL，保留快照。05:34:15–18 同一路径的普通请求及带版本参数请求均恢复 200，新完整文件均为 990,476 B。05:34:28 起再次以无参数原始 URL 验证全部通过，随后独立 Chrome 也拿到新页面。现象符合短暂传播，未认定具体缓存层。未清缓存、改路由、重新上传或回滚。

## C. Release Evidence Summary

旧报告所列 HEAD 为合并基线 `c819906`，测试对象包含各阶段当时的工作树。使用阶段报告、文件摘要、03 最终构建之后的变更与此次冻结的源码对照。发布前应用、服务端、生成文本、锁定依赖、运行时与构建配置无影响下列结论的后续改动。测试可信范围限于原环境和实际场景。生产绑定、制品版本与核心交付另验。

| 阶段和对象 | 状态 | 可复用范围与本次判断 |
| --- | --- | --- |
| 01，#57 故障证据 | FAIL（历史） | 作为复现依据，65 与重新编码的 73 是两个独立基准。旧缺陷不作为新版本通过依据 |
| 02.2 文档工作树 | Reused PASS | 元数据 40/40，dev 与本地 Worker 各 18 流程及 120 布局，198 个输出独立复核。6 个引擎、文案、样本与测试文件摘要一致。两份发现文件以后续 03 结果为准 |
| 02.3 离线工作树 | Reused PASS | 双向音量与脱敏离线、禁用 HTTP 缓存、资源缺失恢复。03 再验增大音量及九格式脱敏。主树当时缺 LOG 的 43/44 为历史 FAIL，已由 02.4 补齐后验收 |
| 02.4 测试工作树 | Reused PASS | LOG、隔离服务与进程收尾、视频与脱敏、SVG 离线、站内视觉。19 个脚本指纹中 18 个一致，静音脚本后改为 MiB，采用 03 的对应复测 |
| 03 本地常规 CI、工程治理 | Reused PASS | 15 组，包括 actionlint、独立冻结安装、lint、typecheck、98 文件 998 项测试、9 格式 × 2 策略、迁移检查、构建与 dry run、服务生命周期 4 项及浏览器 8 套。按影响范围复测，无远程结论 |
| 03 契约及发现检查 | Reused PASS | 压缩 16 场景和 20 布局，文档 18 流程、120 布局，SEO 303、重定向 512、GEO 300、LLMS 9 项及五语专项。当前生产清单独立由 RC 得出 |
| 04 门禁与部署 | Newly Verified PASS | Git 及 CI 前提、生产配置、D1 只读状态、一次构建及临时 Worker、一次上传、版本与流量、公开文件和关键 JS 对照 |
| 04 生产验收 | Newly Verified PASS | D 节。11 个不同 canonical、8 份下载。最初的传播与测试定位问题均保留，最终产品失败 0 |
| 04 发布记录补录（仅本地） | Newly Verified PASS | `app/utils/changelog.test.ts` 9/9，`app/i18n/catalog.test.ts` 7/7，三份变动 TS 文件 ESLint 通过。用真实部署时间核对北京时间归日、五语标题与说明、单条关联及总数。`scripts/generate-llms.mjs --check` 确认两份生成文本无需更新 |
| GitHub Actions 远程运行 | NOT RUN | 远程 main 未保护，未查到适用的必需状态检查或分支规则。远端工作流数 0，基线无可复用运行或状态。新增 [CI](../.github/workflows/ci.yml) 仅在本地发布提交，当前生产流程不依赖推送。未跳过强制门禁 |
| 外部视觉参考 | BLOCKED | 授权及固定版本模板不足，独立可选检查 |
| 44 工具全矩阵、Extended、额外浏览器及全站 SEO/GEO 重审 | NOT RUN | 按 Release Only 限定，未将既往抽样扩展为全量结果 |

## D. Production Smoke Test

**Newly Verified PASS。** Google Chrome 159.0.8154.113，1440 × 960。使用 `playwright-core`，每组独立新 Context，仅使用合成样本，无登录信息。按实际导航响应、SSR 版本、水合、canonical、控件交互、下载事件和下载文件判断。禁发工具计数、GA 与 Beacon 遥测，避免测试污染。统计读取另行只读验证。

### 页面、版本与发现

- [首页](https://webify.tools/)、[图片分类](https://webify.tools/en/image-tools)、[简体中文 FAQ](https://webify.tools/zh-cn/faq)、[更新日志](https://webify.tools/en/changelog?date=2026-11-20)、[MCP](https://webify.tools/en/mcp)、[隐私页](https://webify.tools/en/privacy) 和下列五个工具均 200。核实首页 MCP 链接、分类工具入口、中文 FAQ 展开状态、日期详情的不完整提示，以及去掉日期参数的 Changelog canonical。未遇到非预期 4xx/5xx 或阻断性运行错误。
- [build-info.json](https://webify.tools/build-info.json) 和 [Nuxt 最新清单](https://webify.tools/_nuxt/builds/latest.json) 与产物逐字节一致，均对应 A 节构建。实际导航均从 SSR 读到该版本。Wrangler 版本注释中的完整 SHA 与线上 production、clean 元数据一致。`deployments status`、`versions view` 与域名查询独立核对了实际部署，未把上传输出的 Version ID 当作 Deployment ID。
- 7 个实际线上脚本均 200，SHA-256 全部与本地制品一致。包括 `DbeiEW1G.js`（压缩页面）、`image-compress.worker-DhjhdPtH.js`、`metadata.worker-t01z9em1.js`、`worker-CukN75Kt.js`、`redaction.worker-mes78S46.js` 和两个带当前 `build` 参数的 SW。前五个也出现在 Chrome 成功响应中。压缩页面摘要为 `fd9f12b8c354dc6416a5f3acba39f834084a2215e4088791e2b52fa1e1137ea6`。
- [robots.txt](https://webify.tools/robots.txt) 的通配规则允许访问，Sitemap 指向正式域名。保留托管层针对部分爬虫的限制。[Sitemap](https://webify.tools/sitemap.xml) 可解析，和本次临时 Worker 的 XML 完全相同。先从候选 [llms-full.txt](https://webify.tools/llms-full.txt) 提取 canonical，再与线上 XML 比集合，无重复或遗漏。结果为 295，未硬编码历史总数。[llms.txt](https://webify.tools/llms.txt) 的 65 个不同站内目标中 63 个属于页面集合，其余为 Sitemap 和完整版 LLMS，二者均 200。含五个受影响工具和 MCP 介绍入口。
- MCP 公开状态为 `In development`，实际展开可用性问答，明确当前没有可连接的公开服务器。页内锚点、首页、隐私、压缩链接与目标匹配。[Playwright MCP](https://github.com/microsoft/playwright-mcp)、[Playwright](https://playwright.dev/) 和 [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) 的地址与候选配置相同，公开 HEAD 均 200。兼容性仍标为待验证。未实现或调用 `/api/mcp`，未开展 Agent Mode。

### REC-001 · [Compress Image](https://webify.tools/en/image-tools/compress-image)

使用 01 的同一张 166,372 B 合成 JPEG。直接操作页面并监听浏览器真实下载。四份有效文件均为 320 × 192，原件前后摘要一致。

| 操作 | 主界面 | 预览弹框 | 结果 |
| --- | --- | --- | --- |
| 设置 65 并压缩 | 下载 25,904 B | 下载 25,904 B | 两份均逐字节匹配独立 65 基准 |
| 改为 73，尚未重压 | 0 个下载事件 | 0 个下载事件 | 立即 `stale`。生效输入 73，已执行值仍为 65。两处有效下载标识均撤销，对禁用控件分别做实际鼠标点击和直接 click 事件，均未交付旧文件 |
| 再压缩 73 | 下载 30,115 B | 下载 30,115 B | 两份均逐字节匹配重新编码的 73 基准，与 65 不同 |

| 文件 | SHA-256 |
| --- | --- |
| 65，两入口 | `4dcf1830f9ab5e82289150741477c003f31c0b8bf369c6cc5e5a2fd3b2b6e05e` |
| 73，两入口 | `a890c6cb7c319c9af113f320f88752fa81c87fc16d7dd8f72a0d89345d3be5c7` |

### REC-003 / 004 · [Document Metadata Remover](https://webify.tools/en/privacy-tools/document-metadata-remover)

- 非宏 SheetJS XLSX 进入正常检查流程。显示移除 12 项，结果 `verified`，下载 19,976 B。重新执行文件结构验证并独立用 SheetJS 读取，支持移除的属性 12 → 0，保留 Main、Hidden，`Main!A2 = 42`，`B2` 公式 `A2*2`。未将此结论扩大为清除所有文档内容。
- 替换为合成的 `password-protected.pdf`，出现 `Encrypted PDFs and encrypted or legacy binary Office containers are unsupported.`，无下载入口或额外下载。未尝试解密或绕过限制。

### REC-006 / 007 · 真实断网处理

各组在线等待离线就绪，确认控制器 `activated`、脚本 URL 绑定本次构建和缓存范围。浏览器断网后重载，三次页面响应均为 SW 提供的 200，水合后 `navigator.onLine` 为 false，在断网状态完成实际处理和下载。检查的版本缓存只见同源应用资源，未见 API 与合成文件路径。

| 工具 | SW / Scope | 离线结果 |
| --- | --- | --- |
| [Increase Video Volume](https://webify.tools/en/video-tools/increase-video-volume) | `video-loudness-sw.js`，`/`，110 项 | 重新选择合成 MP4，目标 −18 LUFS，实测 −17.99，下载 120,301 B |
| [Decrease Video Volume](https://webify.tools/en/video-tools/decrease-video-volume) | 同一脚本和 Scope，独立缓存 110 项 | 重新选择合成 MP4，目标 −20 LUFS，实测 −20.01，下载 114,240 B |
| [Sensitive File Redactor](https://webify.tools/en/privacy-tools/sensitive-file-redactor) | `sensitive-redactor-sw.js`，`/en/privacy-tools/`，244 项 | 导航前经 CDP 禁用普通 HTTP Cache。在线只做离线准备。断网重载后首次选择 TXT、扫描、审阅、应用并下载 36 B。输出 `Test contact [REDACTED] end of file.`，原邮箱已消失 |

两次视频均观察到离线 SW 返回 Worker、FFmpeg JS 和 WASM。`ffprobe` 确认 H.264 视频 6.000 s、AAC 音频 6.016 s，`ffmpeg loudnorm` 复测响度。TXT 首扫时专用脱敏 Worker 由 SW 返回 200。

### 诊断与证据

- 首次压缩探针读取了不存在的运行时全局字段，在上传前停止。改读实际导航的 SSR 构建标识后完成全部步骤。基础探针前四页通过，后因把第一条 MCP 定义问答当作可用性问答停止。保留该次 `basic.json` 的 CHECK，改按问题文本单独验收 MCP 与隐私页，结果见 `mcp.json`。两处只改临时探针，未改线上代码或放宽产品断言。
- 保留网络事件。两次视频各有 4 条离线回源失败、1 条 blob 中止，脱敏 104 条离线回源失败。逐条对照，每个离线失败 URL 均有 SW 200 响应。快速跨页导航还观察到 `_nuxt` 或 favicon 请求中止。最终各组无页面异常、控制台报错或合成标记外传。计数与分析请求由测试端阻止，不据此声称遥测链路完整验收。
- 本机证据位于 `.cache/project-recovery-04/`，由 Git 忽略。`before-control.json`、`after-control.json`、`before-public.json`、`propagation/`、`after-public.json`、`candidate-sitemap.xml`、`rc-sources.json`、`artifact-sha256.json`、`key.json` 和 `acceptance.json` 记录核对过程。`quality.json`、`document.json`、`increase.json`、`decrease.json`、`redact.json` 以及同目录截图、实际下载均留存。没有将原始控制台日志或凭据发布到仓库。

## E. Database & Configuration

| 项目 | 生产检查 |
| --- | --- |
| 环境 | [wrangler.jsonc](../wrangler.jsonc) 顶层生产配置。发布前后只读查询均为 `webify.tools → webify-tools → production`，Custom Domain 已启用。未指向 Preview 或开发服务，未改变 DNS |
| 入口、日期和绑定 | `.output/server/index.mjs`，`ASSETS → .output/public`，`DB → webify-db`，实际 D1 标识匹配。无 KV、R2 绑定。Worker `2026-07-28`、`nodejs_compat`，Nuxt 配置日期 `2026-07-24` |
| 开关 | 前后六项公开变量逐项与配置匹配。`APP_ENVIRONMENT=production`，两个 URL 为正式 origin，GA 标识已配置。构建禁用业务 API，Creem 公私开关均关闭。只读 `/api/tool-stats` 返回 200 和 JSON，`/api/me` 按预期 404。未启用登录、支付或后台业务 |
| 观测 | 配置保留 observability 与 traces 0.01 采样设置。普通工具观察到 GA 加载尝试，脱敏页没有，策略检查沿用 03。隐私页 HTML 可见托管测量相关内容，未把字样当作每页真实上报的证据。未修改分析配置 |
| 迁移 | 仓库与生产均仅有 `0001_tool_opens.sql`。`d1_migrations` 记载 `2026-10-16 01:39:25` 已应用。`PRAGMA table_info('tool_stats')` 证实 `tool_id / open_count / updated_at`，两次查询写入 0 行。旧版至 RC 无新增 SQL。无需迁移，未做迁移、备份、导出、重置或生产数据修补 |

**回滚判断。** #57 仍列于部署后的可用版本列表，域名、绑定、兼容参数与统计 schema 未变，具备版本回退条件。但 #57 有 REC-001 生产 P0，且会丢失本次修复。当前无触发条件，未实际切回，也未进行跨版本回滚演练。

若出现核心不可用、错版、关键交付回归或隐私事故，发布执行人先停止变更并保存响应及部署证据，区分传播、缓存与真实故障。复核最新流量、旧版可用性、绑定及 D1 兼容性。只在确认回退风险更低时，按 [Cloudflare 回滚规则](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) 在项目根目录使用 `node_modules/.bin/wrangler rollback 9fcf4393-a501-4805-99e0-3b0d7b5b0bbe --message "<已确认的事故原因>"`。风险不明时交由用户决定。回退后复查实际 Deployment、新流量、首页、核心工具、静态资源、统计和下载，明确提示旧版过期下载风险。Worker 回退不会还原 D1 或用户浏览器中已安装的 SW。不能用全站清缓存替代诊断。

## F. Recovery Final Issue Register

按 01 第 27 节问题编号和原优先级逐项核对。共 27 项，其中 16 项已解决、5 项在本地解决、6 项部分解决。当前生产阻断项 0。工程性测试保留本地结论，未把新版本上线视为远程 CI、第三方依赖或未来业务的验收。

| ID | 优先级 | 状态 | 依据及边界 |
| --- | --- | --- | --- |
| REC-001 | P0 | RESOLVED | 线上质量 65 → 73 的主界面和预览旧下载均为零，重压后两份新文件通过独立基准 |
| REC-002 | P1 | RESOLVED | 生产 #58 对齐明确的本地 RC。版本、脚本、SSR、发现输出及行为吻合。GitHub 尚未包含本次发布提交 |
| REC-003 | P1 | RESOLVED | 普通 XLSX 在线处理、校验与重读通过。宏边界沿用 02.2 |
| REC-004 | P2 | RESOLVED | 加密 PDF 线上显示加密原因并安全拒绝。损坏与签名分流复用 02.2 |
| REC-005 | P2 | RESOLVED | 原分叉在双亲合并解决，保留 HEIC Story，无冲突。当前仅单向领先 |
| REC-006 | P2 | RESOLVED | 音量两个分类路径分别离线重载并导出可复测 MP4 |
| REC-007 | P2 | RESOLVED | 禁用普通缓存的生产首次 TXT 扫描、脱敏与下载通过 |
| REC-008 | P2 | RESOLVED | 合成 `sample.log` 已入发布提交，忽略例外精确。02.4 隔离检出、44 项及格式审计通过 |
| REC-009 | P2 | LOCALLY RESOLVED | 音量发现脚本已按分类验证 10 页与旧路径。生产抽验两个英文入口，未另跑整套脚本 |
| REC-010 | P2 | LOCALLY RESOLVED | 02.4 解决回环 origin、静音 canonical、剪贴板及模拟 GA 前提，03 已复验相关入口 |
| REC-011 | P2 | LOCALLY RESOLVED | SVG 离线导出隔离与主页面构建清单就绪，固定及独立服务多轮通过 |
| REC-012 | P2 | PARTIALLY RESOLVED | 站内视觉验收独立通过。可选 FlowCraft 授权及固定模板仍 BLOCKED |
| REC-013 | P2 | PARTIALLY RESOLVED | 工作流和本地等价检查完成。GitHub 未收到新工作流，首次托管执行待验 |
| REC-014 | P2 | PARTIALLY RESOLVED | 实际 SHA、制品、Deployment、回滚目标和兼容性已关联。未实做非生产跨版本回滚演练，未启用远程强制门禁 |
| REC-015 | P2 | PARTIALLY RESOLVED | 五语隐私说明修正上线，生产 D1 与业务关闭条件匹配。托管 Beacon、网络错误报告的完整投递与政策日期仍待独立核实 |
| REC-016 | P2 | RESOLVED | 03 核对未变小返回原件及元数据说明、五语 FAQ 与字节。生产 FAQ 可展开，发现文本与 RC 一致 |
| REC-017 | P2 | RESOLVED | 统一首次成功上线的北京时间与变更类型，生产发现输出匹配。没有重写未经证实的历史日期 |
| REC-018 | P2 | RESOLVED | 本地 `.env` 已停止追踪且被忽略，保留安全示例。未删除本机配置 |
| REC-019 | P2 | RESOLVED | 95 个已确认的临时产物停止跟踪，保留需要的历史证据及有效样本。未重写 Git 历史 |
| REC-020 | P2 | LOCALLY RESOLVED | GEO 使用公共路径集合并检查 FAQ 可见正文，03 负例有效。线上确认集合相等，未重跑全站内容审计 |
| REC-021 | P3 | RESOLVED | 实际生产 11 月 20 日详情显示不完整，03 已核对完整日期对照与统计规则 |
| REC-022 | P3 | RESOLVED | 03 五语及边界验证过的 MiB 标签与限制已发布，未改字节阈值 |
| REC-023 | P3 | RESOLVED | 黑白工具英文用途限定静态 JPEG、PNG、WebP。03 的正文与输出复核有效，生产 LLMS 一致 |
| REC-024 | P3 | RESOLVED | 项目 README、默认配置和示例已随提交修正，03 独立副本通过 |
| REC-025 | P3 | PARTIALLY RESOLVED | 首访、再访、分块及实际上传基线可用。是否拆包和设置预算 DEFERRED |
| REC-026 | P3 | LOCALLY RESOLVED | 02.4 与 03 的启动顺序、等待收尾、隔离 D1 与正常退出有效。托管 runner 尚无运行证据 |
| REC-027 | P3 | PARTIALLY RESOLVED | 现有统计表与关闭的业务入口兼容，生产只读探针符合预期。若启用账号或支付，仍需完整迁移和独立验收 |

## G. Final Recovery Status

| 项目 | 最终状态 |
| --- | --- |
| Production Release | **PASS** |
| Production Acceptance | **PASS** |
| Recovery Project | **COMPLETED** |
| MCP Development Readiness | **READY** |

线上版本已对齐，必测回归和核心生产冒烟通过，发布记录与回滚判断可追溯。READY 仅表示可以由用户决定是否进入下一阶段。当前无可用的 Webify MCP Server，Agent Mode 未开始。

## H. Remaining Backlog

- **P2**　REC-012 等待有授权的固定参考模板。REC-013、014 保留首次 GitHub 托管 CI、确认实际 check 后的门禁评估及非生产跨版本回滚演练。REC-015 保留托管测量与政策日期复核。
- **P3**　REC-025 按实测收益决定分块和预算。REC-026 跟踪托管环境冷启动与退出。REC-027 在任何账户或计费启用前单独处理迁移、关闭与回滚验收。当前保持关闭。
- **交付边界**　GitHub 同步、完整 Extended、额外浏览器和公开 Changelog 补录的后续上线均未执行。不要用当前远程旧 HEAD 覆盖生产 #58。恢复项目止于本报告。

## I. Token Usage

仅统计本次 Recovery 04 发布与验收。从任务开始前最后一条会话统计到报告核对点取差，Input 含 Cached，Total 为 Input 加 Output。没有把累计值、历史开发消耗或推测数字计入本次发布。统计截止 `2026-12-26T05:42:23.356Z`，不含其后的收尾核验与回复。

| Input | Output | Cached | Total | Source | Token Record ID |
| ---: | ---: | ---: | ---: | --- | --- |
| 10,615,254 | 33,957 | 10,459,040 | 10,649,211 | Codex task telemetry at Recovery 04 release verification | `codex-recovery-04-release-20261226` |

更新日志使用本次首次成功生产部署的北京时间日期，仅登记一次。补录后只验证更新日志、翻译目录和生成物一致性，不再次部署。
