# Webify Project Recovery 03 · 工程治理与 CI

2026-12-26（Asia/Shanghai）。**本地工程验收 PASS，Remote CI Verification Pending**。本次没有提交、推送、修改 GitHub 设置、发布或操作生产数据库。生产版仍需核实 REC-001、002，远端配置、迁移及回退准备尚未验收。本文没有创建生产发布记录。

## A. Git 基线与前置证据

- `main` 的 HEAD 为 `c819906975d727497bbc542d550bcebd9a800900`，父提交 `561fe5e`、`2191c71`。`git rev-list --left-right --count HEAD...origin/main` 为 0/0，仅比较本地引用。未刷新远程引用。无合并冲突。
- 开始时 `git status --short -uall` 有两项已暂存（`.gitignore` 和 356 B 合成 `sample.log`）、31 项未暂存修改、16 个未跟踪文件。包括 02 系列实现、测试、报告、生成文本及本机编辑器文件。起始清单保存在 `.cache/project-recovery-03/baseline`。当前树含未提交和未跟踪的必要文件，单独检出此 SHA 不会得到本轮结果。
- [01 审计](PROJECT_RECOVERY_01_REPORT.md) 已记录生产偏差和严重压缩回归。合并已完成，未发现独立 02.1 验收报告。不能从合并推定线上版本已对齐。
- [02.2](PROJECT_RECOVERY_02_2_REPORT.md) 有 40 项文档元数据测试、真实 Worker 和独立解析验证。[02.3](PROJECT_RECOVERY_02_3_REPORT.md) 覆盖音量双向、脱敏双入口、缓存失效与恢复。[02.4](PROJECT_RECOVERY_02_4_REPORT.md) 有夹具、隔离服务、SVG、视觉和退出时序证据，外部设计参考仍阻塞。只对未变行为复用这些本地证据，未把它们计成本轮新增测试。

## B. CI 建设与验证

[工作流](../.github/workflows/ci.yml) 调用 [CI 入口](../scripts/ci.mjs)，复用现有 Node Test、Playwright Core、脚本、合成夹具以及 [本地 Worker](../scripts/lib/local-worker.mjs)。PR、main 推送和手动触发。同一 PR 或 ref 的同模式运行取消较旧任务。手动扩展与普通运行分组，避免推送中断长矩阵。

| 状态 | 证据 |
| --- | --- |
| Workflow Implemented | 是。`core` 为常规门禁，手动勾选 `extended` 后才在 core 成功后执行第二个 job |
| Locally Verified | actionlint v1.7.12、YAML 解析、14 + 9 个步骤、触发器、权限、40 位 Action 引用、Bash 语法、脚本路径和 Node 语法通过。常规等价命令在 macOS arm64 实跑，见 G |
| GitHub Actions Verified | 否。未推送，未触发 GitHub 托管环境，未验证远程缓存、归档或 Linux 浏览器运行 |
| Pending Remote Execution | 首次 PR、main 及手动扩展。远程完整矩阵和耗时需单独记录 |

### 常规和扩展职责

- `core` 使用 ubuntu-24.04，45 分钟。Node 24.18.0 满足 `engines.node`，pnpm 按 `packageManager` 取 11.24.0。冻结安装，准备 Chrome 系统依赖、ffmpeg、ffprobe，检查计划、Lint、类型及生成文本。先执行只读 `check:llms`，避免生成覆盖过期文件。独立测试自动收集 app、server、scripts，两个需要浏览器的测试另放浏览器步骤。真实本地 D1、隐私、安全及九格式解析与导出审计均纳入。
- `pnpm build` 后，`discovery` 读实际 Worker，检查构建信息、两份 LLMS、禁用接口、SEO、GEO 和音量发现。直接运行 `check-geo.mjs`，不隐式刷新生成物。`core` 测本地服务生命周期、Compress Image 契约矩阵、Document Metadata、Sensitive Redactors、文件脱敏与增大音量禁用 HTTP 缓存离线、Video Mute、SVG 离线、Changelog。每组自启 IPv4 回环 Worker，使用独立临时 D1、就绪检查和结束清理。
- `extended` 使用 macos-15，180 分钟。新检出重新构建。需要系统 Chrome、sips、ffmpeg/ffprobe 和 Playwright 的 Firefox、WebKit。追加 PNG 合成，`result-validity --matrix` 的 43 个 ID 加常规压缩矩阵恰好等于全部 44 个 ready 工具。另跑全量语言切换、工具正文、多宽度视觉与交互、脱敏发布和模拟 GA、音量完整流程。两层合并覆盖脱敏 file/text、音量 increase/decrease 的默认与禁用 HTTP 缓存组合，SVG 和 QR 复用已有跨引擎入口。视觉套件核对布局、交互与截图，不宣称像素级对比。未将外部 FlowCraft 模板、真实用户素材或生产冒烟加入门禁。
- 两个 job 均为 `contents: read`，检出不持久化凭据，无 `pull_request_target`、生产 Secrets、发布环境、写权限或自动部署。应用统计、业务开关和遥测在常规测试关闭，专门的 GA 用例使用合成 ID 和拦截响应。缓存 pnpm store，仅 main push 允许保存。缓存不包含测试下载件或环境文件。
- 子进程失败即停止，保存具体命令、状态及信号，清理后传回原始退出码。没有放宽断言、自动重试或 `continue-on-error`。仅失败时归档白名单报告和失败截图，保留 5 天。排除整份工作树、环境配置、下载件、浏览器配置、原始日志和未筛选的 Trace。首次负例 GEO 返回 1。另用独立合成进程验证 Node 未捕获异常会把 7 变成 1，修正后 CI 入口和 `failure.json` 都是 7。
- 首次远程运行前确认仓库策略允许所列 Actions、托管 runner 和所需软件源。获准推送后先核对 PR 对应 SHA、日志、耗时与失败产物，再观察 main，手动运行扩展。稳定后建议在 main 规则中将实际出现的 `core` check 设为必需，要求 PR 审核和对最新候选重验，避免把只手动运行的 job 设成所有 PR 的必需项。未改仓库设置。

依据 [GitHub 工作流语法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)、[并发控制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)、[托管运行环境](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)、[安全使用](https://docs.github.com/en/actions/reference/security/secure-use) 和 [Playwright CI](https://playwright.dev/docs/ci) 核对。固定的官方发布为 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1)、[setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0)、[pnpm/setup v3.2.0](https://github.com/pnpm/setup/releases/tag/v3.2.0) 和 [upload-artifact v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2)。未升级项目依赖或修改锁文件。

## C. 环境和仓库治理

检查本地可达 Git 历史中的 `.env*`、`.dev.vars*`。实际 `.env` 只有一个 0 B 版本，示例历史中未发现已赋值的秘密密钥或令牌。没有据此断言所有历史文件均无秘密。未重写历史。若以后确认泄漏，应先撤销、轮换并查访问记录，再经授权处理历史。

| 分类 | 处理 |
| --- | --- |
| A 源码、测试和合成样本 | 保留处理模块、自动化脚本、日志样本的精确忽略例外、带密码 PDF 与其他 fixtures。保留 `chrome-macos.sh` 可执行权限。发布候选需包含这些未提交文件 |
| B 文档、视觉证据 | 保留 `docs/audits/` 等历史记录、基准、正式公共资产及 Recovery 报告。有下载件或日志后缀的审计附件仍可能是复现依据，不批量移除 |
| C 临时产物 | 只停止跟踪 85 个 `.playwright-cli/` 快照及图片、5 个 `.scratch/` 一次性文档/浏览器探针、2 个 `output/playwright/` 运行截图、3 个编辑器记忆文件。正式测试已有对应处理及合成样本，未发现对这些临时路径的运行依赖 |

另停止跟踪空 `.env`，合计 96 个文件、1,391,537 B。仅用 `git rm --cached`，逐项确认 96 个磁盘原件仍在且均被忽略。相关索引移除与 `.gitignore` 已暂存，原先的测试样本仍在索引。新增环境、编辑器、Playwright 和临时输出规则，保留示例。两份示例将公开配置与服务端密钥分区，GA 示例禁用，凭据留空。独立副本未复制 `.env`、`.dev.vars`、node_modules 或本机产物。

[AGENTS.md](../AGENTS.md) 增补目录、范围、本地处理、缓存、复测、发布权限和统计缺失规则。保留原子工具审查顺序和用户指定后才登记的要求。[README](../README.md) 改为实际技术栈、工具清单、本地 D1 初始化、测试入口、MCP 现状、构建追踪和发布权限。

## D. 构建和发布追踪

`pnpm build` 在三类资产准备及 Nuxt 成功后执行 [build-info.mjs](../scripts/build-info.mjs)。静态写入 `.output/public/build-info.json`。可按需 GET `/build-info.json`，没有新增业务请求、数据库依赖或管理接口。构建版本取同一产物 `/_nuxt/builds/latest.json` 的真实 ID。版本号不足以证明字节一致，正式归档还要核对制品摘要。

实际最终本地构建和回环 GET 样例如下。

```json
{
  "schemaVersion": 1,
  "commitSha": "c819906975d727497bbc542d550bcebd9a800900",
  "buildVersion": "041fad5c-b043-4401-afba-f9d1815d089d",
  "builtAt": "2026-12-26T05:11:43.637Z",
  "environment": "local",
  "dirty": true
}
```

优先读取 Git HEAD 和工作树状态，无 Git 时只接受格式有效的 `GITHUB_SHA`。时间为生成时 UTC。构建环境仅接受 local、ci、preview、production。缺失字段为 `Unknown`，无法判断脏状态时不报 clean。项目没有独立应用版本号。未公开文件清单、分支、主机、私有变量或凭据。GitHub 上还会检查 SHA 与事件一致、环境为 ci、dirty 为 false。脏树样例不能作为正式发布候选。

正式发布时在受控发布记录中逐次填写 Git SHA、实际 buildVersion、制品摘要、Cloudflare Version ID 与 Deployment ID、成功时间（UTC 和北京时间）、环境、操作者、迁移状态、验收结果、证据及上一个可回退版本。以实际发布产物为准，`pnpm deploy` 会重建，不能沿用 dry run 或 CI 的 ID。

## E. 信息一致性

| 编号 | 结果与证据 |
| --- | --- |
| REC-015 | 五语隐私及关联条款已修正。D1 统计按工具 ID 保存累计打开数和最后更新时间。脱敏工具由用户准备离线，视频音量引擎加载后尝试预热。Cache Storage 只保存允许的公开页面和静态资源。说明 GA 的配置条件与敏感路由排除、托管层独立测量和 Clerk 的业务开关加双密钥条件。未新增广告、统计或处理功能。未发现需修改的硬编码工具总数，实际数量由注册表核对。托管层 Beacon、网络错误报告和正式政策日期仍需发布时确认，未改 `legalPolicyDate` |
| REC-016 | 五语 FAQ 与隐私说明均注明 Compress Image 无法减小时返回原件，保留原有元数据。契约场景 01 为 compressed，02 为 unchanged，后者与原始字节一致。五语实际展开 FAQ，生成文本同步 |
| REC-017 | 五语 SEO、正文、跨日说明与 LLMS 改为首次成功生产发布、Asia/Shanghai，覆盖新增、改进与修复。日期换算函数原已符合要求。UTC 仅用于稳定格式化日历日期。核对 12 月 13 日 slimdeer 改进与 12 月 6 日指定大小压缩修复。未推定历史上线日期，未改历史记录 |
| REC-020 | 缺口在 `check-geo.mjs` 的路径清单和正文取值。LLMS 生成器已收录 FAQ，无须另建生成器。改用 `getIndexablePublicPaths`、`buildLocalePath`，与实际 Sitemap 逐 URL 集合核对，单列退款等 noindex 页面。SEO/GEO 共用 `scripts/lib/site-faq.mjs`，逐题检查标题、折叠按钮、关联答案及段落。仅展开答案容器，排除脚本和隐藏后代。正文删除负例能拦截 |
| REC-021 | 复用 `summary.incomplete`、`day.incomplete`，在总览、日期无障碍标签和日详情提示不完整。11 月 20 日有已知小计且不完整，12 月 13 日完整。没有重设统计或修改历史值。Input 含 Cached，Total = Input + Output。同 ID 只计一次，跨日不可拆分时保持未分配 |
| REC-022 | Markdown 5、文件字数统计 50、视频静音与音量 50/100 的单位按 1 MiB = 1,048,576 B 修正。五语事实、提示、适用的文件大小格式与静音断言同步。仅相应调用方采用二进制标签。保留原上限、编码算法与其他工具行为。补测边界字节及五语文案 |
| REC-023 | 黑白工具英文用途与副标题限定静态 JPEG、PNG、WebP。原输出说明正确，保留 PNG、JPG 及浏览器支持时的 WebP。未扩展格式 |
| REC-024 | 清除 README、示例及 Nuxt 默认 SaaS 模板信息。当前 44 个工具、7 个实际分类与热门聚合入口、5 种语言。MCP 仅介绍页面、本地 PoC 和 v1 契约，不提供远程服务 |

`pnpm generate:llms` 生成公开文本。`llms.txt` 10,316 B，`llms-full.txt` 990,476 B。对照真实 HTTP、源码和构建文件，UTF-8 字节一致。以 HEAD 为基准的完整差异还包含 02.2 文档元数据更新。未批量改写其他页面 SEO。其他工具的旧单位用语、历史证据去重、外部设计模板授权和遗留平台路径保留为后续事项。

## F. 构建体积基线

执行 `BUILD_ENVIRONMENT=local pnpm deploy:check`，再运行 [measure-build.mjs](../scripts/measure-build.mjs)。以下静态清单以字节计。磁盘为实际保存值，Raw 对已压缩的 FFmpeg 文件解压，gzip 为其他文件逐个使用 Node zlib 默认配置压缩再求和，预压缩文件沿用已有字节。Worker 脚本是 JS 子集，表中子集不可重复相加。

| 范围 | 文件数 | 磁盘 B | Raw B | gzip B |
| --- | ---: | ---: | ---: | ---: |
| `.output/public` | 517 | 49,472,858 | 71,417,726 | 24,421,443 |
| JS / MJS | 228 | 12,172,386 | 12,172,386 | 4,022,061 |
| 文件名含 worker 或 SW 的脚本 | 19 | 1,810,538 | 1,810,538 | 523,516 |
| WASM（含预压缩） | 9 | 32,334,401 | 54,279,269 | 17,154,452 |
| `.output/server` 全目录 | 558 | 9,509,105 | 9,509,105 | 2,744,900 |

Nitro 报告 9.51 MB / 2.74 MB gzip。Wrangler 4.114.0 的实际 dry run 打包 **10,258.59 KiB / 2,248.77 KiB gzip**，绑定 DB 和 ASSETS，日志明确 dry-run 退出。服务端目录、部署包和静态资产是三个口径。Vite 仍提示部分压缩后分块超过 500 kB 及插件耗时。本轮不改分包。

| 主要文件 | Raw B | gzip B |
| --- | ---: | ---: |
| `ffmpeg-core.wasm.gz` | 32,232,419 | 10,287,551 |
| `vision_wasm_internal.wasm` | 9,574,032 | 2,926,160 |
| `vision_wasm_nosimd_internal.wasm` | 9,448,638 | 2,921,421 |
| `heic-decode-CQgfkaE0.js` | 2,042,343 | 712,423 |
| `pngdeer_wasm_bg.wasm` | 1,973,072 | 617,781 |
| `pdf.worker.min.wgc6bjNh.mjs` | 1,078,612 | 298,875 |
| `B__iI7fl.js` | 836,793 | 274,548 |
| `svg-optimize.worker-DzYBlku0.js` | 566,695 | 161,308 |
| `spreadsheet-CDArQWGm.js` | 494,796 | 159,940 |
| `pdf-CCYu-in7.js` | 430,161 | 178,311 |

### 浏览器实测

Chrome 159.0.8154.113、1440 × 960。每条路径独立新上下文，同一页连续导航两次，等 networkidle，不选择文件。汇总同源 Navigation / Resource Timing 的 transferSize，含响应头估计和缓存影响。JS 列仅对实际观察到的静态路径去重，给出离线计算的 gzip 参考。首次导航包含预取，无法将所有请求都认作首屏必需，也不能当作线上 CDN 流量。

| 路径 | 首访传输 B | 再访传输 B | JS 数 / gzip B | 初始 Worker |
| --- | ---: | ---: | ---: | --- |
| `/` | 882,216 | 49,446 | 75 / 766,500 | 无 |
| `/en/image-tools/compress-image` | 868,421 | 47,575 | 73 / 758,041 | image-compress |
| `/en/privacy-tools/document-metadata-remover` | 870,870 | 46,656 | 73 / 759,446 | metadata |
| `/en/video-tools/increase-video-volume` | 879,670 | 45,586 | 81 / 767,442 | 无 |

这四次冷导航均未观测到 WASM 传输。页面 HTML、初始应用及交互脚本与工具引擎分开看。视频处理时 FFmpeg 核心及解压内存、视觉模型的 SIMD 变体、HEIC 解码、PDF Worker 及多个表格分块是后续增长观察点。未设硬性体积门禁。全清单和逐请求记录保存在 `.cache/build-size.json`。

## G. 本地测试和证据

本机 macOS arm64，Node 24.18.0、pnpm 11.24.0、Nuxt 4.5.2、Nitro 2.13.4、Playwright Core 1.61.0。下表按独立门禁组计数，重复复核和组内用例不重复计入组数。`W` 表示临时回环 Worker，`D` 为独立副本 `http://127.0.0.1:48742`，canonical 为 `https://webify.tools`，仅作 URL 校验。`N` 为 `node --experimental-transform-types --import ./scripts/alias-register.mjs`。

| 组 | 执行命令或入口 | 最终结果 |
| --- | --- | --- |
| 1 | `actionlint .github/workflows/ci.yml`、YAML、shell、依赖、命令和 `node scripts/ci.mjs plan` | PASS，含失败退出码负例 |
| 2 | 排除本地配置、产物和依赖的工作区副本，`pnpm install --offline --frozen-lockfile` | PASS，使用现有 store，未拷贝 node_modules。不是从旧 HEAD 获得的新修复 |
| 3 | `pnpm lint` | PASS，独立副本及最终工作区 |
| 4 | `pnpm typecheck` | PASS |
| 5 | `node scripts/ci.mjs test` | PASS，98 个文件，998 通过、0 失败、0 跳过、0 取消、0 TODO，含本地 D1 与安全测试。另 9 格式 × 2 策略全部通过 |
| 6 | `pnpm db:check`、`node --env-file-if-exists=.env scripts/check-deployment.mjs` | PASS，本地迁移文件及部署配置静态检查 |
| 7 | `pnpm generate:llms`、`pnpm check:llms` | PASS，生成物一致 |
| 8 | `pnpm deploy:check` | PASS，生产构建及 Wrangler dry run，无实际发布 |
| 9 | `node scripts/ci.mjs discovery` | PASS，元数据与构建 ID 一致，6 个禁用接口返回 404。下述 SEO/GEO 全部通过，另核对音量 10 页、12 重定向和 12 个旧路径 404 |
| 10 | `node scripts/ci.mjs core` | PASS，服务生命周期 4 项及 8 个浏览器套件，详见下文 |
| 11 | `pnpm dev` 后依次 `pnpm check:seo`、`pnpm check:geo`、`pnpm check:llms`、`pnpm test:llms` | PASS，前两项显式传入 D、canonical 和报告路径，LLMS 测试 9/9 |
| 12 | `N scripts/black-and-white.e2e.mjs D O`、`pnpm test:markdown-to-html:browser D O` | PASS，黑白 29 个场景、80 个响应式状态，Markdown 6 组、40 个布局。O 为独立输出目录 |
| 13 | 五语专项、`N --test app/i18n/catalog.test.ts scripts/governance.test.mjs` 及最终 `N scripts/changelog.e2e.mjs W O` | PASS，专项 7 路径 × 5 语言 × 4 宽度共 140 检查，0 横向溢出或记录错误。目录和治理 10/10，更新日志 60 组语言日期、20 布局、2 时区 |
| 14 | `node scripts/measure-build.mjs` | PASS，4 条路径 × 2 次导航 |
| 15 | `N scripts/with-local-worker.mjs mcp-poc/result-validity --matrix file-text-count` | PASS，扩展样本 5 个语言场景、0 失败。未据此判定扩展全量通过 |

**本地必需验收 15 组通过，最终失败 0、跳过 0、阻塞 0、未运行 0。** 另有可选外部设计参考 1 项 BLOCKED。未运行的后续验证分为 3 组，即完整 Extended、GitHub 托管执行、生产发布与冒烟。Firefox/WebKit 仅核对入口与 `playwright-core install --dry-run firefox webkit` 的依赖解析，未实际运行。Linux/macOS 托管镜像、网络下载、远程权限策略及缓存仍待验证。

- 两环境分别通过 SEO 303/303、重定向 512/512、无效路径 14/14、站点 FAQ 60 组、Sitemap 295 个唯一 canonical、GEO 300/300（295 canonical + 5 noindex）、220 个工具语言解释。两份 LLMS 均返回 200 且 UTF-8 有效。核对 robots、版本静态文件、标题、canonical、hreflang、可见正文和 JSON-LD。
- 常规浏览器覆盖 Compress Image 16 个契约场景和 20 个布局组合，含预期拒绝与过期结果。文档元数据 18 流程、120 布局、9 下载。脱敏 45 场景、125 状态，禁用 HTTP 缓存后离线下载九种文件并完成文本 Worker，零外部请求。增大音量离线验证 2 个下载。静音实测设备限额 100 MiB，SVG 6 个检查和 20 个布局。Changelog 完整跑后，针对最终总览提示另跑一次。整套 core 在首次构建跑通，后续改动按影响范围复测，未将其称为最终产物全量复跑。
- 音量离线报告中的 1 条断网统计像素失败伴随 1 条控制台断网提示，另有 2 个 blob 请求中止。已核对 URL、错误类别与下载校验，未见外部请求或输出失败。该结果不能描述成零控制台错误。保留原诊断，未屏蔽日志。
- 失败历史。首次强化 GEO 为 265/300，25 项用独立副标题的页面错误匹配了注册描述，10 项为校验局部变量同名。修正后同时断言注册描述对应 JSON-LD 和实际展示的用途正文。独立副本首次 Markdown 浏览器测试记录 3 个 503。确认 `/api/tool-stats` 为 503，仅对该副本 `pnpm db:deploy-local` 后恢复 200，原断言全部通过。专项探针首次遇到 Vite 新依赖预构建期间跨页导航中止，分路由独立标签复核全部 140 项。沙箱中一次 pnpm 版本探测因 store 路径中止，回到本机环境核对 CLI 及隔离冻结安装成功。
- 按本地证据核对隐私边界。业务入口关闭，真实临时 D1 测试验证计数，合成文件与标记用于下载、网络、控制台及缓存检查。未开放新的远程处理路径、统计接口、危险 HTML 渲染或第三方依赖。无法从这些样本推断托管平台的全部行为。
- 证据目录为 `.cache/project-recovery-03/`（`final-test.log`、`build-final.log`、`discovery-final.log`、`dev-*.log`、`core.log`、`copy-probe.json`、`final-changelog/`、`bw-dev/`、`md-ready/`、首败记录及截图），另有 `.cache/ci/`、`.cache/mcp-phase2/`、`.cache/mcp-phase15/`。均为本机产物，不进入版本库。

## H. Recovery 01 问题总表

按 [01 原始问题表](PROJECT_RECOVERY_01_REPORT.md) 逐项核对。LOCALLY RESOLVED 只表示本地范围成立。生产问题在复验前维持原状态。

| 编号 | 状态 | 依据或剩余条件 |
| --- | --- | --- |
| REC-001 | UNRESOLVED | 生产 P0 压缩结果过期。当前本地契约通过，线上两处下载仍需实测 |
| REC-002 | UNRESOLVED | 已审计的生产与 main 有差异。当前部署、版本、JS、SSR 和发现文本未重新比对 |
| REC-003 | LOCALLY RESOLVED | 普通 SheetJS XLSX 与危险宏边界有 02.2 和本次回归证据 |
| REC-004 | LOCALLY RESOLVED | 加密、损坏、签名和正常 PDF 分类已覆盖 |
| REC-005 | RESOLVED | 双亲合并已完成，本地引用无分叉、无冲突，保留 HEIC Story。后续修改仍待提交 |
| REC-006 | LOCALLY RESOLVED | 02.3 音量双入口离线通过，本次增大音量冷缓存再验 |
| REC-007 | LOCALLY RESOLVED | 脱敏 Worker、九格式和文本离线通过 |
| REC-008 | LOCALLY RESOLVED | 合成 LOG 在索引，忽略例外、独立副本与九格式审计通过，旧 HEAD 仍无样本 |
| REC-009 | LOCALLY RESOLVED | 10 个正式音量页面及旧入口发现检查通过 |
| REC-010 | LOCALLY RESOLVED | 02.4 回环、canonical、剪贴板和模拟 GA 边界。本次静音、脱敏复测 |
| REC-011 | LOCALLY RESOLVED | SVG 导出隔离及原页面构建清单就绪检查通过 |
| REC-012 | PARTIALLY RESOLVED | 核心视觉已有 02.4 证据，外部设计参考缺固定授权模板，独立 BLOCKED |
| REC-013 | PARTIALLY RESOLVED | CI 已实现和本地验证，等待首次远程运行 |
| REC-014 | LOCALLY RESOLVED | build-info 与清单绑定，本地 GET 通过。真实 Deployment ID 关联和回退待发布 |
| REC-015 | LOCALLY RESOLVED | 五语隐私、统计、缓存、Clerk 条件已修正，托管实际配置待复核 |
| REC-016 | LOCALLY RESOLVED | 原件回退 FAQ、五语交互与交付字节对照通过 |
| REC-017 | LOCALLY RESOLVED | 统一首次成功发布日。未重写缺少生产依据的历史日期 |
| REC-018 | LOCALLY RESOLVED | 停止跟踪实际环境文件，保留安全示例与本机文件 |
| REC-019 | LOCALLY RESOLVED | 95 个确认的临时文件移出索引。保留历史审计材料和有效夹具 |
| REC-020 | LOCALLY RESOLVED | GEO 补齐五语 FAQ、可见正文负例、索引集合与 noindex 分列 |
| REC-021 | LOCALLY RESOLVED | 统计不完整状态已展示，保留已知小计和未知值 |
| REC-022 | LOCALLY RESOLVED | 已登记四类工具单位和对应测试一致，不改阈值 |
| REC-023 | LOCALLY RESOLVED | 黑白格式用途限定，真实输出、降级及发现文本复查 |
| REC-024 | LOCALLY RESOLVED | README、默认配置与干净副本验证完成 |
| REC-025 | LOCALLY RESOLVED | 已建立静态、传输和实际 dry run 基线。优化与阈值 DEFERRED |
| REC-026 | LOCALLY RESOLVED | 复用 02.4 隔离服务与退出测试，CI 有独立临时 D1。托管环境稳定性未验证 |
| REC-027 | PARTIALLY RESOLVED | 已核对迁移、绑定及默认关闭的 6 个入口。线上状态 Unverified，启用业务前仍缺相应迁移与独立验收 |

<a id="release-checklist"></a>

## I. Recovery 04 Release Checklist

以下为待办。生产配置、迁移和部署状态均为 **Unverified**。开始发布前必须补齐候选和授权。REC-001、002 是本次需处理的生产差异，未通过线上复验前不能宣布恢复完成。

### 1. 发布候选与门禁

- [ ] 明确版本范围和 Git 授权。刷新远端后核对分支、合并基线及差异。纳入 02.2 的 PDF 测试和样本、02.3 离线控制器及 Worker、02.4 脚本与可执行位、03 工作流及生成文件。确认忽略规则和索引移除正确，无用户资产或敏感配置。用干净检出记录完整 Release Candidate SHA。
- [ ] 核对该 SHA 或与其内容对应的 PR 合并结果，记录远程 core 运行链接、结论和必要诊断。手动跑 Extended，复核 44 工具、五语、响应式、离线和支持的引擎。外部参考单列。确认零未解释的必需失败。
- [ ] 冻结安装、Lint、Typecheck、独立测试、隐私与安全、SEO/GEO、LLMS、Production Build 和 Wrangler dry run。候选环境明确，`dirty=false`，SHA、UTC 时间、Nuxt ID 和元数据可读取。核对前端体积和服务端打包。保留最终产物及摘要。
- [ ] 确认 `/sitemap.xml` 为服务器生成，实际请求返回有效 XML。用当时注册表重算 URL，当前参考值 295。核对 robots、canonical、hreflang、noindex、FAQ、五语 Story、Changelog 和两份 LLMS。复核隐私页、条款日期及托管统计启用范围。

### 2. Cloudflare 和数据

- [ ] 区分 `nuxt.config.ts` 的兼容日期 2026-07-24 与 `wrangler.jsonc` 的 2026-07-28。后者使用 `nodejs_compat`，符合该日期段的 [Node 兼容说明](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)。未改任何日期或 flag。按 [Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/) 核对实际账户、服务 webify-tools、生产环境、域名 webify.tools、入口、静态目录和绑定。
- [ ] 核实 `ASSETS → .output/public`、`DB → webify-db` 的实际资源、权限与环境。确认 `APP_ENVIRONMENT=production`、`APP_URL` 与 `NUXT_PUBLIC_SITE_URL` 均指向正式 origin，核对 GA 和托管 Beacon、traces 采样配置。默认关闭业务 API 与 Creem，不注入无关密钥。若计划上线其他业务，停止沿用当前迁移范围。
- [ ] 按 [D1 迁移说明](https://developers.cloudflare.com/d1/reference/migrations/) 先只读核对生产迁移列表、`tool_stats` 表及 tool_id、open_count、updated_at。`drizzle.config.ts` 只跟踪统计 schema，唯一 SQL 是 `0001_tool_opens.sql`，没有账户和计费表的迁移链。禁止以 seed、修改历史 SQL 或启用开关替代所需迁移。若有待应用迁移，先审阅兼容性、备份/恢复点和回退，再单独取得生产迁移授权。
- [ ] `scripts/check-deployment.mjs` 检查 DB 标识存在和 URL 等静态条件，部分业务条件只告警。`pnpm deploy:check` 只构建和 [dry run](https://developers.cloudflare.com/workers/wrangler/commands/workers/)，不包含该预检，不证明账号额度、真实绑定和线上数据库可用。对照 [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) 核实当前套餐、实际上传包和单个静态资产。当前最大磁盘文件为约 9.81 MiB 的预压缩核心。

### 3. 授权、发布、验证与回滚

- [ ] 先保存旧 Worker 版本、Deployment ID、静态资源映射、绑定清单、可回退版本和数据库兼容判断。指定回滚人及触发条件。在非生产环境验证可恢复路径。回退 Worker 不会自动回退 D1 或已安装的 Service Worker。
- [ ] 取得正式部署授权后才使用既有发布流程。若执行 `pnpm deploy`，设置正确的 `BUILD_ENVIRONMENT`，记录其重新构建的实际 ID。核对部署记录与最终制品，填写 D 节字段。出现错误版本、敏感数据外传、核心交付失败或严重错误率上升时停止放量并按获准方案回滚。
- [ ] 生产冒烟使用合成输入。核对首页、类别、五语工具页、旧路径、404、MCP 介绍、契约、页脚、Story、统计可用性及业务接口排除。复测普通 XLSX、受保护 PDF、敏感文件首次离线扫描及音量增减离线、下载与旧缓存升级。不得用真实用户文件。
- [ ] **REC-001** 在主界面和预览弹窗分别复现 65 → 73。变更质量后过期结果不能下载，两处零旧下载事件。重新处理 73 后实际下载，分别与独立生成的 65、73 样本比对字节、解码和原件不变。再验证未变小返回原件及元数据提示。
- [ ] **REC-002** 比对公开 `/build-info.json`、`/_nuxt/builds/latest.json`、本次打包的关键脚本摘要和部署 ID。用全新及已有浏览器上下文对照 SSR、Sitemap、LLMS、Service Worker 更新和回退。确认验收通过再关闭线上问题。仅按用户指定登记首次成功上线的北京时间日期与可核实用量。

## J. Token Usage

本次环境没有可核实的任务级 Token 增量。未使用配额、耗时、行数或会话累计量代替，未创建公开更新、待发布记录或 TokenRecord。

| Input | Output | Cached | Total | Source | Token Record ID |
| --- | --- | --- | --- | --- | --- |
| Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable |
