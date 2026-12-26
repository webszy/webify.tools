# Webify — Project Recovery 01

**Production Alignment & Full Project Health Audit · 生产对齐与全项目健康审计**

## 1. Executive Summary

**审计日期为 2026-12-26（Asia/Shanghai），对象为 Webify.tools。建议恢复隔离开发，阻止当前版本直接发布。** 当前最紧急的风险在生产压缩页。用户用质量 65 压缩后改到 73，旧模块仍能从主按钮和预览弹窗下载上一次的 25,904 B 文件。实际以 73 重压应是 30,115 B。线上模块与隔离复现所用 JS 的 SHA-256 完全相同。GitHub main 已在两个入口阻止过期下载。生产仅做只读请求，未测试真实用户文件，无法确定已经发生了多少次错误交付。

### 1.1 三个决定

| 事项 | 判断 | 理由与条件 |
|---|---|---|
| Development Readiness | **READY_WITH_LIMITATIONS** | 经验证的 GitHub main 可构建、可本机运行。主工作区在审计期间出现外部合并冲突，处理并重验前不能用作交付基线 |
| Production Deployment Readiness | **BLOCKED** | 生产 P0 仍在。应优先验证修复候选。整站发布另需处理 XLSX、PDF、离线和测试问题，明确发布范围并验证同一份制品 |
| MCP Phase 3 Readiness | **READY_WITH_LIMITATIONS** | 适合先做隔离设计与单工具验证。必须确认开发基线、建立基础 CI、控制计数与第三方请求。尚不具备生产 Agent Mode 或真实客户端支持证据 |

### 1.2 评审问题索引

| # | 问题 | 直接回答与依据 |
|---|---|---|
| 1 | 本地等于 GitHub main 吗 | 否。初始及复核 HEAD 为 `561fe5e`，远端为 `2191c71`，本地独有 1、远端独有 11。第 3–5、32 节 |
| 2 | 线上版本 | DEPLOYMENT-CONFIRMED，Cloudflare #57 全量承接流量，注释为 `77e8eb6` 基线加 slimdeer 日期补丁。整站与 main 为 MISMATCH。第 7–8 节 |
| 3 | 哪些提交尚未发布 | MCP 说明与发现、页脚、压缩旧结果保护及 v1，Android TV、Favicon、Video Frame 三篇 Story 及相关登记差异。HEIC Story 仅本地分支。其他 Phase 1.5 改动未逐模块在线取证 |
| 4 | MCP 说明页 | 未上线。线上 `/mcp` 及五语路径均 404，main 对应六条均 200，明确开发中 |
| 5 | Agent Contract | 未上线。线上 SSR 和实际压缩 JS 都缺标识，版本记录和旧构建验证相符 |
| 6 | 可用工具数量 | 注册 ready 44，生产首页与 Sitemap 可发现 44。main 本机 44 均有主路径成功样本。没有证据证明线上每种格式可处理。第 9、14–17 节 |
| 7 | 真实业务故障 | 生产对应的旧压缩模块、main 的文档元数据工具、增减音量的离线功能，以及敏感文件脱敏在禁用 HTTP 缓存时的离线扫描 |
| 8 | 哪些是环境或脚本原因 | pnpm 和 D1 权限、缺夹具、启动及关闭时序、临时 Worker 中断、模拟分析前提、静音 canonical、SVG 断网时序、过期的音量发现断言。视觉模板缺失另计阻塞。第 13–17 节 |
| 9 | 文档历史问题 | 5/5 仍复现。4 项 XLSX 假阳性，1 项加密 PDF 提示分类错误，文件仍被拒绝 |
| 10 | Phase 1.5 回归 | main 本轮没有观察到过期交付或语言切换重建。生产压缩页仍有旧逻辑，和 main 回归分开判断 |
| 11 | SEO、GEO、Sitemap | main 通用检查通过，补测五语 FAQ 后覆盖 295 条 canonical。脚本和文案仍有缺口。生产 290 条，少五个 MCP URL |
| 12 | 构建及 dry-run | 均通过。Wrangler 估算 gzip 2,244.73 KiB。第 11 节 |
| 13 | 发布前的必办项 | 解除 REC-001 的错误交付风险，确定版本和合并状态，处理核心格式失败并在候选制品重验。不得以 dry-run 成功作为发布批准 |
| 14 | 待清理 | 先审阅 .playwright-cli、.scratch、output、.workbuddy-ai、历史下载物和截图及空 .env 的跟踪策略。保留依赖、许可证和必要的脱敏基准。第 24 节 |
| 15 | MCP 前需要 CI 吗 | 需要。GitHub Actions 0 workflow、0 run。先让核心测试与版本偏差可见，云端 Git 触发器权限不足。第 25 节 |
| 16 | Phase 3 可以恢复吗 | 附条件可以，仅限明确的隔离基线，先以 Compress Image 为范围。第 30 节 |
| 17 | 优先哪三件事 | 确认发布基线并验证压缩修复、恢复格式和离线可靠性、建立 CI 与可追溯发布检查。第 29 节 |

**证据用语**　VERIFIED 为本轮实测，CODE-CONFIRMED 为源码确认，DEPLOYMENT-CONFIRMED 为部署记录直接证明，HISTORICAL 为历史资料，INFERRED 为有依据的推断，UNKNOWN 为证据不足。套件 PASS / FAIL / BLOCKED / SKIPPED / NOT_APPLICABLE 与模块状态分别统计。遇到权限不足不据此判定线上故障。除特别说明，所有测试均针对独立的 GitHub main 快照。

## 2. Project Health Dashboard

**97 组实际执行，93 PASS、4 FAIL、0 SKIPPED，另有 2 BLOCKED。** 去重后 Node 非浏览器测试 983 项，978 通过、5 失败。另有 Chrome 套件中可逐项计数的 21 个 node:test 项，合计可明确计数 1,004 项，999 通过、5 失败。其他脚本的场景与页面矩阵另列，避免重复加总。共 27 个独立问题，P0 × 1、P1 × 2、P2 × 17、P3 × 7。

| Module | Status | Key Findings | Priority |
|---|---|---|---|
| Git Repository | WARNING | 初始分叉，后续出现三处未解决冲突 | P2 |
| Development Environment | WARNING | 锁定安装成功，夹具和外置视觉基准需处理 | P2 |
| Production Deployment | FAILED | 服务在线，活跃版本含已复现的错误交付路径 | P0 |
| Source Alignment | FAILED | 本地、main 和生产不同，缺功能和上线凭证 | P1 |
| Core Tools | FAILED | 44 条主流程有成功样本，部分普通 XLSX 无法处理，另有离线故障 | P1 |
| Build | HEALTHY | lint、类型、构建、dry-run 通过，有体积告警 | P3 |
| Unit Tests | FAILED | 文档元数据 5 项失败 | P1 |
| Browser E2E | FAILED | 文档元数据、音量及其发现脚本失败，视觉 2 项阻塞 | P1 |
| SEO | WARNING | main 通用检查通过，生产 MCP 路径缺失 | P1 |
| GEO | WARNING | main 生成一致，线上缺 MCP 与三篇 Story，GEO 脚本漏 FAQ | P2 |
| Localization | WARNING | 五语核心矩阵通过，日期及若干文案语义不一致 | P2 |
| Privacy | WARNING | 隔离样本未观察到外传，隐私说明需修订，边缘注入范围未知 | P2 |
| Worker | WARNING | 本地 SSR 和 API 通过，长跑中一次开发进程中断 | P3 |
| D1 | HEALTHY | 本地迁移与读写通过，线上只核实迁移元数据 | — |
| MCP | WARNING | 完成到本地 Phase 2，未接入远程服务 | P2 |
| Agent Contract | HEALTHY | 限 main 压缩工具，16+20 通过，部署差异另列 | — |
| Repository Hygiene | WARNING | 空配置和历史临时产物受控 | P2 |
| CI/CD | WARNING | GitHub 无工作流，云端触发器状态 UNKNOWN | P2 |

## 3. Repository Snapshot

**VERIFIED**　审计日为 2026-12-26（北京时间）。项目 [webszy/webify.tools](https://github.com/webszy/webify.tools) 的本机检出、GitHub main、对外服务三者不同。全量验收基准限定为 [2191c71](https://github.com/webszy/webify.tools/tree/2191c7129efcb36549a18eb2ce913ccfdb37ba62)。除特别注明外，相对路径与行号指向该树，可直接在此链接下查阅。历史版输出另计。

| Item | Local | Remote | Difference | Status |
|---|---|---|---|---|
| 分支 | main，跟踪 origin/main | main（默认），唯一公开 heads 引用 | 分支同名，提交不同 | VERIFIED |
| Commit | `561fe5e564b9f36eb8a390cffc8c69b08fc97674` | `2191c7129efcb36549a18eb2ce913ccfdb37ba62` | 左 1，右 11 | MISMATCH |
| 提交时间（+08:00） | 12-10 09:40:34 | 12-14 08:12:32 | 共同祖先为 `4ee6cf1f1b5d5f1e6b28825015825e820ad0f04d` | VERIFIED |
| 暂存 / 受控未暂存 | 0 / 0 | 快照 1,395 文件 | 本地 HEAD 1,376 文件 | VERIFIED |
| 未跟踪 | 已有 `.openidea/` 中 1 个文件 | 无此目录 | 不读取其私有内容，不带入测试 | VERIFIED |
| 未发布到 GitHub 的主线提交 | `561fe5e` HEIC Story | 无等价 patch | `git cherry -v` 标为 + | VERIFIED |
| 其他开发分支 | 无，本地仅 1 个 worktree | `git ls-remote --heads origin` 仅 main | 未发现待合并功能分支 | VERIFIED |
| 待整合资料 | `stash@{0}`，另见第 5 节 | 无对应分支 | stash 不计入领先数 | VERIFIED |

**快照时间**　上表工作树与分叉数据记录的是开始状态。审计期间主工作区另行进入合并，三处未解决冲突详见第 32 节。该变动未带入验收副本。

**范围**　执行 `git fetch origin` 仅刷新引用。CodeGraph MCP 在本机工具清单中不可用，先查询仓库现有 CodeGraph CLI，再在忽略目录的 `git archive origin/main` 副本建立单独索引（737 个文件），避免用旧本地索引判断远端缺失的代码。未执行 pull、merge、rebase、stash 恢复、依赖升级、生产写入、发布或自动修复。旧版验证也采用独立导出。未将用户环境文件或登录浏览器复制进实验。

## 4. Recent Development Timeline

**VERIFIED**　以下为 GitHub main 最近 30 次提交（含合并，按 `git log` 顺序）。日期时间采用原记录 +08:00。摘要描述代码进入 Git 的时间，生产日期另见第 7、26 节。

| Commit | 北京时间 | Git 摘要 |
| --- | --- | --- |
| `2191c71` | 2026-12-14 08:12:32 | Report token usage in chat and ask before recording changelog entries |
| `ebb05dd` | 2026-12-14 08:05:50 | Use production deployment dates for changelog entries and correct the slimdeer release date |
| `0a4efc0` | 2026-12-13 13:16:11 | Define Agent Contract v1 and verify local image compression |
| `6bab411` | 2026-12-13 12:51:35 | Fix stale tool results and preserve valid outputs across locale changes |
| `f69b7a5` | 2026-12-13 00:33:20 | Add the localized Webify MCP introduction page and discovery metadata |
| `fed3182` | 2026-12-12 06:43:19 | Add the story behind Video Frame Extractor |
| `b18f020` | 2026-12-12 06:25:34 | Add the story behind Favicon Generator |
| `e1eaddb` | 2026-12-12 06:13:04 | Add the story behind Android TV Debloat |
| `77e8eb6` | 2026-12-12 06:00:18 | Rename pngdeer to slimdeer and add its Tool Story |
| `139a923` | 2026-12-12 05:38:17 | Add the story behind Local LLM Hardware Calculator |
| `1aae9a2` | 2026-12-11 21:02:03 | Add localized stories for Sensitive Text and File Redactor |
| `4ee6cf1` | 2026-12-09 23:34:31 | Make every Tool Story follow the same color theme |
| `40381c0` | 2026-12-09 23:14:00 | Match the app icon story layout to target-size compression |
| `18313b9` | 2026-12-09 21:55:25 | Add the story behind App Icon Alpha Remover |
| `63172ba` | 2026-12-06 14:19:47 | Add localized tool stories for Save Your Paper and target-size compression |
| `6e42c94` | 2026-12-05 17:03:06 | Add Compress Image to Target Size |
| `084982d` | 2026-11-21 12:45:19 | Record new tools in the changelog by UTC commit date |
| `d7a51c2` | 2026-11-21 12:33:36 | Simplify missing token usage display in the changelog |
| `34931ea` | 2026-11-21 12:26:20 | Record verified tool launches in the public changelog |
| `d9f2d92` | 2026-11-21 11:53:18 | Add PDF image conversion and palette extraction tools and update tool content |
| `dca5d2f` | 2026-11-21 11:41:57 | Remove three available tools from the homepage upcoming list |
| `bb2513d` | 2026-11-21 10:34:13 | fix: preserve image tool state across language changes |
| `281b8e8` | 2026-11-21 01:26:35 | Improve localized tool content and SEO |
| `98d7030` | 2026-11-20 20:18:28 | Merge branch 'codex/sprite-normal-map-generator' into main |
| `febedb4` | 2026-11-20 16:42:12 | feat: add sprite normal map generator |
| `a33ee8d` | 2026-11-20 16:25:57 | feat: add local face blur tool |
| `5401421` | 2026-11-20 14:08:30 | Merge remote-tracking branch 'origin/main' |
| `f8deeb4` | 2026-11-20 12:51:01 | docs: improve Compress Image guidance across locales |
| `f3859c4` | 2026-11-20 07:05:17 | fix: correct heading hierarchy and strengthen SEO checks |
| `05c5b66` | 2026-11-19 22:50:43 | feat: apply dark liquid glass to the Dockbar |

本地最近 30 条由本地独有的 `561fe5e`、上表 `4ee6cf1` 到 `05c5b66` 的 19 条，以及更早的以下 10 条组成。

| Commit | 北京时间 | Git 摘要 |
| --- | --- | --- |
| `678e1d2` | 2026-11-19 21:46:50 | feat: add paper-saving and Chinese homework print pages |
| `3ff19ca` | 2026-11-14 07:40:36 | feat: add Smart Print A4 layouts and local PDF export |
| `3447b54` | 2026-11-10 10:40:11 | fix: remove document metadata remover noindex fallback |
| `8067fbc` | 2026-11-09 18:22:50 | feat: add document metadata remover and black-and-white image tool |
| `2b9db9f` | 2026-11-06 17:27:07 | 新增llms.tx |
| `405499c` | 2026-11-06 16:47:28 | fix: vertically center tools dropdown items |
| `440ac6a` | 2026-11-06 16:13:05 | fix: align header navigation items vertically |
| `69aca97` | 2026-11-03 19:10:19 | Add Google AdSense account meta tag to the homepage |
| `579fcfa` | 2026-11-01 17:58:05 | Add local video trimmer with fixed ranges and section removal |
| `5fa16d7` | 2026-10-31 22:04:33 | Fix redactor clipboard race and add regression audit |

最后一个改动产品运行逻辑的提交是 `0a4efc0`（压缩页、组件和契约）。最新改动可见业务数据的是 `ebb05dd`（slimdeer 日期），最新仅改规范的是 `2191c71`（仅 AGENTS）。本机最后一个业务改动是 HEIC Story。`2191c71`、`ebb05dd`、`0a4efc0`、`6bab411`、`f69b7a5`、`77e8eb6` 和 `fed3182` 均在远端主线，均不在本地 HEAD 祖先中。

## 5. Local and Remote Git Alignment

**VERIFIED**　从共同祖先到本地分支改 10 文件，净增 138 行。`app/pages/image-tools/heic-to-jpg.vue` 加入 Story，五语目录、Changelog 翻译、两份登记数据、`public/llms-full.txt` 同步变化。远端独有 11 次提交涉及 113 文件，+8,703 / −476。按本地 HEAD → 远端 main 直接比较，114 文件，+8,696 / −607。两侧都有改动的 9 个文件是登记数据两份、五语目录、`app/i18n/changelog.ts` 与发现全文。文件重叠仅说明整合时需复核，审计没有模拟或实施合并。

另有 2026-11-20 保留的 `a396593` stash，包含 PDF 转换、压缩说明和发现校验等 24 个路径。逐路径比较 stash 工作树与未跟踪父树，现 main 均有同名文件。其中 10 个（PDF 页面、组件、处理器、语言源和专项脚本）与 `d9f2d92` 和当前 main 字节一致，其余 14 个有差异。无法断言每处旧编辑都已迁入。三个 stash 相关对象不计作三个未推送功能提交，未改动 stash。初始未见工作区内待提交的业务变更。**INFERRED**　建议保留本地分支及 stash，再由维护者决定 HEIC 内容如何合入，按最终登记规则核验日期，不应直接用任一侧生成文件覆盖另一侧。

## 6. Development Environment

| 层 | 实测环境（VERIFIED） |
|---|---|
| OS | macOS 27.2.1，26B131，Darwin arm64 |
| Node / pnpm | Node 24.18.0 满足 `^22.19.0 \|\| ^24.11.0 \|\| >=26.0.0`。全局启动器在沙箱回退 12.14.0，验收显式固定到项目声明的 pnpm 11.24.0 |
| 框架 | Nuxt 4.5.2，Nitro 2.13.4，Vue 3.5.40，Vite 8.3.1，TypeScript 6.0.3 |
| Worker 与数据库 | Wrangler 4.114.0，Drizzle ORM 0.45.2，Drizzle Kit 0.31.10 |
| 测试 | playwright-core 1.61.0，Google Chrome 159.0.8154.113，系统 FFmpeg 9.0.1、ffprobe、sips。另用 openpyxl 3.1.5、pypdf 6.21.4 生成独立合成对照样本 |
| 关键数据依赖 | SheetJS CE 0.20.3（锁定 tarball），pdf-lib 1.17.1，PDF.js 5.4.624，FFmpeg core 0.12.10，MediaPipe 0.10.21 |

- **VERIFIED**　`package.json` 和锁文件 v9 的 48 个直接依赖声明、两边 node_modules 中的包版本一致。全量解析锁文件有 1,314 个 package、1,323 个 snapshot。原工作区仅检查直接包，未在原目录重装或对传递文件逐字校验。隔离安装解析 1,055 包，11.8 秒成功。未观察到 peer 冲突警告。`pnpm-workspace.yaml` 的 Clerk patch 在 `pnpm-lock.yaml:7–8,7017` 锁定，安装后 `@clerk/nuxt/dist/module.js:43` 存在补丁所引入的 ready hook。
- **VERIFIED**　`postinstall` 完成 Nuxt prepare，复制 PDF.js 的 CMaps、字体、WASM、ICC 与 FFmpeg ESM。构建另复制 MediaPipe。锁文件 SHA-256 为 `5505657ea4db9e264c45bb935d90ad847fd78569819eb63273b359c029ab207e`，前后相同。
- **ENVIRONMENT_ISSUE**　初次安装受 DNS 沙箱限制，未改声明。切换到已授权的锁定安装后成功。嵌套 pnpm 和本地 D1 初次受缓存写入或监听权限限制，复跑结果见第 13 节。两项视觉参考脚本缺外置模板，见第 14 节。

## 7. Cloudflare Deployment Status

**DEPLOYMENT-CONFIRMED**　2026-12-26 只读查询时，`webify.tools` 的生产绑定已启用，指向 `webify-tools`。活动 Deployment `0fffef82-3ce6-4f5c-948e-9b0cb5ac15c6` 自 **2026-12-14 00:03:39 UTC（北京 08:03:39）** 起将 100% 流量分给 **Version #57** `9fcf4393-a501-4805-99e0-3b0d7b5b0bbe`。版本创建于前一秒。Wrangler 的 `deployments status` 与 `deployments list` 一致，单版本承流，公开首页返回 200，最近一次部署已生效。部署成功只证明切流成功。

**DEPLOYMENT-CONFIRMED + VERIFIED**　#57 的 tag 标识 `77e8eb6` 与 slimdeer 日期修订，message 包含完整 `77e8eb6721d76bc11fabd985e9dc05da035225c1`，明确修正 slimdeer Story 发布日期至 2026-12-13。原提交的 `app/data/changelog.ts:16–18` 为 12-12，线上已显示 12-13。故活动版本可定位为 **77e8eb6 基线加日期补丁**。注释未证明其余构建输入完全干净，缺少关联最终树的哈希与可复现构建证明，不能给整个站点标 `EXACT_MATCH`。与 GitHub main `2191c71` 的对齐等级为 **MISMATCH**，证据见第 8 节。

### 7.1 声明与生效项

| 检查项 | GitHub main 声明（CODE-CONFIRMED） | 生产证据 |
|---|---|---|
| Worker 与构建入口 | `wrangler.jsonc:3–12`，`webify-tools`，`.output/server/index.mjs`，`ASSETS` → `.output/public`，`nuxt.config.ts:43–47` 使用 cloudflare-module | 服务与 ASSETS 绑定已确认。打包前本地路径无法从活动版本反推 |
| 兼容性 | Wrangler 为 `2026-07-28`、`nodejs_compat`。Nuxt 的 `compatibilityDate` 在 `nuxt.config.ts:26` 为 2026-07-24 | 版本 script_runtime 与 Wrangler 一致 |
| D1 | `wrangler.jsonc:13–20` 中 DB → webify-db，迁移目录 drizzle | DB 绑定标识在内存中核对相等。只查迁移表，见第 22 节 |
| 路由 | `wrangler.jsonc:21–26` 设 custom_domain | Cloudflare [Domains API](https://developers.cloudflare.com/api/workers/domains/methods/list/) 返回 production、enabled、目标服务均匹配 |
| Observability | `wrangler.jsonc:27–33` 启用且 traces 采样 0.01 | 服务元数据 enabled，整体 head_sampling_rate 为 1，traces.enabled 为真且采样 0.01 |
| 配置 | `wrangler.jsonc:34–41` 为 production，站点与应用 URL 均指向 https://webify.tools，配置 GA，两个支付开关均关闭 | 版本 6 项已声明明文变量逐项比对相同。构建时服务端功能开关与 Secrets 无法据此完整还原 |

### 7.2 最近十次部署

来源为锁定的 Wrangler 4.114.0，使用 `whoami --json`、`deployments list`、`deployments status`、`versions list`、`versions view <活动版本>` 的只读结果。下表 UUID 缩写保留前八位，均来自 Wrangler 且均为 100% 单版本。十个最近版本均出现在这十条部署记录中，此窗口内没有仅上传未切流的版本。历史版本是否仍有其他发布计划为 UNKNOWN。

| 时间 UTC（2026） | Deployment | Version | 流量 | 注释中可核对的 Git 线索 |
|---|---|---|---:|---|
| 12-14 00:03:39 | `0fffef82` | #57 · `9fcf4393` | 100% | 77e8eb6 + 日期修正 |
| 12-13 05:23:18 | `d6e9681e` | #56 · `d16b3464` | 100% | 77e8eb6 |
| 12-11 23:28:58 | `a2475dc9` | #55 · `98ec5fb1` | 100% | 139a923 |
| 12-11 13:08:17 | `d5c8a18e` | #54 · `af74ef93` | 100% | UNKNOWN |
| 12-10 01:42:29 | `f1f14916` | #53 · `f168b7b5` | 100% | UNKNOWN |
| 12-09 15:35:27 | `2b75d235` | #52 · `592a7f46` | 100% | UNKNOWN |
| 12-09 15:19:02 | `4d130e7b` | #51 · `2601b4f5` | 100% | UNKNOWN |
| 12-09 14:01:02 | `3d3f9c0f` | #50 · `7da5e6a1` | 100% | UNKNOWN |
| 12-06 18:07:29 | `952334bd` | #49 · `f100cb9b` | 100% | UNKNOWN |
| 12-06 18:00:33 | `16211042` | #48 · `16b0b73b` | 100% | UNKNOWN |

**DEPLOYMENT-CONFIRMED**　#56 于北京时间 12 月 13 日 13:23:18 已指向 77e8eb6。#57 修正日期不意味着首次上线日在 12 月 14 日。缺 SHA 的部署不按时间推定 Commit。

## 8. Production and Source Alignment

**VERIFIED**　2026-12-26 通过 curl 串行读取生产公开资源，基准轮请求间隔至少 1.6 秒。未执行线上 JS、提交文件、访问工具计数接口或加载广告。对照组为 `2191c71` 的隔离 Nuxt 服务，预期 canonical origin 为 `https://webify.tools`。生产样本含 23 个成功 HTML 页面、6 个 MCP 地址、2 个历史入口、4 个发现资源及 1 个压缩页 JS。成功 HTML 的 Nuxt buildId 均为 `85d43009-f5eb-4a60-a893-0bd75cd911bf`，该 ID 本身不携带 Git SHA。

### 8.1 逐项判定

| 功能 | GitHub main 预期 | 生产实测及判定 |
|---|---|---|
| ready 工具 | `app/data/tools.ts` 共 44 个 | **FEATURE_MATCH**。首页 44/44 工具路径可找到，Sitemap 五种语言各含全部 44 条。只确认可发现性，未在线处理文件 |
| MCP 页面 | `app/config/locales.ts:12–13`、`app/pages/mcp.vue:15–30`。本地短路径与五个语言路径均 200，英文 canonical 为 `/en/mcp`，状态依次有 In development、开发中、開發中、開発中、En desarrollo | **MISMATCH**。六个地址均 404。以 `Accept: text/html` 再测两个英文地址仍为 404。生产无法看到开发中状态 |
| Footer | `app/components/site/Footer.vue:17` 增加 Webify MCP | **MISMATCH**。对照的 23 个成功 HTML 本地全部存在此入口，生产 0/23 |
| Agent Contract v1 | `app/agent/contract.ts:1` 与 `app/pages/image-tools/compress-image.vue:390–400`。本地 SSR 已含版本 1、工具 compress-image、状态 mounting、输入修订及执行 ID 初值 0 | **MISMATCH**。生产 SSR 及压缩页实际 JS 均无 data-agent-*，结合活动部署映射判断 v1 未上线。动态 outcome 与实际应用质量只在本地浏览器验证 |
| Result Validity | `6bab411` 引入结果有效性保护，当前 `compress-image.vue:65–67,350–353,461,546` 在处理函数和两个下载入口检查 | **MISMATCH**。线上压缩页仍有旧下载判断，详见下文。不能据此推断每个工具每种路径均已实测失效 |
| slimdeer | `77e8eb6`，`app/data/tools.ts:52` 与 `app/utils/legacy-document-redirects.ts:5–12,33–40` | **FEATURE_MATCH**。新页 200 且 H1 为 Compress Images with slimdeer，两条旧路径 301 到新址。样本中的 pngdeer 用于曾用名、上游项目历史及更名日志。内部 ID 和兼容路径保留旧名，不计作品牌错误 |
| Story | `e1eaddb` Android TV、`b18f020` Favicon、`fed3182` Video Frame，分别见 `app/pages/android-tv-debloat.vue:190`、`favicon-generator.vue:219`、`video-tools/video-frame-extractor.vue:355` | **PARTIAL_MATCH**。这三页本地有 tool-story 段，生产均无。线上两项敏感信息处理、LLM 计算器和 slimdeer Story 可见。本地分叉的 HEIC Story 在生产当前页与 main 均缺席 |
| Changelog | `ebb05dd` 改 slimdeer 日期，`app/data/changelog.ts:16–45` 及后续条目 | **PARTIAL_MATCH**。两端均显示 12 月 13 日的 slimdeer 更新。生产 23 项 / 168.51M / 10 天，main 27 项 / 188.68M / 11 天。差额对应上列三个 Story 和 `0a4efc0` 补录的 Save Your Paper 日志，其 Story 早已纳入生产发现资源。两端仍显示 commit date 旧口径。登记规范本身不属于页面发布特征 |
| 发现文件 | 应包含 MCP 入口和 295 个 canonical URL | **MISMATCH**。生产两个 llms 文本与 77e8eb6 相同，Sitemap 缺五条 MCP，两套产物各自内部 URL 一致 |

**线上旧结果风险**（VERIFIED 静态资源，INFERRED 用户影响）。在对照样本中，压缩页独有的 [DQEx_p4Y.js](https://webify.tools/_nuxt/DQEx_p4Y.js) 为 15,654 字节，三次读取 SHA‑256 均为 `b0a39304e6830687b7d0e33abdd5dbd16faebf4dfc7c379ffc29b8b0a01720fc`。包含 42 处 `pages.compress`，0 处 `data-agent-`。旧版 `mt` 判断质量是否变化并显示提示，质量 watcher 只同步输入框。两个下载按钮同调 `jt`，入口只判断结果和原文件是否存在，随后按大小选择旧 Blob 或原件。与 `77e8eb6:app/pages/image-tools/compress-image.vue:62,88,274–285,365,439` 对应。由此可判断调参后存在导出上次结果的风险。未在生产执行下载，无法报告线上错误交付次数。发布前应在隔离环境验证主按钮与预览按钮的下载事件和实际字节，再对正式构建验证是否包含修复。

### 8.2 HTTP 对照矩阵

路径均相对 [生产站点](https://webify.tools)。Canonical 中“自身”表示加上生产 origin 后与请求路径相同，重定向不自动跟随。H 表示 `text/html;charset=utf-8` 且未返回缓存指令，F 表示 H 加 `private, no-store, no-transform`，J 表示 `application/json` 加 `no-cache`，R 表示 `text/html` 的 301。X 与 T 分别为 UTF-8 XML 和 UTF-8 纯文本，缓存 `public, max-age=300`。L 为 `text/plain`，`public, max-age=0, must-revalidate`。S 为 `text/javascript`，`public, max-age=31536000, immutable`。L 与 S 均为 CF-Cache-Status HIT，其余未返回该头。全部样本均未返回 Age、Last-Modified。ETag 在表后给出。HTML 的对齐判断以 Title、H1、canonical 及列出的关键差异为准。

| URL | HTTP Status | Redirect | Canonical | Cache | Local Main Match |
|---|---:|---|---|---|---|
| `/` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/about` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/faq` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/privacy` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/terms` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/changelog` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，少 4 条 |
| `/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/en/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/zh-cn/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/zh-tw/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/es/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/ja/mcp` | 404 | — | — | J | MISMATCH，main 200 |
| `/en/image-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/document-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/text-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/privacy-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/developer-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/metadata-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/video-tools` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/image-tools/compress-image` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，缺合约和新版保护 |
| `/en/image-tools/compress-images-with-slimdeer` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，新品牌、Story 一致 |
| `/en/image-tools/compress-image-with-pngdeer` | 301 | /en/image-tools/compress-images-with-slimdeer | — | R | FEATURE_MATCH |
| `/compress-image-with-pngdeer` | 301 | /en/image-tools/compress-images-with-slimdeer | — | R | FEATURE_MATCH |
| `/en/video-tools/video-frame-extractor` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，缺 Story |
| `/en/image-tools/heic-to-jpg` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，两端无 Story |
| `/en/privacy-tools/document-metadata-remover` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/sitemap.xml` | 200 | — | — | X | MISMATCH，290 / 295 |
| `/robots.txt` | 200 | — | — | T | PARTIAL_MATCH，边缘增补 |
| `/llms.txt` | 200 | — | — | L | MISMATCH，见摘要 |
| `/llms-full.txt` | 200 | — | — | L | MISMATCH，见摘要 |
| `/en/privacy-tools/sensitive-text-redactor` | 200 | — | 自身 | F | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/privacy-tools/sensitive-file-redactor` | 200 | — | 自身 | F | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/local-llm-hardware-calculator` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚 |
| `/en/android-tv-debloat` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，缺 Story |
| `/en/favicon-generator` | 200 | — | 自身 | H | PARTIAL_MATCH，缺 MCP 页脚，缺 Story |
| `/_nuxt/DQEx_p4Y.js` | 200 | — | — | S | MISMATCH，旧下载逻辑 |

### 8.3 发现内容与边缘行为

**VERIFIED**　生产 Sitemap 的 290 个唯一 `loc` 对应 1,740 个 alternate 链接。main 为 295 和 1,770。集合相减只缺 `/{en,zh-cn,zh-tw,ja,es}/mcp`。按 `git show 77e8eb6:public/<文件>` 与 HTTP 解码后字节做 SHA‑256 比对，两个文件逐一相等。生产 `llms-full.txt` 的 290 个 canonical URL 与生产 Sitemap 对称差为 0，有 7 工具 × 5 语言的 Story，main 为 10 × 5。生产 `llms.txt` 比 main 少英文 MCP 入口。

| 资源 | 生产 / main 字节 | 生产 SHA‑256 | main SHA‑256 |
|---|---:|---|---|
| `/llms.txt` | 10,095 / 10,296 | `57405b2ac456e12ee75ba31eac6fd0c19576f598967ef27714b7df7d2fa9806f` | `37db166a21ebe1bec48b61d40dc0c2d706c0d41f629cd4b2f19a05d1e535c350` |
| `/llms-full.txt` | 941,014 / 984,849 | `906ffc6016a3d642962baf23ada0e42f7c019e54190bc75581dd91842bebcedb` | `88feff0af79e30b0c36041fda4e6e5c2dcae7a1fd45399972594ae2214f23bb0` |

ETag 分别为 `llms.txt` 的 `W/"780955ac685adea97ba7e46f1ce5b1fa"`、`llms-full.txt` 的 `W/"1a94113bfea4ff386ab372127de7840c"` 和压缩页 JS 的 `W/"71f4918f27b863cf0f960408a042487c"`。

**VERIFIED**　生产 `robots.txt` 为 2,742 字节，本地 66 字节。生产保留正确的 Sitemap 行，额外包含 Cloudflare Managed Content、`search=yes,ai-train=no,use=reference` 以及对 GPTBot、ClaudeBot、Google-Extended 等具名爬虫的 Disallow。站点可发现性与特定爬虫是否获准抓取是两个问题，需由产品确认这套策略是否符合预期。使用 HTML 请求头复核首页和压缩页时未看到 `data-cf-beacon` 或对应外部脚本。隐私页提到域名不证明脚本已加载。**UNKNOWN**　其他地区、客户端条件下是否有 Beacon 注入，完整 Cache Rules 与实际终端请求，均无法通过上述只读样本确认。

## 9. Complete Tool Inventory

**VERIFIED**　从 `2191c71` 导入 `app/data/tools.ts:27–81`，按原顺序逐一比对页面文件、五份语言目录及 Sitemap 函数输出。44 个 ID、44 个 URL，均无重复。ready、indexable、localOnly 各 44，coming、uiPreview 均为 0。这里的 44 是正式入口数，单个入口支持的格式和操作仍需看实测结果。

| 首页分组 | 历史 | 当前 | 变化 | category 对应的独立分类页 |
|---|---:|---:|---:|---|
| Image | 17 | 17 | 0 | image-tools 17 |
| Document | 10 | 10 | 0 | document-tools 10 |
| Video | 7 | 7 | 0 | video-tools 7 |
| Privacy | 5 | 5 | 0 | privacy-tools 5 |
| Others | 5 | 5 | 0 | metadata-tools 1、developer-tools 2、text-tools 2 |
| 合计 | 44 | 44 | 0 | 另有 popular-tools 精选 4 项，重复展示不重计 |

- **VERIFIED**　`app/config/locales.ts:1–7` 的 en、zh-cn、zh-tw、ja、es 每种均有 44/44 份名称、描述、关键词、详情、SEO 标题及描述，合计 220 组。全部出现在 `server/utils/sitemap.ts:5–12` 与 `app/utils/public-paths.ts:6–17` 生成的 295 条唯一路径中，余下 75 条由 8 个分类和 7 个内容入口各乘 5 得出。逐语言 GET 本地首页和 8 个分类页共 45 份 SSR，按 `main .tool-card[href]` 去重后，各页链接集合均与注册表预期完全相同。
- **VERIFIED**　`app/pages/` 共 62 个 Vue 文件，44 个工具均有页面，另有 8 个分类、7 个可索引内容页、1 个 noindex 退款占位页和 2 个旧地址转向页。未发现绕开注册表的独立正式工具。相较共同祖先 `4ee6cf1`，注册表仅改动 slimdeer 的 URL。旧 ID 保留，旧地址由 `app/utils/legacy-document-redirects.ts:5–12,33–46` 处理。
- **CODE-CONFIRMED**　`useLocalizedTools` 在 `app/composables/useLocalizedTools.ts:16–31` 合并注册表、当前语言文案与英文关键词。首页按 `homeCategory` 分组，分类页按 `category` 或精选标记筛选，见 `app/pages/index.vue:19–32`、`app/components/tools/CategoryPage.vue:8–12`。搜索按钮打开 Dock，其筛选使用相同的 `searchText`，最近使用和快捷入口回查注册 URL，见 `app/components/home/Search.vue:23`、`Dockbar.vue:18–21,59–90,362–370`。卡片和 Dock 都经 `canOpenTool` 判断。首页另列 JSON、Base64 两个 WIP，CSS、UUID 两个 Soon，均无可操作链接，见 `app/data/home-upcoming.js:6–11`、`app/components/home/Upcoming.vue:21–29`。未发现这四项对应的完整独立页面。
- **CODE-CONFIRMED**　仅 `compress-image` 在页面根工作区接入 Agent Contract v1，见 `app/pages/image-tools/compress-image.vue:388–401`。三张打印页面共用 `app/components/smart-print/SmartPrintPage.vue:8–11,31–36`，两张音量页面共用 `useVideoLoudness`，分别面向不同入口和任务。Android TV 仅在本地生成命令与脚本，未在设备上运行。LLM 硬件工具提供估算，未加载模型做真机性能验证。依据为 `app/processing/android-tv-debloat/adb.ts:45–94` 及 `app/processing/local-llm-hardware/engine.ts:126–252`。
- **CODE-CONFIRMED**　存在文件大小单位混用。Markdown、文件字数统计、视频静音和音量调节使用 `1024²` 字节单位，见 `app/processing/markdown-to-html/input.ts:2–3`、`file-text/extract.ts:28`、`video-mute/limits.ts:2–3` 及 `app/composables/useVideoLoudness.ts:149`。对应 `app/i18n/markdown-to-html.ts:15`、`en.ts:655,700`、`video-loudness.ts:75,105` 标成 MB，同限额的 Video Trimmer 标成 MiB。建议统一按实际阈值表述。Document Metadata 的格式限制及实测差异见第 16 节。

**验证深度**　页面可访问指本地 SSR 和挂载通过。主流程 5/5 指五语各有一个或多个预定场景完成。读回数仅取第 17 节脚本记录的文件，不表示所有专项的总下载数。完整功能验证还需要每种输入、错误恢复、设备和环境的完整覆盖，本报告没有把任何工具标为穷尽验证。表中失败指特定条件，不否定同一工具的成功样本。

**如何查表**　Category 取 `category` 去掉 `-tools`，Route 省略语言前缀，5 指上述五语。Local Only 是注册声明。Test Coverage 列给出专项文件和代表性检查点，末列记录本轮结果。表中 `R数字` 表示 `scripts/mcp-poc/result-validity.e2e.mjs` 对应行，`C82` 表示 `scripts/mcp-poc/compress-image.e2e.mjs:82`。其余 `U/名称` 代表 `app/processing/名称/*.test.ts`，`E/名称` 代表 `scripts/名称.e2e.mjs`，单独的 .mjs 文件位于 scripts 下。通用覆盖另含 `scripts/mcp-poc/locale-continuity.e2e.mjs`、`scripts/tool-content.e2e.mjs` 与 `app/i18n/catalog.test.ts`。同一共享实现的单测只计一次，专项脚本是否跑完见第 12–15、17、19 节。

| Tool ID | Name | Category | Route | Status | Languages | Local Only | Story | Agent Contract | Test Coverage | 本轮验证 |
|---|---|---|---|---|---:|---|---|---|---|---|
| `smart-print` | Print Multiple Images on One Page | document | `/print-multiple-images-on-one-page` | ready | 5 | 是 | 无 | — | R523 图片重排与 PDF<br>U/smart-print、E/smart-print、E/smart-print-pdf、smart-print-state.test.mjs | 主流程 5/5，读回 10 份 |
| `save-your-paper` | Save Paper When Printing Images | document | `/save-your-paper` | ready | 5 | 是 | 有 | — | R524 图片重排与 PDF<br>U/smart-print、E/smart-print、E/smart-print-pdf、smart-print-state.test.mjs | 主流程 5/5，读回 10 份 |
| `chinese-homework-printer` | Print Chinese Homework Photos | document | `/chinese-homework-printer` | ready | 5 | 是 | 无 | — | R525 图片重排与 PDF<br>U/smart-print、E/smart-print、E/smart-print-pdf、smart-print-state.test.mjs | 主流程 5/5，读回 10 份 |
| `video-trimmer` | Video Trimmer | video | `/video-trimmer` | ready | 5 | 是 | 无 | — | R490 片段时长<br>U/video-trimmer、E/video-trimmer | 主流程 5/5，读回 10 份 |
| `sensitive-text-redactor` | Sensitive Text Redactor | privacy | `/privacy-tools/sensitive-text-redactor` | ready | 5 | 是 | 有 | — | R413 规则变更与复制<br>U/redaction、E/sensitive-redactors、E/sensitive-redactor-interactions、E/sensitive-redactor-release、E/sensitive-redactor-offline | 主流程 5/5，非文件断言 |
| `sensitive-file-redactor` | Sensitive File Redactor | privacy | `/privacy-tools/sensitive-file-redactor` | ready | 5 | 是 | 有 | — | R573 结构化替换与确认<br>U/redaction、E/sensitive-redactors、E/sensitive-redactor-interactions、E/sensitive-redactor-release、E/sensitive-redactor-offline、sensitive-redactor-format-audit.mjs | 主流程 5/5，读回 15 份，禁 HTTP 缓存时离线失败 |
| `document-metadata-remover` | Document Metadata Remover | privacy | `/privacy-tools/document-metadata-remover` | ready | 5 | 是 | 无 | — | R318 PDF 替换与清理<br>U/document-metadata、E/document-metadata | 主流程 5/5，读回 10 份（PDF），XLSX 失败、加密提示错误 |
| `exif-viewer` | EXIF Viewer | metadata | `/metadata-tools/exif-viewer` | ready | 5 | 是 | 无 | — | R295 图像替换与尺寸<br>U/exif-viewer、exif-viewer.test.mjs | 主流程 5/5，非文件断言 |
| `video-frame-extractor` | Video Frame Extractor | video | `/video-tools/video-frame-extractor` | ready | 5 | 是 | 有 | — | R508 单帧与 ZIP<br>U/video-frame-extractor、U/video-frames、E/visual-tools-regression | 主流程 5/5，读回 15 份 |
| `screenshot-redactor` | Screenshot Redactor | privacy | `/privacy-tools/screenshot-redactor` | ready | 5 | 是 | 无 | — | R438 二次标注与导出<br>U/screenshot-redactor | 主流程 5/5，读回 10 份 |
| `compress-image` | Compress Image | image | `/image-tools/compress-image` | ready | 5 | 是 | 无 | v1 | C82 质量、预览与下载<br>E/visual-tools-regression、image-transform-output.test.mjs | 主流程及契约 16+20 通过，生产旧版 P0 |
| `compress-image-to-target-size` | Compress Image to Target Size | image | `/image-tools/compress-image-to-target-size` | ready | 5 | 是 | 有 | — | R526 目标大小变更<br>U/target-size、E/compress-image-to-target-size | 主流程 5/5，读回 10 份 |
| `remove-metadata` | Remove Metadata | privacy | `/privacy-tools/remove-metadata` | ready | 5 | 是 | 无 | — | R277 重选与 JPEG<br>U/image-transform | 主流程 5/5，读回 10 份 |
| `resize-image` | Resize Image | image | `/image-tools/resize-image` | ready | 5 | 是 | 无 | — | R674 尺寸变更<br>U/image-transform | 主流程 5/5，读回 10 份 |
| `convert-image` | Image Converter | image | `/image-tools/convert-image` | ready | 5 | 是 | 无 | — | R661 WebP 转 PNG<br>image-transform-output.test.mjs | 主流程 5/5，读回 10 份 |
| `qr-generator` | QR Generator | image | `/qr-generator` | ready | 5 | 是 | 无 | — | R378 文本变更与下载<br>E/qr-generator | 主流程 5/5，读回 10 份 |
| `local-llm-hardware-calculator` | Local LLM Hardware Calculator | developer | `/local-llm-hardware-calculator` | ready | 5 | 是 | 有 | — | R456 模型过滤与复制<br>U/local-llm-hardware、E/local-llm-hardware | 主流程 5/5，非文件断言 |
| `android-tv-debloat` | Android TV Debloat | developer | `/android-tv-debloat` | ready | 5 | 是 | 有 | — | R468 包清单替换与脚本<br>U/android-tv-debloat、E/android-tv-debloat | 主流程 5/5，读回 10 份 |
| `face-blur` | Face Blur Tool | image | `/image-tools/face-blur` | ready | 5 | 是 | 无 | — | R556 手选区域与遮挡像素<br>E/face-blur | 主流程 5/5，读回 10 份 |
| `palette-extractor` | Palette Extractor | image | `/image-tools/palette-extractor` | ready | 5 | 是 | 无 | — | R617 颜色数量与复制<br>E/palette-extractor | 主流程 5/5，非文件断言 |
| `make-picture-black-and-white` | Make Picture Black and White | image | `/make-picture-black-and-white` | ready | 5 | 是 | 无 | — | R387 PNG 与 JPEG<br>U/black-and-white、E/black-and-white | 主流程 5/5，读回 10 份 |
| `sprite-normal-map-generator` | Sprite Normal Map Generator | image | `/image-tools/sprite-normal-map-generator` | ready | 5 | 是 | 无 | — | R597 帧宽变更与 JSON<br>U/sprite-normal-map | 主流程 5/5，读回 10 份 |
| `crop-image` | Crop Image | image | `/image-tools/crop-image` | ready | 5 | 是 | 无 | — | R544 裁剪比例与尺寸<br>U/image-crop | 主流程 5/5，读回 10 份 |
| `heic-to-jpg` | HEIC to JPG | image | `/image-tools/heic-to-jpg` | ready | 5 | 是 | 无 | — | R278 HEIC 转 JPEG<br>image-transform-output.test.mjs | 主流程 5/5，读回 10 份 |
| `compress-image-with-pngdeer` | Compress Images with slimdeer | image | `/image-tools/compress-images-with-slimdeer` | ready | 5 | 是 | 有 | — | R280 重选与 PNG<br>U/pngdeer、E/pngdeer、pngdeer-wasm.test.mjs | 主流程 5/5，读回 10 份 |
| `png-optimizer` | PNG Optimizer | image | `/image-tools/png-optimizer` | ready | 5 | 是 | 无 | — | R279 重选与 PNG<br>file-image-components.test.mjs | 主流程 5/5，读回 10 份 |
| `app-icon-alpha-remover` | App Icon Alpha Remover | image | `/image-tools/app-icon-alpha-remover` | ready | 5 | 是 | 有 | — | R396 背景合成与下载<br>U/png、E/app-icon-alpha-remover、png-composite.browser.test.mjs | 主流程 5/5，读回 10 份 |
| `favicon-generator` | Favicon Generator | image | `/favicon-generator` | ready | 5 | 是 | 有 | — | R710 边距变更与图标<br>E/favicon-generator | 主流程 5/5，读回 10 份 |
| `svg-optimizer` | SVG Optimizer | image | `/image-tools/svg-optimizer` | ready | 5 | 是 | 无 | — | R700 注释开关与导出<br>U/svg、E/svg-optimizer | 主流程 5/5，读回 10 份 |
| `svg-animation-presets` | SVG Animation Presets | image | `/image-tools/svg-animation-presets` | ready | 5 | 是 | 无 | — | R403 预设变更与 SVG<br>E/svg-animation | 主流程 5/5，读回 10 份，专项需等清单 |
| `merge-pdf` | Merge PDF | document | `/document-tools/merge-pdf` | ready | 5 | 是 | 无 | — | R357 页序重排<br>U/pdf、E/visual-tools-regression | 主流程 5/5，读回 10 份 |
| `split-pdf` | Split PDF | document | `/document-tools/split-pdf` | ready | 5 | 是 | 无 | — | R367 页码范围变更<br>U/pdf、U/split-pdf | 主流程 5/5，读回 10 份 |
| `pdf-to-image` | PDF to Image | document | `/document-tools/pdf-to-image` | ready | 5 | 是 | 无 | — | R343 页图输出<br>E/pdf-image | 主流程 5/5，读回 10 份 |
| `image-to-pdf` | Image to PDF | document | `/document-tools/image-to-pdf` | ready | 5 | 是 | 无 | — | R332 图片顺序与 PDF<br>E/pdf-image | 主流程 5/5，读回 10 份 |
| `document-viewer` | Document Viewer | document | `/document-tools/document-viewer` | ready | 5 | 是 | 无 | — | R310 替换 TXT 预览<br>U/document-viewer | 主流程 5/5，非文件断言，预热后通过 |
| `markdown-to-html` | Markdown to HTML | document | `/document-tools/markdown-to-html` | ready | 5 | 是 | 无 | — | R688 编辑与 HTML<br>U/markdown-to-html、E/markdown-to-html | 主流程 5/5，读回 10 份 |
| `document-field-extractor` | Document Field Extractor | document | `/document-tools/document-field-extractor` | ready | 5 | 是 | 无 | — | R720 字段变更与 JSON<br>U/document-field-extractor、E/document-field-extractor | 主流程 5/5，读回 10 份 |
| `word-counter` | Free Online Word Counter | text | `/text-tools/word-counter` | ready | 5 | 是 | 无 | — | R644 长文本防抖<br>U/text-stats、E/visual-tools-regression | 主流程 5/5，非文件断言 |
| `file-text-count` | File Word Counter | text | `/text-tools/file-text-count` | ready | 5 | 是 | 无 | — | R303 TXT 替换与计数<br>U/file-text | 主流程 5/5，非文件断言 |
| `video-thumbnail` | Video Thumbnail Generator | video | `/video-tools/video-thumbnail` | ready | 5 | 是 | 无 | — | R488 格式与比例<br>U/video-thumbnail、E/video-tools-review | 主流程 5/5，读回 20 份 |
| `video-contact-sheet` | Video Contact Sheet Generator | video | `/video-tools/video-contact-sheet` | ready | 5 | 是 | 无 | — | R489 帧列数与格式<br>U/video-contact-sheet、U/video-frames、E/contact-sheet、E/video-tools-review | 主流程 5/5，读回 15 份 |
| `video-mute` | Remove Audio from Video | video | `/video-tools/video-mute` | ready | 5 | 是 | 无 | — | R281 换源与音轨检查<br>U/video-mute、E/video-mute、E/video-tools-review | 主流程 5/5，读回 10 份，专项用本地 canonical |
| `increase-video-volume` | Increase Video Volume Online | video | `/video-tools/increase-video-volume` | ready | 5 | 是 | 无 | — | R486 目标响度变更<br>U/video-loudness、E/video-loudness、E/video-loudness-discovery | 主流程 5/5，读回 10 份，离线失败 |
| `decrease-video-volume` | Decrease Video Volume Online | video | `/video-tools/decrease-video-volume` | ready | 5 | 是 | 无 | — | R487 目标响度变更<br>U/video-loudness、E/video-loudness、E/video-loudness-discovery | 主流程 5/5，读回 10 份，离线失败 |

另有 `app/utils/print-layout/*.test.ts`、`app/utils/smart-print-{display,quality}.test.ts` 覆盖打印排版，`app/utils/contact-sheet-layout.test.ts` 覆盖联系表，`app/data/{word-counter,file-text-count}-content.test.ts` 覆盖统计工具文案。PNG 的通道与合成测试主要对应 App Icon Alpha Remover。PNG Optimizer 的重选、格式和尺寸检查不能单独证明像素级无损。

## 10. Tool Story Coverage

**VERIFIED**　远端 10 个工具有 Story，34 个暂无，表 9 的 Story 列逐项标明。读取五个语言目录并调用 `resolveToolStory`，10 个工具均有五份不同的本地化段落。逐页读取本地 dev SSR，50/50 组标题、段落、引用地址与语言数据吻合，Story 均位于首个输入或操作区之后，紧邻后方的说明或事实区。段落数按每种语言计算。下表中文件行号为 `app/i18n/` 下英文内容入口及对应页面组件插入行，打印页使用共享组件。

| Tool | Story Available | Languages | External Reference | 内容来源与插入行 | Issues |
|---|---|---|---|---|---|
| Save Paper When Printing Images | 有，5 段 | 5/5 | [X 原文](https://x.com/WalterAIBuilder/status/2125603432929329562) | print-tools.ts:36 · SmartPrintPage.vue:115 | HTTP 200，仅返回 X 页面外壳，原帖可见性 UNKNOWN |
| Sensitive Text Redactor | 有，5 段 | 5/5 | — | sensitive-redactor.ts:7 · sensitive-text-redactor.vue:63 | 未发现明显内容错配 |
| Sensitive File Redactor | 有，5 段 | 5/5 | — | sensitive-redactor.ts:64 · sensitive-file-redactor.vue:92 | 未发现明显内容错配 |
| Video Frame Extractor | 有，5 段 | 5/5 | — | en.ts:408 · video-frame-extractor.vue:355 | 未发现明显内容错配 |
| Compress Image to Target Size | 有，3 段 | 5/5 | — | target-size.ts:16 · compress-image-to-target-size.vue:503 | 未发现明显内容错配 |
| Local LLM Hardware Calculator | 有，7 段 | 5/5 | — | local-llm-hardware.ts:12 · local-llm-hardware-calculator.vue:328 | 未发现明显内容错配 |
| Android TV Debloat | 有，6 段 | 5/5 | — | android-tv-debloat.ts:5 · android-tv-debloat.vue:190 | 未发现明显内容错配 |
| Compress Images with slimdeer | 有，5 段 | 5/5 | [heydeer/slimdeer](https://github.com/heydeer/slimdeer) | pngdeer.ts:19 · compress-images-with-slimdeer.vue:221 | HTTP 200，仓库标题与项目匹配 |
| App Icon Alpha Remover | 有，3 段 | 5/5 | — | en.ts:556 · app-icon-alpha-remover.vue:607 | 未发现明显内容错配 |
| Favicon Generator | 有，5 段 | 5/5 | — | favicon-generator.ts:11 · favicon-generator.vue:219 | 未发现明显内容错配 |

**CODE-CONFIRMED**　`app/utils/tool-story.ts:13–25` 过滤空段落并校验 HTTPS 来源，`app/components/tools/ToolStory.vue:15–32,37–53,68–72` 在有正文时渲染 H2、纯文本段落和可选署名，外链带 `noopener noreferrer`。正常文档流会拉长页面，正文限宽 72ch、长串可换行，未引入浮层。是否有横向溢出按第 15 节实测判定。8 篇为 5–7 段，两篇为 3 段。`docs/TOOL_PAGE_COMPONENT_SPEC.md:175–183` 中 2–4 段是建议，未要求每个工具补齐。发布动机等私人经历未作外部事实认证。

**VERIFIED**　`public/llms-full.txt` 有 50 处 Story 标识、5 条 slimdeer 项目引用。`scripts/lib/llms.mjs:210–217,464` 仅把带 attribution 的上游来源链接写入全文，Save Your Paper 的 X 链接保留在网页。外部核验仅匿名 GET 两个引用，不加载脚本或登录。**本地独有差异**　`561fe5e` 新增 HEIC to JPG 五语 Story、页面插入及记录，远端没有该项。两边 Story 不可直接相加，合并决策应保留本地贡献并按最终源数据重新生成发现文件。

## 11. Build and Bundle Analysis

**VERIFIED**　以 `NUXT_PUBLIC_SITE_URL=https://webify.tools`、GA 禁用、业务 API 关闭构建。仅执行等价的独立 dry-run，避免重复构建和任何真实发布。下面的耗时包含 pnpm 启动时间。运行环境默认代码与第 7 节所述生产变量有区别，此处不以哈希推定整站一致。

| 检查 | 秒 | 状态 | 结果 |
|---|---:|---|---|
| `pnpm lint` | 8.94 | PASS | ESLint 无报错 |
| `pnpm typecheck` | 13.73 | PASS | Nuxt 类型检查通过 |
| `pnpm build` | 45.00 | PASS | Vite 客户端 12.453 秒，SSR 11.944 秒，Nitro 成功输出 cloudflare-module |
| `pnpm db:check` | 1.11 | PASS | Drizzle 元数据结构通过，迁移实跑见第 22 节 |
| `pnpm exec wrangler deploy --dry-run --outdir ../dry` | 4.64 | PASS | 明确退出 dry-run，Total Upload 10,241.35 KiB，gzip 2,244.73 KiB，识别 DB 与 ASSETS |

**VERIFIED**　Nitro 日志估算为 9.49 MB / 2.73 MB gzip。入口 `.output/server/index.mjs` 只有 252 B，实际导入 Nitro 分块。发布预算采用 Wrangler 重新打包后的体积，二者格式和压缩过程不同。静态目录按常规文件逐个计数，513 个文件、49,455,236 B（47.16 MiB）。Wrangler 扫描日志为 535 个条目，包含目录的计数不作资产文件数使用。226 个 JS/MJS 合计 12,160,849 B。文件名含 worker 的 JS/MJS 17 个，另有两个离线 SW。9 个 WASM（含压缩核心）解包后魔数均正确。PDF.js 197 文件、2,884,152 B，MediaPipe 7 文件、19,581,388 B。FFmpeg 原始 32,232,419 B，gzip 10,287,551 B。未看到超出复制脚本 25 MiB 单文件限制的资产。

**CODE-CONFIRMED + VERIFIED**　Vite 报 minified chunk 超 500 kB 和两条插件耗时告警，客户端及 SSR 插件回调的重叠计时分别为 95%、97%。启动 dev 另有 devtools 钩子警告。`_nuxt/BFtXc1tl.js` 含大量工具和站点文案。两个 spreadsheet 分块都含 SheetJS 0.20.3 标记，`pdf-B5q5vSyV.js`、`COPHLTe8.js`、`es-_DE44s8n.js` 均含 pdf-lib 与 PDFDocument，实现有重叠。文件 SHA-256 对照只有模型与 MediaPipe 的 LICENSE 重复（12,331 B）。库可能因不同 Worker 边界分别打包，无法据此认定首页重复下载。建议以浏览器发起链和按工具传输量决定优化优先级。

公开文件清单未发现 .test、.spec、E2E、PoC fixture、源码 map 或审计报告。客户端脚本扫描未检出 `node:fs`、`node:child_process`、Drizzle、迁移表、服务端凭据配置名及压缩 PoC 标记。仅是构建产物与字符串检查，对转码后的任意数据无绝对保证。Worker 包仍含非启用业务表定义，见第 22 节。

### 最大 15 个 JS / MJS

| 文件（相对 .output/public） | 原始 B | gzip B（本地 level 6） |
|---|---|---|
| `_nuxt/heic-decode-CQgfkaE0.js` | 2,042,343 | 716,890 |
| `_nuxt/pdf.worker.min.wgc6bjNh.mjs` | 1,078,612 | 297,527 |
| `_nuxt/BFtXc1tl.js` | 835,791 | 269,468 |
| `_nuxt/svg-optimize.worker-DzYBlku0.js` | 566,695 | 160,758 |
| `_nuxt/spreadsheet-D8npBHYo.js` | 494,796 | 158,565 |
| `pdfjs/wasm/openjpeg_nowasm_fallback.js` | 451,777 | 117,260 |
| `_nuxt/pdf-B5q5vSyV.js` | 430,111 | 178,191 |
| `_nuxt/COPHLTe8.js` | 428,199 | 177,695 |
| `_nuxt/es-_DE44s8n.js` | 422,282 | 175,721 |
| `_nuxt/DCjanCL-.js` | 398,130 | 116,370 |
| `_nuxt/spreadsheet-BcrlwPMl.js` | 368,448 | 122,356 |
| `_nuxt/B-b_Zznb.js` | 298,591 | 86,712 |
| `wasm/mediapipe/0.10.21/vision_wasm_internal.js` | 204,284 | 49,783 |
| `wasm/mediapipe/0.10.21/vision_wasm_nosimd_internal.js` | 204,137 | 49,738 |
| `_nuxt/BUlAGyz4.js` | 203,175 | 57,021 |

### 最大 15 个静态资源（含 JS）

| 文件（相对 .output/public） | 原始 B | gzip B（本地 level 6） |
|---|---|---|
| `ffmpeg/0.12.10/ffmpeg-core.wasm.gz` | 10,287,551 | 10,245,293 |
| `wasm/mediapipe/0.10.21/vision_wasm_internal.wasm` | 9,574,032 | 2,913,102 |
| `wasm/mediapipe/0.10.21/vision_wasm_nosimd_internal.wasm` | 9,448,638 | 2,907,768 |
| `_nuxt/heic-decode-CQgfkaE0.js` | 2,042,343 | 716,890 |
| `vendor/pngdeer/e7446d6e/pngdeer_wasm_bg.wasm` | 1,973,072 | 613,579 |
| `_nuxt/pdf.worker.min.wgc6bjNh.mjs` | 1,078,612 | 297,527 |
| `llms-full.txt` | 984,849 | 270,119 |
| `_nuxt/BFtXc1tl.js` | 835,791 | 269,468 |
| `_nuxt/svg-optimize.worker-DzYBlku0.js` | 566,695 | 160,758 |
| `_nuxt/spreadsheet-D8npBHYo.js` | 494,796 | 158,565 |
| `logo.png` | 477,516 | 476,833 |
| `pdfjs/wasm/openjpeg_nowasm_fallback.js` | 451,777 | 117,260 |
| `wasm/sprite-normals/d14b067/spritefusion_sprite_normals_bg.wasm` | 436,851 | 168,683 |
| `_nuxt/pdf-B5q5vSyV.js` | 430,111 | 178,191 |
| `_nuxt/COPHLTe8.js` | 428,199 | 177,695 |

## 12. Full Test Inventory

**VERIFIED**　以 `git ls-tree -r 2191c71` 递归枚举，`package.json` 共 66 条命令，40 个 `test:*` 均有执行记录，其中 Node / 组件 28 个，`test:*:browser` 11 个，另有 `test:agent-contract`。85 个 `*.test.ts`、12 个 `*.test.mjs`、0 个 `*.spec.ts`、37 个 `*.e2e.mjs`。97 个 test 文件有 1 个为 PNG Chrome 测试，另外 96 个走 Node。37 个 E2E 中，32 个在 scripts 根目录实际列入本轮计划，3 个在 mcp-poc，另 2 个依赖缺失。另行核对了独立验收脚本和 19 个未注册单测文件。没有用脚本数量推算测试用例数。

### 12.1 统计单位与覆盖映射

| 口径 | 计划 | 实际 | PASS | FAIL | SKIPPED | BLOCKED |
| --- | --- | --- | --- | --- | --- | --- |
| Node / 组件 | 47 | 47 | 46 | 1 | 0 | 0 |
| 独立格式审计 | 1 | 1 | 1 | 0 | 0 | 0 |
| 发现文件及 SSR 三项 | 3 | 3 | 3 | 0 | 0 | 0 |
| 浏览器、发现辅助与视频诊断，含 MCP | 48 | 46 | 43 | 3 | 0 | 2 |
| 合计 | 99 | 97 | 93 | 4 | 0 | 2 |

- **套件**按测试入口及有额外用例的参数组合计。打印两种套件各增加另外两条产品路由，离线脱敏增加文本起点，剪辑诊断增加 WebM，视频剪辑增加 `--stability-only`。调试、换服务、预热、同一入口等价调用和环境复跑不新增覆盖。合并上述 7 个额外参数组后，共 90 种实际执行入口，另有 2 个阻塞入口。`--focused`、`--locales-only` 等仅缩小覆盖的选项不另加。脚本中断后没有走到的断言不计 PASS，见第 14 节。
- **独立测试**以 Node 测试报告的 tests 计数为准，含框架上报的父测试，按同文件同参数去重。其余非 TAP 脚本各自统计场景、下载和矩阵，不把一个页面、同一工具多种语言、多个断言或一张截图各算成新的独立单测。`check:seo` 的 303 与 `check:geo` 的 295 有交集，不相加。工程命令、线上 HTTP、手写对照、D1 探针和版本对照单列。
- 环境简写为 N（Node 24.18.0），D（Nuxt dev），W（本地构建 Worker），C（隔离 Google Chrome）。`$D` = `http://127.0.0.1:43138`，`$W` = `http://127.0.0.1:8787`。`$O` 是每个套件单独的空输出目录。`$S` 是预期 canonical `https://webify.tools`，仅作比较。命令中的 `N` 展开为 `node --experimental-transform-types --import ./scripts/alias-register.mjs`。第 13、14 节逐套件展开文件或命令、工具、场景和结果。

| Test Suite | Command | Related Tools | Environment | Coverage | Duplicate Coverage |
|---|---|---|---|---|---|
| 28 组已注册 Node | `pnpm test:<第 13 节名称>` | 通用、前端组件、文件、后端、发现 | N，本地 D1 | 77 个独立文件 | PNG、SVG、Viewer Security 重叠，减 124 |
| 19 个未注册文件 | `N --test <相对路径>` | 图片、拼版、视频、slimdeer | N | 逐文件运行 | 文件与上组无交集 |
| 格式审计 | `N scripts/sensitive-redactor-format-audit.mjs $O` | 敏感文件脱敏 | N | 9 格式、18 组合 | 与单测输入有重叠，独立审计 |
| 注册浏览器 | 见第 14 节各 pnpm 命令 | 11 个入口 | C + W 或 D，PNG 独立 | 真实交互、下载或图像合成 | 调试时同入口重复只计一次 |
| 独立 E2E、发现与诊断 | 第 14 节 `N scripts/<名称>.e2e.mjs` 等 | 跨工具、离线、视频、视觉 | C + W / D 或本机 HTTP | 主路径及参数变体 | 共享页面用不同路由，不合计内部断言 |
| Result Validity | `N scripts/mcp-poc/result-validity.e2e.mjs --matrix` | 43 项 | C + D | 结果、导出、语言 | 与专项重叠，不并入 Node 计数 |
| Locale Continuity | `N scripts/mcp-poc/locale-continuity.e2e.mjs` | 44 项 | C + D | SPA 实例和布局 | 与首屏 smoke 部分重叠 |
| Agent Contract | `pnpm test:agent-contract` | 压缩图片 | C + D | 16 场景、20 组合 | 含压缩主路径 |
| 发现检查 | `pnpm check:llms`、`check:seo`、`check:geo` | 全站 | N + D | 文件同步、SSR、重定向与语义 | 独立于 test:llms、test:geo |

### 12.2 执行安全与排除项

**CODE-CONFIRMED + VERIFIED**　先展开包脚本、导入、CLI 选项、默认 origin、写文件和浏览器网络路径，核查数据库、支付、账号、环境变量及生产 URL 使用。已注册命令按原脚本执行。独立命令补齐别名加载器和证据目录。`video-loudness-feasibility.mjs` 固定写仓库审计路径，仅在临时拷贝替换证据路径。实际入口为 `scripts/.cache-feasibility.mjs`，下表按源文件列示，原脚本不读取输出目录参数。Playwright 使用无登录态的新上下文，限制本机回环、禁用外部 DNS 或严格拦截非本站请求，GA 关闭，统计请求拦截或限定在临时本地 D1。未授权外部服务读取输入。重建 LOG 夹具和离线对照详见下文。

| 项目 | 状态 | 理由 |
|---|---|---|
| `lint`、`typecheck`、`build`、`db:check`、`deploy:check` 等价 dry-run、`check-deployment.mjs` | PASS | 工程前提另列第 11、22、25 节 |
| `dev`、`preview:worker` 等价本机进程，postinstall、三项 copy、`generate:llms` | PASS | 验收依赖或检查的子步骤，复用同次结果 |
| `generate`、`preview`、`cf-typegen`、`db:generate`、`db:studio`、seed 生成和导入 | NOT_APPLICABLE | 其他输出目标、交互式管理或非必需写入，未作为测试运行 |
| `deploy`、远端迁移与 seed | NOT_APPLICABLE | 真实环境写操作，明确排除。`db:deploy-local` 只在专用空库按等价命令执行 |
| `scripts/build-pngdeer.sh`、资源/夹具生成器、别名、lib、contract、local-session | NOT_APPLICABLE | 构建器或被测辅助模块，非独立套件。既有 WASM 与真实消费路径已验 |
| `.scratch/{doc-build,docx,md,probe,pw-smoke}.mjs` | NOT_APPLICABLE | 临时构造或观察脚本，无独立正式验收基线，正式预览和跨页测试另行执行 |
| 两份视觉脚本 | BLOCKED | 依赖未随仓库提供，计入计划，见第 14 节 |

## 13. Unit and Component Test Results

**VERIFIED**　47 组最终有效执行记录共报告 1,107 项。`test:unit` 与 `test:svg` 同跑 `app/processing/svg/{processor,optimize}.test.ts`，与 `test:png` 同跑 `app/processing/png/png.test.ts`。`test:document-viewer-security` 的 detect、sanitize、markdown、surface 四个文件已包含在 `test:document-viewer`。7 个文件均使用同一份安装、同版本 Node、同一 transform/alias 和 `--test` 参数。分别减 17、7、100 项，得到 **983 项独立 Node 测试，978 通过，5 失败，0 跳过、取消或待办**。`test:images` 内部有两个 runner，9+7，后者是 `scripts/image-transform-output.test.mjs`。下表时长单位为秒，含启动时间，复跑取最终值。

| Suite / 命令 | 工具或覆盖 | Total | Passed | Failed | Skipped | 秒 | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `pnpm test:llms` | 发现文本生成与同步 | 9 | 9 | 0 | 0 | 2.50 | PASS |
| `pnpm test:geo` | 结构化数据 | 4 | 4 | 0 | 0 | 0.50 | PASS |
| `pnpm test:analytics` | 路由、排除与分析事件 | 5 | 5 | 0 | 0 | 0.40 | PASS |
| `pnpm test:tool-stats` | 本地 D1 与统计像素 | 7 | 7 | 0 | 0 | 2.33 | PASS |
| `pnpm test:video` | 视频抽帧、时间戳 | 11 | 11 | 0 | 0 | 0.50 | PASS |
| `pnpm test:video-mute` | 静音、轨道和封装 | 22 | 22 | 0 | 0 | 6.00 | PASS |
| `pnpm test:video-loudness` | 增减音量 | 14 | 14 | 0 | 0 | 10.63 | PASS |
| `pnpm test:video-trimmer` | 视频剪辑 | 8 | 8 | 0 | 0 | 0.72 | PASS |
| `pnpm test:images` | 图像变换与输出竞态 | 16 | 16 | 0 | 0 | 1.32 | PASS |
| `pnpm test:black-white` | 黑白转换 | 9 | 9 | 0 | 0 | 0.50 | PASS |
| `pnpm test:llm-hardware` | 本地模型硬件估算 | 12 | 12 | 0 | 0 | 0.46 | PASS |
| `pnpm test:android-tv-debloat` | ADB 脚本生成 | 10 | 10 | 0 | 0 | 0.76 | PASS |
| `pnpm test:sprite-normals` | 精灵法线图 | 7 | 7 | 0 | 0 | 0.89 | PASS |
| `pnpm test:png` | PNG 优化，重复 7 项 | 7 | 7 | 0 | 0 | 0.49 | PASS |
| `pnpm test:components` | 文件和图像预览组件 | 24 | 24 | 0 | 0 | 0.71 | PASS |
| `pnpm test:svg` | SVG 处理与优化，重复 17 项 | 17 | 17 | 0 | 0 | 1.03 | PASS |
| `pnpm test:metadata` | EXIF 与元数据 | 16 | 16 | 0 | 0 | 0.88 | PASS |
| `pnpm test:document-metadata` | Office、PDF、取消与输出校验 | 28 | 23 | 5 | 0 | 1.68 | FAIL |
| `pnpm test:sensitive-redaction` | 敏感脱敏、格式安全和生命周期 | 44 | 44 | 0 | 0 | 2.61 | PASS |
| `pnpm test:redactor` | 截图遮挡与视口 | 20 | 20 | 0 | 0 | 0.66 | PASS |
| `pnpm test:pdf` | PDF 合并、拆分、选页 | 26 | 26 | 0 | 0 | 1.09 | PASS |
| `pnpm test:text-stats` | 字数、统计内容 | 19 | 19 | 0 | 0 | 0.71 | PASS |
| `pnpm test:file-text` | 文件字数、文档解析 | 75 | 75 | 0 | 0 | 1.78 | PASS |
| `pnpm test:document-viewer` | 文档预览与安全 | 125 | 125 | 0 | 0 | 1.64 | PASS |
| `pnpm test:markdown-to-html` | Markdown 转 HTML | 12 | 12 | 0 | 0 | 1.22 | PASS |
| `pnpm test:document-field-extractor` | 字段提取 | 19 | 19 | 0 | 0 | 1.03 | PASS |
| `pnpm test:document-viewer-security` | 预览安全，重复 100 项 | 100 | 100 | 0 | 0 | 1.69 | PASS |
| `pnpm test:unit` | 综合、i18n、路由、统计、服务端 | 238 | 238 | 0 | 0 | 2.24 | PASS |
| `N --test app/processing/image-crop/geometry.test.ts` | image-crop / geometry | 7 | 7 | 0 | 0 | 0.29 | PASS |
| `N --test app/processing/pngdeer/jpeg.test.ts` | pngdeer / jpeg | 1 | 1 | 0 | 0 | 0.18 | PASS |
| `N --test app/processing/pngdeer/validation.test.ts` | pngdeer / validation | 6 | 6 | 0 | 0 | 0.34 | PASS |
| `N --test app/processing/smart-print/pdf.test.ts` | smart-print / pdf | 9 | 9 | 0 | 0 | 0.68 | PASS |
| `N --test app/processing/video-contact-sheet/filename.test.ts` | video-contact-sheet / filename | 4 | 4 | 0 | 0 | 0.23 | PASS |
| `N --test app/processing/video-contact-sheet/layout.test.ts` | video-contact-sheet / layout | 13 | 13 | 0 | 0 | 0.24 | PASS |
| `N --test app/processing/video-frames/sampling.test.ts` | video-frames / sampling | 8 | 8 | 0 | 0 | 0.23 | PASS |
| `N --test app/processing/video-frames/seek.test.ts` | video-frames / seek | 6 | 6 | 0 | 0 | 0.23 | PASS |
| `N --test app/processing/video-thumbnail/crop.test.ts` | video-thumbnail / crop | 10 | 10 | 0 | 0 | 0.23 | PASS |
| `N --test app/processing/video-thumbnail/filename.test.ts` | video-thumbnail / filename | 3 | 3 | 0 | 0 | 0.18 | PASS |
| `N --test app/processing/video-thumbnail/text.test.ts` | video-thumbnail / text | 15 | 15 | 0 | 0 | 0.29 | PASS |
| `N --test app/utils/contact-sheet-layout.test.ts` | utils / contact-sheet-layout | 4 | 4 | 0 | 0 | 0.28 | PASS |
| `N --test app/utils/print-layout/auto-layout.test.ts` | print-layout / auto-layout | 29 | 29 | 0 | 0 | 0.29 | PASS |
| `N --test app/utils/print-layout/fixed-grid.test.ts` | print-layout / fixed-grid | 46 | 46 | 0 | 0 | 0.24 | PASS |
| `N --test app/utils/print-layout/page.test.ts` | print-layout / page | 11 | 11 | 0 | 0 | 0.24 | PASS |
| `N --test app/utils/smart-print-display.test.ts` | utils / smart-print-display | 4 | 4 | 0 | 0 | 0.23 | PASS |
| `N --test app/utils/smart-print-quality.test.ts` | utils / smart-print-quality | 6 | 6 | 0 | 0 | 0.19 | PASS |
| `N --test scripts/pngdeer-wasm.test.mjs` | scripts / pngdeer-wasm | 5 | 5 | 0 | 0 | 11.80 | PASS |
| `N --test scripts/smart-print-state.test.mjs` | scripts / smart-print-state | 16 | 16 | 0 | 0 | 0.56 | PASS |

**首败与有限复验**

- `test:tool-stats` 首次 1.65 秒，在创建模拟 D1 时出现 EPERM 和本地日志权限限制，2 个已报告的测试中 1 失败。允许本机权限后两层测试共 7/7。属于 ENVIRONMENT_ISSUE。`check:llms` 的嵌套 pnpm 问题见第 21 节。
- `test:sensitive-redaction` 首次 43/44，1.21 秒。独立格式审计首次 0.24 秒，同报 `ENOENT sample.log`。`.gitignore:28` 的 `*.log` 覆盖夹具，当前两个提交均未追踪该文件。依据 `app/processing/redaction/fixtures/generate.mjs:11`，仅在临时目录按 source.txt 的正文、CRLF 和 UTF-16LE BOM 恢复 356 B，SHA-256 `ac90c2237d1beaacc35ebcf5de5bb0c1684504e917cf55ae552a2a6bda4cd8a2` 与清单一致。随后 44/44，格式审计 18/18（0.56 秒）。属 DEPENDENCY_ISSUE，干净检出仍会复现，首跑失败计入问题。未改源码、断言或正式夹具。
- `test:document-metadata` 仍 FAIL，4 项共享 XLSX 原因、1 项为加密 PDF 分类，详见第 16 节。

## 14. Browser E2E Results

**VERIFIED**　下表按测试脚本或独立参数组列出最终状态及耗时。`$M` 对脱敏表示只在本机使用符合格式的虚拟测量值触发原脚本的模拟响应，对静音表示临时本机 canonical 配置。两者在 `127.0.0.1:8789` 先后独立运行。播放、广告、支付和上传没有指向生产。`video-loudness-discovery` 和 `video-trimmer-discovery` 为 HTTP / DOM 检查，诊断脚本的 PASS 仅指产出可解析的预期诊断，不能替代功能断言。`--stability-only`、不同 slug 与输入格式分列。

| Suite / 命令 | 工具与计划覆盖 | 秒 | Status |
| --- | --- | --- | --- |
| `pnpm test:document-metadata:browser $D $O` | 文档元数据，PDF 和 DOCX 后 XLSX 中断 | 69.49 | FAIL |
| `pnpm test:changelog:browser $W $O` | 55 组 SSR、20 个布局和两时区 | 48.92 | PASS |
| `pnpm test:png:browser` | PNG 真实 Canvas 通道顺序 | 2.88 | PASS |
| `N scripts/video-loudness-discovery.e2e.mjs $D $O` | 两种音量工具的 Sitemap 和 llms | 7.79 | FAIL |
| `N scripts/video-trimmer-discovery.mjs $D $S $O` | 剪辑五语 SEO、Sitemap 和发现文本 | 4.09 | PASS |
| `pnpm test:video-trimmer:browser $W $O` | 剪辑、预览、触控与导出，23 份结果、100 组布局 | 103.21 | PASS |
| `pnpm test:video-trimmer:browser $W $O --stability-only` | 引擎重试、拖放、720p 在途取消与恢复下载 | 7.40 | PASS |
| `pnpm test:black-white:browser $W $O` | 静态图灰度、调参、下载、五语 | 158.38 | PASS |
| `pnpm test:qr:browser $W $O` | 二维码 30 次解码、20 个布局 | 65.62 | PASS |
| `pnpm test:llm-hardware:browser $W $O` | LLM 估算、选项与多语言 | 61.42 | PASS |
| `pnpm test:android-tv-debloat:browser $W $O` | 导入清单、生成脚本、五语布局 | 62.73 | PASS |
| `pnpm test:face-blur:browser $W $O` | 自动与手动遮挡、导出和预览 | 70.11 | PASS |
| `pnpm test:markdown-to-html:browser $W $O` | 编辑、预览、安全与下载 | 18.81 | PASS |
| `pnpm test:document-field-extractor:browser $W $O` | 文档字段、重选和导出 | 18.84 | PASS |
| `N scripts/app-icon-alpha-remover.e2e.mjs $W $O` | 透明合成、RGB 与输出 | 15.07 | PASS |
| `N scripts/compress-image-to-target-size.e2e.mjs $D $O` | 目标字节、缩放、格式、错误与恢复 | 171.35 | PASS |
| `N scripts/contact-sheet.e2e.mjs $W $O` | 视频联系表，20 个 Node 报告项 | 68.30 | PASS |
| `N scripts/dock-border-motion.e2e.mjs $W $O` | Dock 边框与动效 | 49.63 | PASS |
| `N scripts/dock-launcher.e2e.mjs $W $O` | Dock 打开、搜索和导航 | 93.33 | PASS |
| `N scripts/favicon-generator.e2e.mjs $W $O` | 图标、导出和发现入口 | 43.89 | PASS |
| `N scripts/palette-extractor.e2e.mjs $W $O` | 色板、复制和布局 | 9.16 | PASS |
| `N scripts/pdf-image.e2e.mjs $W $O` | PDF 转图和图片转 PDF | 96.76 | PASS |
| `N scripts/pngdeer.e2e.mjs $W $O` | slimdeer、多格式、APNG、取消及资源释放 | 126.60 | PASS |
| `N scripts/sensitive-redactor-interactions.e2e.mjs $W $O` | 脱敏交互、剪贴板、编码和重试 | 94.68 | PASS |
| `N --require ../prod/no-route.cjs scripts/sensitive-redactor-offline.e2e.mjs $W $O` | 脱敏 file 起点，九格式和文本 | 9.59 | PASS |
| `N scripts/sensitive-redactor-release.e2e.mjs $M $O` | 文档隔离、长文本、大文件与资源释放 | 14.36 | PASS |
| `N scripts/sensitive-redactors.e2e.mjs $W $O` | 文本和文件脱敏，导出与安全 | 115.29 | PASS |
| `N scripts/smart-print-pdf.e2e.mjs $W $O` | 排版、PDF 与下载校验，默认打印入口 | 46.95 | PASS |
| `N scripts/smart-print.e2e.mjs $W $O` | 图片拼版、重排和操作，默认打印入口 | 47.02 | PASS |
| `N --require ../guard-ready.cjs scripts/svg-animation.e2e.mjs $W $O` | 动画预设、离线导出、沙箱、五语 | 60.36 | PASS |
| `N scripts/svg-optimizer.e2e.mjs $W $O` | SVG 优化，35 组语言和视口 | 8.83 | PASS |
| `N scripts/tool-content.e2e.mjs $W $O` | 全工具说明、键盘 FAQ 与切换语言 | 110.74 | PASS |
| `N scripts/video-loudness.e2e.mjs $W $O` | 音量、转码、分析、错误、发现及离线 | 133.70 | FAIL |
| `N scripts/video-mute.e2e.mjs $M` | 静音，五语 SSR 后处理与导出 | 11.57 | PASS |
| `N scripts/video-tools-review.e2e.mjs $W $O` | 静音、联系表、缩略图与发现入口 | 24.62 | PASS |
| `N scripts/.cache-feasibility.mjs $D` | FFmpeg 音量能力诊断 | 6.25 | PASS |
| `N scripts/video-trimmer-diagnostics.mjs $D $O` | 剪辑引擎 MP4 诊断 | 6.06 | PASS |
| `N scripts/video-trimmer-diagnostics.mjs $D $O --webm` | 剪辑引擎 WebM 诊断 | 5.82 | PASS |
| `N --require ../prod/no-route.cjs scripts/sensitive-redactor-offline.e2e.mjs $W $O text` | 脱敏 text 起点，跳转和九格式 | 11.57 | PASS |
| `N scripts/smart-print.e2e.mjs $W $O save-your-paper` | 图片拼版、重排和操作，save-your-paper | 118.34 | PASS |
| `N scripts/smart-print.e2e.mjs $W $O chinese-homework-printer` | 图片拼版、重排和操作，chinese-homework-printer | 46.29 | PASS |
| `N scripts/smart-print-pdf.e2e.mjs $W $O save-your-paper` | 排版、PDF 与下载校验，save-your-paper | 47.38 | PASS |
| `N scripts/smart-print-pdf.e2e.mjs $W $O chinese-homework-printer` | 排版、PDF 与下载校验，chinese-homework-printer | 56.35 | PASS |
| `pnpm test:agent-contract` | 压缩契约，见第 19 节 | 127.38 | PASS |
| `N scripts/mcp-poc/result-validity.e2e.mjs --matrix` | 43 项，含预热后单工具补测，见第 17 节 | 963.41 + 24.00 | PASS |
| `N scripts/mcp-poc/locale-continuity.e2e.mjs` | 44 项切换语言与布局，见第 15 节 | 127.34 | PASS |
| `node scripts/visual-upgrade.e2e.mjs` | 首页视觉基准 | — | BLOCKED |
| `node scripts/visual-tools-regression.e2e.mjs` | 工具视觉基准 | — | BLOCKED |

### 14.1 首败、复跑和业务界限

- **HISTORICAL_BUG**　文档元数据同一脚本先在 W 直接调用，56.83 秒失败，再以已注册命令在 D 用时 69.49 秒失败。两次都卡在 XLSX，第 16 节给出最小文件和分类依据。Changelog 先以同一入口、同版本 Node、同 alias、同 W 直接调用核对，再按注册命令执行，分别 30.32 和 48.92 秒，以后一项记一次。
- **TEST_SCRIPT_ISSUE**　`scripts/video-loudness-discovery.e2e.mjs:14–15` 仍要求 `/{locale}/{mode}-video-volume`，实际为 `/{locale}/video-tools/{mode}-video-volume`。首个路径断言 `false == true`，后面 llms 检查未执行。通用检查独立核对全部 10 个地址。此脚本故障与 SW 中同样过期的路径有不同影响。一个是错误报警，另一个阻断离线使用。
- **ENVIRONMENT_ISSUE**　首轮 Face Blur 已有布局截图和下载，等待浏览器退出过久后中止，完整复验通过。部分执行用时包含数十秒浏览器清理，不能当作处理性能。后续仅将 Chrome 临时配置放入系统临时空间，正式证据仍归入缓存。`video-mute.e2e.mjs:93` 写死 `http://localhost:3000`，W 的生产域名 canonical 被拒绝。临时设置 `NUXT_PUBLIC_SITE_URL=http://localhost:3000` 后原脚本 11.57 秒通过，覆盖 MP4、WebM、异常文件和窄屏。第 20 节保持生产域名。
- **ENVIRONMENT_ISSUE**　`sensitive-redactor-release.e2e.mjs:25–30,89–97` 首轮 74.39 秒失败，关闭 GA 后 About 页不会出现模拟脚本设置的标志，45 秒超时。新建只使用虚拟分析配置的 W，外部 URL 由原脚本本地 fulfill，仍限制外网，14.36 秒通过。进入敏感页时旧文档标记消失，未加载真实第三方脚本，长 CSV、多表 XLSX、2,000 段 DOCX、取消恢复和手机交互均通过。
- **ENVIRONMENT_ISSUE**　原本机 Worker 报 `all goroutines are asleep - deadlock!` 后退出。音量测试收到本机 500，已完成 6 次下载。工具说明测试未写出最终 JSON。关闭已无 Chrome 子进程的滞留命令，记录分别为 231.86、231.87 秒。恢复同一构建和本地参数后先复跑音量，再单独执行全站说明。未将这次服务故障归因于线上可用性。
- **BLOCKED · DEPENDENCY_ISSUE**　`visual-upgrade.e2e.mjs:13–14` 和 `visual-tools-regression.e2e.mjs:20–21` 读取未随仓库提供的 Flowcraft 本机外置模板 `clone/index.html` 和三份 CSS，另有固定本地端口。先决文件不存在，未启动两套依赖对比，未跳过样式参考或虚构基线。第 15 节可评估可用性，无法证明视觉相似度。

- **PRODUCT_BUG**　音量脚本重跑 133.70 秒。五语增减、WebM、峰值约束、多音轨、取消及引擎恢复已运行，记录 164 项、16 份下载。首个英文样本从 −24.04 到 −16.00 LUFS，148,283 B，视频轨未变。在 `scripts/video-loudness.e2e.mjs:340` 等待 `data-offline-ready=true` 45 秒超时。另记录 32 次请求中止和一个 Blob URL 找不到，后者是否与预览释放有关仍 UNKNOWN。独立双页离线证据见第 23 节。
- **TEST_SCRIPT_ISSUE**　SVG Animation 的构建版首轮 46.34 秒，6 组功能和 20 组布局执行后，在 `scripts/svg-animation.e2e.mjs:483` 捕获断网控制台错误。55.55 秒的同版跟踪发现 `:198–207` 对整个 context 断网时，正在请求的 `/_nuxt/builds/meta/<buildId>.json` 出现 ERR_INTERNET_DISCONNECTED 与 NUXT_E5002。导出 SVG 和 HTML 从本地打开的动画、减少动态效果断言都通过。dev 对照 450 秒达到时限，未完成，原因 UNKNOWN。最后在 W 用 `guard-ready.cjs` 仅等待同源 manifest 返回再按脚本断网，原断言 6/6、20/20 通过。按明确前置条件记 PASS，默认时序仍有失败记录。日志证明收到 200 后才断网，没有伪造 manifest 或过滤错误。
- **TEST_SCRIPT_ISSUE**　敏感脱敏综合套件自身通过，45 个场景、14 份下载、125 个布局，脚本记录的页面错误为 0。更早装载的外层监听单独见 1 条 TypeError。在无网络的独立 `about:blank` 注入 `scripts/sensitive-redactors.e2e.mjs:30–44` 的原初始化脚本即可复现，clipboard 为空时读取 writeText 失败，发生在脚本第 47 行安装监听之前。此项归入 REC-010 的测试环境前提，建议只在安全上下文初始化剪贴板探针。

### 14.2 专项证据抽样

**VERIFIED**　Black & White 29 个场景、80 个响应式记录、20 份下载。字段提取 120 组布局、16 份下载。两向 PDF 转换 160 组布局，Markdown 40 组。Android TV 5 组 SSR、103 组交互矩阵、40 组 Story 布局。Dock 搜索 35 个视图。`video-tools-review` 11 项检查和 24 个视口记录，覆盖静音、联系表、缩略图及长文件名。三条打印路由的 UI 脚本各 33 个场景、120 个响应式记录。三条 PDF 脚本各有 35 个场景、41 次比较、33 个质量检查和 120 个响应式记录。视频诊断测得 MP4 / H.264 与 WebM / VP8 均支持 precise，输入约 12 秒。浏览器 WASM 内报告 FFmpeg 5.1.4，音量能力实验得到 81,996 B 输出，与系统校验用 FFmpeg 版本分列。

### 14.3 离线对照

**Sensitive Redactor 离线复核（VERIFIED）**　文件、文本两个入口在正常使用 HTTP 缓存时均 **PASS**。原先统计拦截意外关闭了浏览器 HTTP 缓存，首败属于 ENVIRONMENT_ISSUE。独立禁用 HTTP 缓存的条件测试仍 **FAIL**。两次首跑都完成 240 项缓存并可离线重载，随后第一个 TXT 样本扫描时请求 `/_nuxt/redaction.worker-BtMycW6u.js` 返回 `net::ERR_ABORTED`，在 `scripts/sensitive-redactor-offline.e2e.mjs:43–46` 等待 review 状态 45 秒超时。未进入其余格式，不能将此计为九种格式均失败。

| 起点 | 首跑（page.route） | 保持 HTTP 缓存的对照 | 复验结果 |
|---|---|---|---|
| file | FAIL，49.50 s | PASS，9.59 s | 离线重载、九格式实下载、文本及长文本 Worker 均通过 |
| text | FAIL，53.70 s | PASS，11.57 s | 离线重载、切至文件页、九格式实下载、返回文本页及长文本 Worker 均通过 |

**CODE-CONFIRMED**　首跑临时 `guard.cjs:19–22` 对统计接口注册了 `page.route`。即使未命中该 URL，Playwright 1.61.0 的 `lib/coreBundle.js:35661–35684` 仍在开启请求拦截时执行 `Network.setCacheDisabled`。两个入口由 `app/layouts/default.vue:10–12` 排除打开计数。`app/processing/redaction/offline.ts:11–35` 注册当前语言 privacy-tools 范围的 Service Worker，预热专用 Worker 并缓存其资源。`public/sensitive-redactor-sw.js:55–70` 优先请求，失败后回退到 CacheStorage。`app/processing/redaction/file-task.ts:29–34` 的首次扫描需新建模块 Worker。

**VERIFIED**　隔离 Chrome 159.0.8154.113 对照保留原测试、断言、`setOffline(true)` 和同一 `127.0.0.1:8787` 服务，仅将网络隔离改为本机代理限制、DNS 限制和 CDP 禁止 API 等请求，取消 Playwright 路由。两轮均缓存了 10,465 字节的 Worker。CDP 显示离线 HTML 的响应来自 `cache-storage`，Worker 脚本命中 `http-cache`。两轮各实际下载 TXT、MD、LOG、JSON、CSV、DOCX、XLSX、XLS、DOC 对应结果并重新解析，扫描匹配数均为 0。页面失败请求、脚本异常、控制台错误、实际 API 请求和外部请求均为 0。上下文可见同源离线网络探测失败及回退，页面正常完成。复验时间统一从创建运行日志计到写完结果 JSON，不含浏览器退出。原始与对照日志分别在缓存的 `evidence/sensitive-redactor-offline*`、`prod/offline-{file,text}/`，执行入口为 `node --require ../prod/no-route.cjs --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs http://127.0.0.1:8787 <独立目录> [text]`。

**VERIFIED · 追加冷缓存对照 FAIL**　重新启动独占临时配置的 Chrome，确认使用本地调试管道。继续封锁 API 与外联，未用 `page.route`。按相同原脚本以 file 起步，待离线准备成功后仅对该页执行 CDP `Network.setCacheDisabled(true)` 再断网，未清除任何缓存。Chrome 先从 CacheStorage 返回页面和 Worker URL 的 200 响应，随后首次 TXT 扫描时同一 Worker URL 出现 `net::ERR_ABORTED`，页面呈现错误态，45 秒后等待 review 超时。总耗时 49.25 秒，下载 0，外联 0。结束时仍受 Service Worker 控制，CacheStorage 保留 240 项，包括完整长度 10,465 字节的 Worker。证据为 `prod/cold.cjs`、`prod/offline-cold/{events.jsonl,offline-report.json,offline-failure.png,duration.json}`。

**INFERRED / UNKNOWN**　由此可单独复现禁用浏览器 HTTP 缓存时的离线可用性问题，路由拦截本身不是触发的必要条件。缓存列表存在和一次请求返回 200 都不足以证明新 Worker 可启动。建议将专用 Worker 在离线重载后的实际扫描纳入验收，出现启动错误时提供恢复提示。浏览器自然驱逐缓存、其他浏览器、离线长文本在该受限条件下的表现及 Worker 请求中止的底层原因仍为 UNKNOWN。

## 15. Responsive and Localization Results

**VERIFIED**　`supportedLocales` 的 5 个语言各 44 条工具路径，在构建版 Worker 上直接导航共 220 次。每次都验证 200、无意外跳转、响应含 H1、实际页面 H1 非空、html lang、Dock 挂载、工作区输入或可用控件。再逐档验证主区域、按钮和文案。未检出 hydration mismatch、页面异常、HTTP 4xx/5xx、外站请求或合成标记命中。启动页和四个文档对照合计拦截 199 次像素、15 次批量统计。统计属于隔离条件，不能据此声称线上零请求。

| 视口 | 直接初始布局 | 首个可用控件中心命中 | 43 工具结果布局 | 压缩契约交付 |
|---|---:|---:|---:|---:|
| 1440×960 | 220/220 | 220/220 | 215/215 | 5/5 |
| 768×1024 | 220/220 | 220/220 | 215/215 | 5/5 |
| 390×844 | 220/220 | 220/220 | 215/215 | 5/5 |
| 320×600 | 220/220 | 220/220 | 215/215 | 5/5 |

- **上传与可点击性**　直接检查 880 组，无横向溢出、越界控件、可见原始 key 或采样点被 Dock 遮挡。将第一个可用按钮、输入框或文本框滚至视口中部后用 `elementFromPoint` 命中。40 个工具共 800 次测到 file-picker。27 个单区入口桌面恰为 960px，全档最大 960 且居中偏差在 1px 内。另 9 个左右分栏的输入区桌面 434px，三张拼版页 370px，QR 内嵌上传 130px。它们在组合工作区内，不按页面独立单上传区判断。其余四页为文本、表单等输入。
- **交互状态**　第 17 节实测 860 组初始、860 组结果布局及 60 组打印处理中布局均未见横向溢出、按钮或下载截断、原始 key。`scripts/mcp-poc/result-validity.e2e.mjs:215–239` 检查活动控件宽度，保存英文结果每工具四档截图。压缩页单独核对预览、处理、下载和质量变更。Video Trimmer 100 组布局，QR 20 组、30 次解码，SVG Optimizer 35 组，Changelog 20 组、两时区。长文件名、预览框、错误恢复的覆盖因专项而异，参见第 14 节。不能推及每个弹窗的每个滚动位置。
- **语言切换**　`scripts/mcp-poc/locale-continuity.e2e.mjs:21–85` 另以固定高度 900 检查同样四档宽度，44 个工具、880 个布局均通过，176/176 次跨语言切换原 H1 节点保留。此组验证实例和布局，有效结果的实际导出控件另在结果回归中检查。`app/i18n/catalog.test.ts` 随 `test:unit` 检查键和插值，结合 SSR、五语实际交互和内容复核。遗漏的语义条件、单位和日期口径已登记，未逐字认证全部母语质量。
- **边界**　只验证了 Chrome 的响应式视口，未连接真机、安装系统工具或执行生成的设备命令。视觉参考缺失及不同脚本的局部中断不从上述数字中推算为通过。Dev 首次预构建曾有单次水合异常，见第 17 节。

**VERIFIED**　独立 `scripts/tool-content.e2e.mjs:109–164` 重跑 110.74 秒，说明和 FAQ 880/880 布局、EXIF Viewer 5 次语言切换通过，failures、console、requests 异常记录均为空。

## 16. Historical Bug Verification

**VERIFIED · HISTORICAL_BUG**　`pnpm test:document-metadata` 仍为 23/28。历史的五项断言均在原位置失败。浏览器在构建版和预热后 dev 均依次下载 PDF、DOCX，第三个输入 XLSX 没出现 inspection 面板，35 秒超时。`scripts/document-metadata.e2e.mjs:112–125,164–170` 首次中断，之后的 PPTX、取消、恢复和完整五语状态不能沿用历史结果。独立 UI 探针读到明确的宏错误，排除了单纯定位器等待太短。PPTX 单测和通用任务取消单测仍通过。

| Historical Issue（engine.test.ts） | Reproduced | Expected | Actual | Likely Cause | Priority |
|---|---|---|---|---|---|
| XLSX 常规入口，48–69 | 是 | 读取、保留原件、清除并重验 | `macros` | 未使用的 bin 默认类型命中宏检查 | P1 |
| XLSX 独立重开，162 起 | 是 | 公式、批注、隐藏表等保持 | `macros` | 处理前即拒绝，未走到独立重开 | P1 |
| 多格式连续处理，262 起 | 是 | 重复处理无剩余字段 | XLSX 处 `macros` | 同一误判 | P1 |
| 输出变更校验，273 起 | 是 | 变造的输出应被拒绝 | 基准 XLSX 即 `macros` | 未执行到该格式的真伪比较，不能称已发生错误放行 | P1 |
| 加密 PDF，122–124 | 是 | `encrypted` | `invalidPdf` | 库抛出 Error，instanceof 未命中 | P2 |

**XLSX 反例和安全边界。** `app/processing/document-metadata/fixtures.ts:148–162` 通过 SheetJS 0.20.3 创建含两表、公式和批注的真实 XLSX。另建仅一个 sheet 的最小表，两者均在 `[Content_Types].xml` 下声明 `Default Extension="bin" ContentType="application/vnd.ms-excel.sheet.binary.macroEnabled.main"`。实测 ZIP 中没有 .bin、VBA、宏表成员或相关关系。`ooxml.ts:60–101` 在收集具体部件前对所有类型运行正则，第 81 行立即拒绝。独立 openpyxl 对照表没有此声明，清理验证通过，Chrome 下载 16,999 B。带 VBA 部件名及 XLM 宏表路径的惰性测试包仍被拒绝（第 67、128 行及 `engine.test.ts:249–260`）。未执行或构造可运行的宏。**INFERRED**　应按实际成员、覆盖类型、有效默认映射、主部件及关系综合判断，保留危险成员、签名、异常压缩包、外链与伪装文件的拒绝策略。增补无宏的不同生成器对照及严格负例，保持现有断言。

**PDF 反例和安全边界。** `fixtures.ts:61–68` 写入 Encrypt 声明，不能独立代表完整加密文件。另用 pypdf 生成全新带密码空白 PDF，从未解密。两个样本在 `PDFDocument.load` 的严格配置下都抛出指明加密的错误，但 `constructor.name` 为 `Error`、`instanceof EncryptedPDFError` 为 false。可对照 `pdf-lib/cjs/api/errors.js:7–15` 的 Error 继承与 `app/processing/document-metadata/pdf.ts:79–98` 的 catch。两种文件在真实页面均得到损坏提示，下载入口数为 0。正常 PDF 可读，损坏对照仍拒绝。**INFERRED**　应在受控适配层区分加密拒绝和解析失败，先用两套构建与真实加密对照验证分类，再保持失败即停止。不得忽略加密后继续处理，也不宜仅按异常文本宽泛匹配。

## 17. Result Validity Regression

**HISTORICAL + CODE-CONFIRMED**　逐行复算 `docs/mcp/PHASE_1_5_RESULT_VALIDITY_REPORT.md:54–104`。44 项中 23 项当时有结果问题，38 项需保持语言切换实例，交集 17。仅结果问题 6，仅换语问题 21，后者含两个无对应导出问题的 NOT_APPLICABLE。`6bab411` 与其后契约改动仍在 main。`nuxt.config.ts:10–23` 用稳定的工具 ID 作为页面 key，保留已有自定义标识。

**VERIFIED**　main 当前样本中未复现已修复的过期交付。首轮 `--matrix` 963.41 秒，成功 210 项，Document Viewer 英文首次加载出现水合警告，等待 Dock 45 秒超时，脚本在该工具短路其余四语。开发日志同期出现 Markdown 相关依赖预构建。仅对该工具预热后完整五语复跑 24.00 秒，5/5，构建版直接访问也通过。**INFERRED**　更像 dev 启动时序问题，存在偶发性。保留首败，未据此判断生产有水合故障。

| 复核对象 | 证据与本轮判定 |
|---|---|
| 实际输出与事件 | 43 个非契约工具 × 5 语言共 215 个唯一组合。385 条非空下载字节记录，累计 staleEvents=0，部分工具用复制、展示、计数或估算断言。第 19 节另覆压缩页 |
| 输入替换及参数 | `scripts/mcp-poc/result-validity.e2e.mjs:29–76,258–327,661–733` 在同事件链改值并触发旧按钮，随后读取真实输出。覆盖格式、尺寸、替换、SVG 选项和字段映射等 |
| 防抖及复制 | 同脚本 413–437、617–659，变更隐私规则或颜色选项时拒绝旧复制，长文本重新计数前撤下旧值。独立脱敏交互脚本覆盖剪贴板完成迟到 |
| 异步迟到及取消 | 压缩专项 04、05、13 覆盖换源、挂起 Worker、旧读取完成。视频剪辑另以 `--stability-only` 验证正在运行的 720p 任务取消、Worker 释放、无旧下载与恢复导出 |
| 重排与预览 | 同脚本 332–377、523–543，重排源图、PDF 页序和打印时调整顺序。下载后核验导出内容。压缩主按钮和预览弹窗见下表 |
| 隐私导出 | 同脚本 438 起、573–596，截图二次遮挡、JSON 重建确认撤销与自定义替换，旧下载关闭，重新处理后复读字段。文档元数据 PDF 路径通过，不能替代 XLSX 失败项 |
| 多语言与任务保留 | 215/215 切换至下一语言并检查原节点，有下载定位器时再核验可用性。压缩另验 20/20 组合。不是每个工具都在切换后再次下载比对全部字节 |

**网络尾部复核**　215 项的 rejected、markerHits、adsBlocked、analyticsBlocked 均为 0，计数请求拦截 395 次。首轮与预热结果汇总中有 4 条 `transport=unknown` 在最后一次 `checkSession()` 之后累计。对应简中 Document Viewer、File Text Count、Image Converter 及西语 Video Contact Sheet。`local-session.mjs:150–171,203–216` 在路由结束时仍会更新记录。为这 4 个工具另跑全部五语，在不移除断言的临时测试副本中增加 500ms 等待和一次原检查，83.20 秒，20/20 通过，最终 errors 为 0。退出时序为 INFERRED，精确异常仍 UNKNOWN，未将这些复跑另加到覆盖数中。

### 17.1 GitHub main 下载对照

**VERIFIED · PASS**　独立探针 `quality.mjs` 13.71 秒，合成 320×192 JPEG，输入 166,372 B。监听真实下载并回读主按钮及预览输出。失效阶段对两个入口强制派发 click，不仅观察 disabled。两处都无下载事件，重算后主入口与弹窗输出摘要一致。6 次有效下载，原件保持不变。`test:images` 中的 `scripts/image-transform-output.test.mjs` 7/7 通过。

| 步骤 | 任务 | 有效 / 已应用 | 主下载 | 弹窗下载 | 两份输出 SHA-256 前 16 位 |
|---|---:|---|---|---|---|
| 选择 65 并压缩 | 1 | 65 / 65 | 25,904 B | 25,904 B | `4dcf1830f9ab5e82` |
| 改为 73，未重算 | 1 | 73 / 65，stale | 0 事件 | 0 事件 | 无 |
| 恢复 65，未重算 | 1 | 65 / 65，仍 stale | 0 事件 | 0 事件 | 无 |
| 按 65 重新压缩 | 2 | 65 / 65 | 25,904 B | 25,904 B | `4dcf1830f9ab5e82` |
| 按 73 真正重算 | 3 | 73 / 73 | 30,115 B | 30,115 B | `a890c6cb7c319c9a` |

**CODE-CONFIRMED**　`app/pages/image-tools/compress-image.vue:65–100,148–156,280–353` 中 `isResultValid` 要求成功状态、同一源对象及相同有效质量。质量 watcher 同步取消或撤销交付，回调另核对执行身份。仅把参数改回旧值无法重获成功状态。第 461、546 行与下载处理函数共同防护。

### 17.2 旧版压缩页的独立对照实验

**VERIFIED · FAIL · PRODUCT_BUG · P0**　用户把质量从 65 改成 73 后，旧版主按钮及预览按钮都能下载质量 65 的旧文件。当前生产页面加载的压缩模块与复现所用模块逐字节一致。这个实验单列为旧版对照，不计入 GitHub main 的失败数。

- **版本与隔离**　从 `git archive 77e8eb6` 导出独立副本。与 `2191c71` 相比，锁文件、workspace、patch、依赖声明均相同，`package.json` 只缺后加的 Agent Contract 测试命令。首次离线安装在沙箱内报 `ERR_PNPM_NO_OFFLINE_TARBALL`，授权读取本机缓存后，用 pnpm 11.24.0 执行 `install --offline --frozen-lockfile` 成功，下载 0 个包。构建后按 Git Blob 核验 1,376 个追踪文件，内容差异 0。未模拟 #57 的日期修订。
- **对应关系**　独立 `pnpm build` 产出的 `/_nuxt/DQEx_p4Y.js` 与第 8 节线上样本均为 15,654 字节，SHA‑256 均为 `b0a39304e6830687b7d0e33abdd5dbd16faebf4dfc7c379ffc29b8b0a01720fc`。只有这一份页面模块可判为 EXACT_MATCH，完整站点的 Git 树仍未得到同等证明。
- **步骤**　在独立 `wrangler dev --local`、Chrome 159.0.8154.113、1440×960 下进入本机 `/en/image-tools/compress-image`。按 main 的 `scripts/mcp-poc/local-session.mjs:18–47` 同一像素公式生成 320×192、166,372 字节 JPEG。隔离输入输出，每次等到真实下载事件，再将文件排他写入、回读字节、核对 JPEG 签名与解码尺寸。共 6 次下载，无页面异常。拦截 1 次 GA 脚本、1 次统计，无非 GET 请求或合成标记命中。

| 操作 | 实际下载 | 文件字节 | SHA‑256 前 16 位 | 判断 |
|---|---:|---:|---|---|
| 65 压缩后点主按钮 | 1 | 25,904 | `4dcf1830f9ab5e82` | 65 对照 |
| 改为 73，未重压，点主按钮 | 1 | 25,904 | `4dcf1830f9ab5e82` | FAIL，与 65 逐字节相同 |
| 仍为 73，未重压，点预览下载 | 1 | 25,904 | `4dcf1830f9ab5e82` | FAIL，预览仍标 Quality 65 |
| 改回 65，重新压缩后下载 | 1 | 25,904 | `4dcf1830f9ab5e82` | 与首次 65 一致 |
| 改为 73，重新压缩后点主按钮、预览按钮 | 2 | 每份 30,115 | `a890c6cb7c319c9a` | 两份相同，均与 65 不同，预览标 Quality 73 |

**CODE-CONFIRMED**　旧版 `app/pages/image-tools/compress-image.vue:62,88,93,274–288,365,439` 只更新质量提示，状态仍为 `success`。页面虽显示“Settings changed. Recompress to update your result.”，但两个入口都允许执行 `downloadImage()`，且该函数只检查结果与文件是否存在。原件回读相同，无覆盖。main 的 `isResultValid`、同步 watcher、下载函数和两处 disabled 分别在同文件第 65–67、148–156、349–353、461、546 行。应以两个入口的过期下载事件均为 0 且重压后字节正确作为发布条件。

**INFERRED**　线上用户走同一路径可能取得与当前设置不符的旧文件。生产未上传、未执行浏览器处理，真实受影响人数和次数为 UNKNOWN。补充证据位于审计缓存 `backend/old-control.json`、`backend/old-jpeg-ZPdIpu/result.json`、`changed-73.png`、`q73withoutRunPreview.png`。

## 18. MCP Current Status

**CODE-CONFIRMED**　产品说明页、浏览器内任务、测试宿主和远程协议属于四个不同的交付对象。`app/pages/mcp.vue:1–18,137–174` 只装配本地化说明、示例与状态，`app/i18n/mcp.ts:4–10,57–87` 明示方案和验证范围。`app/agent/` 仅有契约类型与一个工具的元数据。检查应用依赖、插件、服务端路由、Worker 构建路由和测试入口，未发现未记录的 Agent Mode、WebMCP 注册、线上工具协议处理器、公开 Recipe 分发或第二个工具契约。锁文件内可选 peer 引用不能证明项目已接入 MCP。

```mermaid
flowchart LR
  H["本机 Playwright SDK 测试宿主"] -->|"授权合成输入"| B["隔离 Chrome"]
  B -->|"GET SSR 与静态资源"| W["Nuxt / Cloudflare Worker"]
  W --> I["五语 MCP 说明页"]
  W --> T["44 个工具页面"]
  B -->|"仅压缩页有 v1"| C["DOM 状态与控件"]
  C --> P["本地 Worker / Canvas"]
  P -->|"Blob"| D["浏览器下载事件"]
  D -->|"独占写入及回读"| H
  T -.->|"普通会话按条件计数"| A["统计 API / D1"]
  T -.->|"普通会话按配置"| G["分析与广告"]
  R["未来 Remote MCP"] -.->|"未实现"| M["未来 Agent Mode 与 Recipe"]
```

图中第三方请求与计数在测试宿主中拦截，真实访客条件见第 23 节。文件处理路径在浏览器内。说明页并不接收文件或启动远程任务。

| Phase | Scope | Source Implemented | Tested | Deployed | Remaining Work |
|---|---|---|---|---|---|
| 0 | Technical Discovery | 已有报告和技术边界 | HISTORICAL。本轮重核仓库依赖与执行路径 | NOT_APPLICABLE | 实际客户端、协议与边缘部署仍要单独验收 |
| 1 | Browser Execution PoC | 已有本机实验室与合成样本 | 历史 JSON 仅供追溯。本轮经 v1 套件重跑 SDK 流程 | 本机测试，NOT_APPLICABLE | 可迁移性、宿主授权 |
| 1.5 | Result Validity | `6bab411` 的跨工具修正已在 main | VERIFIED，见第 17 节 | #57 压缩页仍为旧逻辑，其他工具未逐一比对线上模块 | 发布验证与跨版本防回归 |
| 2 | Agent Contract | `0a4efc0`，1/44 | VERIFIED，16+20 | 压缩页 SSR 与 JS 均无 v1 | 生产等价验收 |
| 3 | Agent Mode | 未见独立模式 | NOT_APPLICABLE | 未见 | 隔离统计、资源和缓存，见第 30 节 |
| 4 | Execution Recipe | 仅测试夹具和原型读取器 | 测试中使用，未验证正式分发 | 未见 | 版本、权限与受限动作校验 |
| 5 | Remote MCP | 未见 Server 或路由 | NOT_APPLICABLE | 未见 | 传输、身份边界、滥用控制 |
| 6 | Agent Integration | 未见真实客户端集成 | UNKNOWN | 未见 | 在每个宿主验证文件选择、下载与拒绝路径 |
| 7 | Tool Expansion | 其余 43 个工具尚无 v1 | 工具自身回归另计 | 未见 | 逐工具定义输入、输出和错误模型 |

**能力界限**　仅 Local Playwright SDK 在本机 Chrome 组合上 VERIFIED。Playwright MCP、Chrome DevTools MCP 为 UNKNOWN，未安装和运行这些宿主。WebMCP 未发现 `navigator.modelContext` 工具注册，未启用实验。Remote MCP、Production Agent Mode 无实现证据。历史依据为 `docs/mcp/PHASE_0_TECHNICAL_DISCOVERY_REPORT.md`、`PHASE_1_BROWSER_EXECUTION_POC_REPORT.md` 及对应 RESULTS.json、`PHASE_1_5_RESULT_VALIDITY_REPORT.md`、`PHASE_2_AGENT_CONTRACT_REPORT.md` 和 `AGENT_CONTRACT_SPEC.md`。本轮没有拿历史成功数补齐任何缺测。

## 19. Agent Contract Verification

**VERIFIED · PASS**　`pnpm test:agent-contract` 用时 127.38 秒。`scripts/mcp-poc/compress-image.e2e.mjs:82–383,402–494` 的 16 个场景和 20 组语言 × 视口均通过，`passed=true`。页面契约版本为 `1`，测试用配方版本为 `0.2.0-poc`。后者不能用于判断正式 Phase 4 已完成。

| 检查 | 实现与本轮证据 |
|---|---|
| 身份及能力 | `app/agent/contract.ts:1–18`、`app/agent/tools/compress-image.ts:6–30`。`data-agent-tool=compress-image`，`data-agent-version=1`。仅接受一张静态 JPEG、WebP 或 PNG。手动提交，同格式同尺寸，未变小可返回原件 |
| 状态与错误 | `app/pages/image-tools/compress-image.vue:65–100,388–401`。`data-agent-state` 可区分 mounting、idle、reading、ready、processing、completed、stale、cancelled、error。`data-agent-error` 为受限错误码，异常恢复重新核验 |
| 任务归属 | `data-agent-input-revision` 与 `data-agent-execution-id` 分别标识输入代次和执行，`data-agent-execution-revision` 连接二者。结果和下载需绑定一致，`data-agent-outcome` 仅在有效完成时为 compressed 或 unchanged |
| 参数 | `data-agent-effective-quality` 随当前输入更新，`data-agent-applied-quality` 记录任务实际参数。PNG 模式为 lossless，无数值质量。第 17 节展示二者不同的实测状态 |
| 控件唯一性 | `app/components/file/FilePicker.vue:43,175,181`、`app/components/tools/TransformToolLayout.vue:9,29,47,54` 按需标记。`scripts/mcp-poc/compress-image-contract.mjs:12–80,106–136,185–264` 对作用域、控件数量、版本及输出归属进行判定。遇到歧义即停 |
| 宿主交付 | `scripts/mcp-poc/local-session.mjs:84–205,218–282` 用隔离会话、下载监听、排他写入和文件回读。处理完成、点击、浏览器接收、落盘、输出校验分别报告 |

本轮从结果 JSON 重新统计如下。操作按预期被拒绝也属于通过，某一场景可在验证失败分支后再执行恢复动作。

| # | 场景 | 本轮主回执或关键判定 |
|---|---|---|
| 01 | 指定质量 JPEG | delivered，166,372 → 25,904 B，320×192 |
| 02 | 已优化文件 | unchanged，2,320 B，仍需验证原件与输出 |
| 03 | 改参再改回 | stopped / stale_result，失效状态中不能交付 |
| 04 | 新输入替换 | stopped / input_replaced，旧任务失去资格 |
| 05 | 重复提交、取消、PNG 重试 | cancelled，延迟任务不得发布，重试逐像素检查 |
| 06 | 已有同名目标 | failed / collision，原目标保留 |
| 07 | 无效签名与重选 | failed / invalid_input，恢复有效文件 |
| 08 | 没有写入许可 | authorization_required / output_denied，0 次下载 |
| 09 | 浏览器拒收 | failed / download_failed，有下载事件仍未完成保存 |
| 10 | 同文件重选和同名异内容替换 | delivered，1,117 B，离页清理 |
| 11 | 默认值与快速完成 | delivered，37,328 B，多次执行编号不同 |
| 12 | WebP 质量归一化 | delivered，18,776 B，边界与取整通过 |
| 13 | 旧输入读取迟到 | delivered，保持新 WebP 的 18,776 B |
| 14 | 处理失败后重试 | delivered，恢复后 25,904 B |
| 15 | 未知版本 | stopped / ambiguous_result，0 次下载 |
| 16 | 空输入、读取和触发异常 | 分类检查后恢复，delivered，25,904 B |

**VERIFIED**　36 个会话汇总为 38,326 个本地请求计数，其中脚本另记 60 个 Worker 请求、2 个 WASM 请求。拦截 58 个计数像素和 36 个开发连接，analyticsBlocked、adsBlocked、rejected、markerHits、errors 均为 0。这里的 0 仅针对禁用 GA 的实验环境。没有用下载事件数代替实际输出数。

## 20. SEO Audit

**VERIFIED · PASS**　隔离副本 `2191c71` 上运行 `pnpm check:seo http://127.0.0.1:43138 https://webify.tools ../check:seo.json`，43.82 秒，退出码 0，失败数组为空。全量 HTTP 请求只发给本地 Nuxt 服务，生产域名用于构造预期 canonical 等绝对地址。下表历史列取自任务第 17 节，本轮列来自实际渲染和请求。五项数量均未变化。

| 检查 | 历史 | 本轮 | 验收依据 |
|---|---:|---:|---|
| 页面与语言组合 | 303 | 303/303 | 英文 63，其余语言各 60，全部 200 HTML |
| 重定向 | 512 | 512/512 | 不同来源，同源 301，保留测试参数，一跳到 200 |
| Sitemap URL | 295 | 295/295 | 逐条回访均为 200、自指 canonical、允许索引 |
| 无效地址 | 14 | 14/14 | 五语缺失工具和分类各 5，另有 4 个无效语言或路径，均为 404 |
| 站点 FAQ 的 SSR 问答 | 60 | 60/60 | 每种语言 5 组 12 问，答案在 HTML 内，初始折叠 |

### 20.1 索引范围与页面信号

**VERIFIED + CODE-CONFIRMED**　`scripts/check-seo.mjs:21–60,166–182` 先将 `app/pages` 文件与检查清单逐项比对。每种语言覆盖 44 个 ready 工具、8 个分类、7 个可索引内容入口，合计 59 × 5 = 295。另有 5 个 `refund-policy` 标记 noindex 且无 hreflang。英语短地址 `/mcp`、`/save-your-paper`、`/chinese-homework-printer` 返回 200 和 `index, follow`，即使带简体中文 cookie 也指向对应 `/en/…` canonical。上述 8 个额外地址均未进入 Sitemap。根路径带五种语言 cookie 均返回英文，旧 `/en/` 转到 `/`。

- **头部与正文**　`checkPage` 在 `scripts/check-seo.mjs:178–265,275–298` 验证每页一个本地化 Title、Meta Description、主内容 H1，标题层级连续且非空，语言与页面相符。原脚本按语言查重标题和工具描述。本次另按 Sitemap 筛选后，跨语言 295 个 canonical 的 Title、Description、H1 分别有 295 个不同值。去重不计指向同页的三个短地址。
- **分享与多语言**　`app/composables/usePageSeo.ts:6–66` 的 `usePageSeo`、`useLocaleHead` 对应 OG 标题、描述、类型、站名、规范地址、地区、图片及 Twitter summary 均通过 SSR 断言。每个可索引页面有 5 个语言 alternate 和指向英文的 x-default，另有 4 个其他地区的 OG 语言标签。分享图 `/og-share.png` 返回 200、image/png，文件签名及 IHDR 尺寸 512 × 512 与声明一致。
- **发现与索引**　实际 GET 的 `/sitemap.xml` 为 200、UTF-8 XML，295 个唯一 loc、1,770 条语言链接，与 SSR 一致。无重定向、404、noindex 或异常 Googlebot、X-Robots-Tag 禁止索引信号。本地 `/robots.txt` 为 200，允许通配爬虫访问根路径并指向 `https://webify.tools/sitemap.xml`。见 `scripts/check-seo.mjs:115–164,350–408`。注册表 coming 为 0，真实占位工具页检查 **NOT_APPLICABLE**。首页四个规划项没有可用 URL，`scripts/llms.test.mjs:51–63,77–98` 另用模拟状态验证排除规则。
- **历史地址**　`scripts/check-seo.mjs:301–348` 包括旧视频提帧、元数据移除、24 个 PNGDeer 路径变体、语言前缀和尾斜杠。旧 `/pdf-tools` 的 48 例覆盖目录及 merge-pdf、split-pdf、document-viewer 三个子路径。其余通配后缀未逐一实测，见 `app/utils/legacy-document-redirects.ts:33–46`。

### 20.2 搜索意图与独立工具说明

**VERIFIED + CODE-CONFIRMED**　44 × 5 个工具页均在首次交互前提供本地化用法。`scripts/lib/tool-editorial.mjs:8–25,64–83` 中，普通压缩与指定大小压缩各用独立文章，22 个工具用详细步骤或指南，其余 20 个直接比对简要用法。对易混淆入口按 `docs/TOOL_PAGE_SEO_GUIDELINES.md:19–35` 复核意图与输出。

| 相邻入口 | 主任务如何区分 | 证据 |
|---|---|---|
| Smart Print、Save Your Paper、Chinese Homework Printer | 共用 A4 排版引擎，分别强调多图拼版、比较纸张用量、作业排序与汉字可读性 | `app/components/smart-print/SmartPrintPage.vue:8–15,31–36`、`app/i18n/print-tools.ts:23–90` |
| 普通压缩、指定大小、调整尺寸 | 控制质量、尽量满足 KB/MB 上限、指定像素宽高。目标上限无法满足时可下载明确标注超限的最小结果 | `app/i18n/en.ts:447–461,479–492`、`app/i18n/target-size.ts:1–15` |
| PNG Optimizer、slimdeer | 前者无损处理静态 PNG，后者自动权衡体积与质量，还支持 APNG 和限定类型的 JPEG | `app/i18n/en.ts:541–552`、`app/i18n/pngdeer.ts:6–14` |

**UNKNOWN**　实际收录、查询重叠与排名表现需搜索引擎数据。FAQ、面包屑与声明边界见下节。

## 21. GEO and Discovery Audit

**VERIFIED**　本地生成物在重生成前已与源数据同步。隔离副本的 GEO 脚本通过 295/295 个 SSR 组合及 220/220 份工具说明，语言 5 种、工具 44 个，数量与任务第 18 节历史基线相同。**脚本只覆盖了 290 个 Sitemap 地址**，本轮另行补查其遗漏的 5 个站点 FAQ 地址。生产发现文件仍对应较早版本。

### 21.1 先校验，再生成

下列命令按本轮实际先后列出。前四行完成后才在隔离副本中运行包含写入步骤的 `check:geo`。入口见 `package.json:18–25`。

| 命令 | 秒 | 状态 | 证据与范围 |
|---|---:|---|---|
| `pnpm check:llms` 首次 | 70.59 | FAIL · ENVIRONMENT_ISSUE | 沙箱内嵌套 pnpm 解析包管理器依赖时报 `ERR_PNPM_LOCKFILE_WRITE_FILE`、`Operation not permitted`，尚未进入文档比对 |
| `pnpm test:llms` | 2.50 | PASS 9/9 | `scripts/llms.test.mjs:21–146` 覆盖清单、语言源、无效 URL、状态变化、MCP 边界、UTF-8、过期链接及离线 CLI |
| `pnpm test:geo` | 0.50 | PASS 4/4 | `app/utils/structured-data.test.ts:11–72` 覆盖网站实体、工具事实、面包屑及脚本转义 |
| `pnpm check:llms` 固定 pnpm 11.24.0 后复跑一次 | 1.93 | PASS | 两份已有文件与确定性生成结果一致，295 个唯一 URL。未改业务实现，未观察到内容断言偶发失败 |
| `pnpm check:geo http://127.0.0.1:43138 https://webify.tools ../check:geo.json` | 14.89 | PASS | 先生成并回读两个文本文件，再按 OAI-SearchBot 请求本地 SSR，退出码 0 |

**VERIFIED**　`scripts/generate-llms.mjs:5–23` 在 `--check` 时只读比对，默认写入并回读。隔离副本初始和重生成后的 SHA-256 清单逐项相同，`public/llms.txt` 为 `37db166a…e535c350`、`public/llms-full.txt` 为 `88feff0a…14f23bb0`，锁文件为 `5505657e…29ab207e`。完整摘要见第 6、8 节。两份本地 HTTP 响应均为 200、`text/plain; charset=utf-8`，分别 10,296 和 984,849 字节，与文件逐字节相等。未发现重生成掩盖的原始差异。

### 21.2 正文与结构化数据

**VERIFIED**　`scripts/check-geo.mjs:19–29,41–110,160–200` 以五语各 59 个页面为样本。同一页面可有多个实体。以下先列脚本结果，独立补测另述。

| 类型 | 实测数量 | 匹配规则与结果 |
|---|---:|---|
| WebApplication | 220 | 每个 ready 工具每语 1 份，名称、用途、URL、语言符合注册表及翻译 |
| BreadcrumbList | 275 | 出现面包屑导航时恰有 1 份，逐层名称、顺序、语言路径及当前页一致。首页、退款、Changelog、MCP 未匹配该导航 |
| FAQPage | 25 | 每语文档字段提取 4 问、文档元数据移除 8 问、Markdown 转 HTML 5 问、本地 LLM 硬件计算及 Android TV 各 7 问。合计 155 组结构化问答与本地化正文相符 |
| WebPage | 10 | About 与 MCP 各 5 份。MCP 页只有 WebPage，校验开发状态、计划、边界、示例、兼容性及 FAQ，无文件输入或表单 |
| WebSite | 5 | 仅首页，各语言使用同一站点标识。未出现脚本禁止的虚构评分、评论或搜索操作 |

**VERIFIED**　`checkToolEditorial` 在 `scripts/lib/tool-editorial.mjs:85–164` 按工具核对格式、限制、说明和关联链接。42 个通用页面逐项比对输入、输出、限制和隐私，2 个压缩页面检查专文、格式行为与用法。五语记录合计 755 条工具问答、400 条推荐、80 个共享指南章节，均按渲染出现次数统计。Crop Image 五语未记录 FAQ，规范未要求每页固定问答数或默认添加 FAQPage，见 `docs/TOOL_PAGE_SEO_GUIDELINES.md:287–314`。

**VERIFIED · 站点 FAQ 补测**　GEO 脚本列入五语 `/refund-policy`，遗漏五语 `/faq`。独立以相同 User-Agent 顺序 GET 本机 `/{locale}/faq?utm_source=geo-audit`，5/5 均为 200。lang、标题、描述、canonical、H1、导语、60 问及 80 段初始折叠答案全部匹配。每页恰有 1 份 BreadcrumbList，两级名称、位置、链接和实体标识均正确，符合 `app/pages/faq.vue:50–54,59–96`。计入补测后，共检查 295 个 canonical 和 5 个 noindex 样本，面包屑共 280 份。这里的 60 问与第 20 节为同一批内容。

**CODE-CONFIRMED**　建议将 GEO 正式样本改由 `app/utils/public-paths.ts:6–17` 的 `getIndexablePublicPaths` 生成，单列 noindex 样本。另需留意脚本的文本匹配范围。`scripts/check-geo.mjs:36,80–81` 的 `textContent` 去掉标签后仍保留脚本文字，JSON-LD 可能自行满足名称与用途的匹配。应改用 `scripts/lib/tool-editorial.mjs:45–50` 的 `visibleText` 检查主内容，并为仅在脚本出现的文案加反例。

### 21.3 发现文件与实际能力

**VERIFIED**　`scripts/lib/llms.mjs:74–155,196–212,390–438,459–493` 以注册表、语言源、真实页面文件和 Sitemap 渲染结果核对清单。本轮再按 canonical 分段，44 × 5 × 4 = 880 项输入、输出、步骤、限制与语言源逐一相符。简版 65 个不同 Markdown 地址包含 63 个正式页面和两个发现文件。全文 776 次链接，去重为 295 个正式页面、两个发现文件和一个获准引用的 slimdeer 上游地址。295 个 canonical 记录各出现一次，与本地 HTTP Sitemap 对称差为 0。

**VERIFIED · 生产 MISMATCH**　本地页脚（`app/components/site/Footer.vue:17`）、简版第 93 行、全文和 Sitemap 均可发现 MCP 介绍页，`scripts/llms.test.mjs:100–112` 确认其说明未宣告可用 API。生产两个发现文件与 `77e8eb6` 对应文件相同。生产 Sitemap 与生产全文各有 290 个 canonical，均缺五语 MCP，生产全文只含 7 个工具的 Story，本地为 10 个。生产 robots 另有 Cloudflare 具名爬虫限制。具体响应、哈希及差异见第 8 节。生产缺失的地址在本地可访问，不能据本地通过判断生产同步或爬虫已收录。

**CODE-CONFIRMED · 语义复核**　字符串相符仍有两处需要收窄的表述。后续应先改多语言源，再按 `docs/LLMS_GENERATION.md` 重新生成并复核。

- 五语站点 FAQ 说 JPEG/WebP 重新编码不复制原始元数据，漏述压缩未变小时下载原文件会保留元数据。工具自身已有提示。对照 `app/pages/image-tools/compress-image.vue:303`、`app/i18n/compress-image.ts:26` 与 `app/i18n/en.ts:193`、`zh-cn.ts:189`、`zh-tw.ts:189`、`ja.ts:189`、`es.ts:187`、`public/llms-full.txt:19`。建议在站点 FAQ 明确区分重新编码产物与原文件。
- 黑白转换英文用途称 “any picture”，实际仅处理静态 JPEG、PNG、WebP。SEO 描述已列明格式，宽泛用语仍进入 WebApplication、简版第 23 行和全文第 1054 行。见 `app/i18n/black-and-white.ts:6–16`、`app/utils/structured-data.ts:33–39`、`app/processing/black-and-white/image.ts:42–90`。

## 22. Worker and D1 Assessment

**VERIFIED**　`2191c71` 的默认构建能在本地 Worker 上提供 SSR、静态资源与公开统计。全新 D1 能迁移，业务 API 在本轮构建中关闭。测试使用 Wrangler 4.114.0、独立 HOME、`--local`、回环监听地址及两个专用临时目录，未接入远程绑定。

### 22.1 路由、开关与数据边界

| 层次 | 证据与结论 |
|---|---|
| 入口 | **CODE-CONFIRMED**　`nuxt.config.ts:43–52` 使用 Nitro `cloudflare-module`。Wrangler 的 `ASSETS` 指向 `.output/public`，Worker 入口为 `.output/server/index.mjs`。构建生成的 `_headers` 为版本化 FFmpeg、MediaPipe 和模型配置一年不可变缓存 |
| 公共 API | **VERIFIED**　实际 `.output/server/chunks/nitro/nitro.mjs` 路由表包含 `/api/stats/:tool`、`/api/tool-stats` 和框架图标资源 `/api/_nuxt_icon/:collection`。另有 robots 和 sitemap 路由。默认构建中未见账户、结账和回调 handler |
| 统计模型 | **CODE-CONFIRMED**　`server/database/client.ts:5–10` 从事件的 Cloudflare 上下文取 DB，经 Drizzle 连接。`server/api/stats/[tool].get.ts:10–35` 仅在 GET、ID 长度不超过 100 且命中 ready 工具时原子加一。计数不验证唯一用户，也不等于工具执行成功次数。`server/api/tool-stats.get.ts:7–21` 只返回 ready 工具的已存计数 |
| 业务开关 | **CODE-CONFIRMED**　`nuxt.config.ts:5–7,28,43–47` 用构建时 `NUXT_SERVER_API_ENABLED` 决定是否排除业务路由。Clerk 还要求两个构建配置项齐备，Creem 还要求单独启用支付。`server/services/users.ts:40–84` 的 `ensureLocalUser` 要求 Clerk 会话。`server/api/billing/checkout.post.ts:12–31` 先检查支付开关、会话、幂等键和价格代码。`server/api/webhooks/creem.post.ts:1163–1199` 验签后才登记事件。未对外执行登录、支付或回调 |
| 数据库范围 | **CODE-CONFIRMED + VERIFIED**　`drizzle.config.ts:3–6` 只选择 `server/database/schema/tool-stats.ts:3–7`。`server/database/schema/index.ts:31–780` 另有 13 个账户、支付、权益等表定义，当前迁移不创建这些表。因 `client.ts:3,10` 引入整个 schema，构建的服务端 `chunks/_/client.mjs` 仍含 14 张表定义，Wrangler dry-run 的 `index.js` 可见停用表名。公开 `_nuxt` JS 未检出抽查的 `billing_products`、`billing_orders`、`users_clerk_user_id_unique`。这是服务端体积与维护问题，无证据说明业务路由已启用。将来恢复业务 API 需另行设计和审查迁移 |

### 22.2 本地迁移与 HTTP 实测

**VERIFIED · PASS**　`pnpm db:check` 通过。`wrangler d1 migrations apply DB --local --persist-to ../backend/d1` 首次受沙箱监听限制报 `listen EPERM 127.0.0.1`，获准本地监听后在专用新库应用 `0001_tool_opens.sql` 成功。只读 `PRAGMA table_info` 与 SQL、Drizzle 定义及 `drizzle/meta/0001_snapshot.json` 对齐。唯一应用表是 `tool_stats`，三列均非空，`tool_id TEXT` 为主键，`open_count INTEGER` 默认 0，`updated_at INTEGER` 存 Unix 秒。迁移后行数为 0，未执行 seed。

本地以 `wrangler dev --local --ip 127.0.0.1 --port 8796 --persist-to <专用目录>` 启动本轮构建。下表来自已迁移库的 21 次请求和另一未迁移空库的 3 次请求。它们属于辅助验证，未按 24 个独立单元测试计数。

| 场景 | 请求与结果 |
|---|---|
| 初始化与过滤 | GET `/api/tool-stats` 返回 200 和 `{}`。未知工具 GET 返回透明 GIF，已注册工具 HEAD 返回 404，再读仍为 `{}` |
| 计数 | GET 两次 compress-image、一次 resize-image。每次 200、42 字节、GIF89a 1×1、no-store。批量读取为 `{"compress-image":2,"resize-image":1}`，带 `public, max-age=30, s-maxage=60`。浏览器拦截测试后再次查本地库，仍只有这两行及上述数值 |
| 已排除路由 | GET `/api/me`、`/api/billing/summary`、`/api/billing/history`、`/api/billing/orders/test-order`，以及空请求体 POST `/api/billing/checkout`、`/api/webhooks/creem` 全部 404。请求只发至已确认排除这些 handler 的模拟 Worker |
| SSR 与资产 | 英文 Compress Image、英文 Sensitive File Redactor、简中 Sensitive Text Redactor 均为 200，含 H1。后两页均有 `private, no-store, no-transform`、`no-referrer`。图标、FFmpeg 核心 JS、人脸检测模型和音量工具 SW 均 200。核心 JS 与模型实收一年不可变缓存 |
| 缺表降级 | 另一未迁移空库先后读取两次均 503、`no-store`、`{}`，中间的统计像素仍为 200 GIF89a。客户端未得到 SQL 错误详情 |

**VERIFIED**　仓库 `pnpm test:tool-stats` 同样在解除本地监听限制后通过，Node 报 7/7（含父测试）。`scripts/tool-stats.test.mjs:21–94` 另覆盖非持久化 D1、20 路并发增量、无效 ID、批量字段过滤和缺绑定行为。实际注册表没有 coming 工具，专项通过未注册 ID 验证过滤，未构造真实 coming 路由。

**DEPLOYMENT-CONFIRMED**　生产只读迁移记录显示 `0001_tool_opens.sql` 已应用，原始 `applied_at` 为 `2026-10-16 01:39:25`，元数据查询报告写入 0 行。未查询线上用户或统计数据。生产实际表内容、存量业务表和目前线上计数读写成功率为 UNKNOWN。证据在审计缓存 `prod/d1.json`、`backend/{schema-before,schema-after,worker-http,worker-error}.json`。

## 23. Privacy and Network Assessment

**结论**　所查文件处理链和合成样本支持本机处理的表述。正常浏览仍有站点资源、打开计数、页面分析等网络请求。第三方脚本在真实访客文档内的行为、边缘注入覆盖面和日志留存并未通过隔离实验验证。

### 23.1 数据如何流动

| 通道 | 代码与风险边界（CODE-CONFIRMED） |
|---|---|
| 用户文件 | `app/processing/worker-client.ts:36–69` 使用浏览器 Worker 消息和可转移对象传递数据。主线程以 Blob URL 预览和下载。文件内容、文件名和元数据可能显示在本页 DOM。检索业务代码中的 fetch、XHR、sendBeacon、WebSocket、表单、存储与错误上报，未找到把所选文件送往外部的主动上传路径。未逐字审计第三方库与所有 WASM 二进制 |
| 解析和静态资源 | `app/processing/pdf/loader.ts:61–71,85–110` 以字节副本读 PDF，本地加载 Worker、字库和 WASM，关闭 eval 与 XFA。`app/processing/video-mute/ffmpegClient.ts:69–101` 从本域取引擎，将媒体写入 Worker 虚拟文件系统。`public/face-blur-worker.js:2–16` 读本域模型和 MediaPipe。文件查看器使用隔离 iframe 与限制外部资源的 CSP（`app/components/document/DocumentSurface.vue:31–37`、`app/processing/document-viewer/surface.ts:30–44`） |
| 工具打开与统计 | `app/layouts/default.vue:10–12,23` 和 `app/components/tools/OpenPixel.client.vue:4–10` 在客户端挂载时按工具 ID 和时间戳请求 GIF，禁用 referrer。布局按路径重建，切换语言仍可能新增打开次数。44 个工具中排除两款敏感脱敏工具、QR、LLM 硬件计算器、Android TV，其余 39 个符合计数条件。`app/composables/useToolStats.ts:2–9` 客户端惰性读取总数，首页及分类页之外，`document-viewer.vue:22`、`word-counter.vue:11`、`file-text-count.vue:23` 也调用 |
| 分析与广告 | `app/plugins/analytics.client.ts:3–28,35–75` 在配置有效时插入 Google 脚本，页面事件传路径、标题、去掉查询串和片段的地址及来源。初访排除上述 5 个工具，另加文档字段提取、Markdown 转 HTML、调色板提取和目标体积压缩，共 9 个。初访命中排除页会提前返回，GA 插件自身在 SPA 导航时只设禁用标志，已加载脚本可留在原文档。另有 `app/middleware/sensitive-redactor.global.ts:1–7` 将从其他页面进入两款敏感脱敏工具的导航改为新文档。`app/pages/index.vue:39` 是 AdSense 账户元数据，`app/components/home/Sponsor.vue:12` 是普通外链，未检出主动请求广告的脚本或独立第三方错误上报 SDK |
| 浏览器状态与缓存 | `app/utils/locale-cookie.ts:1–7` 存语言。`app/composables/useRecentTools.ts:5–29` 最多保留 6 个注册路径。敏感脱敏工具按语言注册离线缓存（`app/processing/redaction/offline.ts:11,26–35`），`public/sensitive-redactor-sw.js:5–10,55–69` 过滤同源页面和指定静态资源。音量工具在站点根作用域注册，过滤特定页面和资源。两处均未看到将用户文件加入 CacheStorage 的逻辑 |
| 托管与诊断 | `wrangler.jsonc:27–33` 启用可观察性及 1% trace 采样。敏感文件和文本脱敏页面由 `server/middleware/sensitive-redactor-privacy.ts:3–13` 加载隐私响应头。该措施不能证明每个边缘节点或访问路径均无 Beacon。页面内加载的外部脚本具有访问页面 DOM 的能力。阻断真实 GA 后无法判断该脚本的实际自动采集行为 |

### 23.2 合成标记与离线复验

**VERIFIED**　以本轮 Worker、Chrome 159.0.8154.113 和独立上下文测试。只允许本机服务，拒绝外部解析并配置不可用的外网代理。拦截统计和外部脚本，仅音量测试允许同源 Service Worker。测试在文件名、纯文本正文、JPEG EXIF Make、MP4 comment 中嵌入合成标记。检查请求 URL、可见请求头和请求体、控制台、页面 dataLayer、localStorage 和 sessionStorage。下表取每场景最终一轮，资源数为 Playwright 所见的同源请求事件，含被拦截项。

| 场景 | 同源请求 | 拦截 GA 脚本 / 像素 / 批量统计 | 结果 |
|---|---:|---:|---|
| File Text Count，英文切日语 | 118 | 1 / 2 / 1 | 3 个英文词，切换后保留 3。像素请求触发两次 |
| EXIF Viewer | 102 | 1 / 1 / 0 | 界面确实读出合成厂商值 |
| Increase Video Volume | 122 | 1 / 1 / 0 | 分析成功，离线重载 FAIL |
| Decrease Video Volume | 122 | 1 / 1 / 0 | 分析成功，离线重载 FAIL |
| Sensitive Text Redactor 首访 | 100 | 0 / 0 / 0 | 仅验证初始页面请求 |

五个上下文均没有非 GET 请求、WebSocket 连接或上述标记命中。没有向 GA、广告商或生产站点发送样本。首次自编文本探针的标记含数字后缀，预期 3、实际 4。`app/processing/text-stats/analyze.ts:16–18,142–148` 明确把连续数字作为独立项。保留首败，改用纯字母的三词样本，同一断言通过，属于 TEST_SCRIPT_ISSUE。证据在审计缓存 `backend/network.json` 与 `backend/network-text.json`。外部脚本已拦截，本实验只能排除已观察路径的可见明文标记，无法证明所有输入和第三方执行环境均无外传。

**VERIFIED · FAIL · PRODUCT_BUG**　两个音量工具的在线样本都能测得 −21.8 LUFS。独立浏览器中 Service Worker 激活，两个 FFmpeg 资源均已缓存，但真实页面未进缓存，`CACHE_LOUDNESS` 回传 false，`data-offline-ready` 保持 false，断网重载均报 `net::ERR_INTERNET_DISCONNECTED`。此结果局限于离线预热和重新打开，不表示已打开页面的音量处理失败。截图见 `backend/offline-increase.png` 和 `backend/offline-decrease.png`。

**VERIFIED**　追加一次独立只读请求，[线上音量工具 Service Worker](https://webify.tools/video-loudness-sw.js) 返回 200、`text/javascript`、3,721 字节。与 `77e8eb6`、`2191c71` 的同名文件逐字节相同，SHA‑256 为 `5d9eeafe6176106f5152739d4d6e06f7e19ffbbde74fd8971663184ce0b8727d`。线上用户的离线重载影响为 INFERRED，未在线处理媒体。

**CODE-CONFIRMED**　`21c7cbe` 将两个页面迁到 `/{locale}/video-tools/{increase|decrease}-video-volume`（`app/data/tools.ts:70–71`）。`public/video-loudness-sw.js:3,26,47` 沿用 `2cd5c2b` 的旧路径，预热消息来源和页面请求均匹配失败。`app/composables/useVideoLoudness.ts:89–105` 让预热失败与处理解耦。建议只修正允许列表，保留同源及资源限制。用 `scripts/video-loudness.e2e.mjs:336–352` 和两条路由分别验证离线重载、重新输入、处理和结果下载。

**CODE-CONFIRMED · 文案差异**　隐私说明对 D1 的描述仅提到可选账户与账单，缺少现行的工具聚合计数和专用离线缓存说明。它还把 Clerk 密钥描述成部署必要条件，并称提供密钥即可启用模块。实际另需业务构建开关，且 `scripts/check-deployment.mjs:9–13` 对缺失的 Clerk 配置仅警告。对应文本见 `app/i18n/en.ts:1672–1704`、`zh-cn.ts:1666–1698`、`zh-tw.ts:1666–1698`、`ja.ts:1666–1698` 和 `es.ts:1664–1696` 的同名条目。建议按实测数据流同步五语描述，并单独核实 Cloudflare Beacon 的实际启用范围。没有据此认定文件外传。

## 24. Repository Hygiene

**VERIFIED**　按受追踪 blob 的未压缩长度，GitHub main 共 1,395 个文件、95,623,720 B（91.19 MiB），本地初始 HEAD 共 1,376 个、95,025,867 B。Git 对象 pack 72.40 MiB，另有少量松散对象，初始 .git 约 73 MiB。工作区依赖和本次证据不计入源码。全树按内容分 37 组重复文件，若每组只保留一份最多减少 3,439,385 B。`docs/audits` 单独有 25 组，可减 3,022,919 B。三处历史证据目录中共有 229 份图像、70,882,380 B。`public` 未发现相同 blob 重复，生成目录里两份相同 LICENSE 是单独问题，不应擅删授权信息。

| Path | Tracked | Count | Size (B) | Purpose | Recommendation |
|---|---|---|---|---|---|
| `.env` | 是 | 1 | 0 | 配置空壳 | 停止追踪，保留示例，检查历史与忽略规则 |
| `.dev.vars` | 否 | 0 | 0 | 本地 Worker 变量 | 继续忽略，保留示例 |
| `.playwright-cli/` | 是 | 85 | 988,583 | 历史 UI 快照与截图 | 脱敏归档后移出源码，增加忽略 |
| `.scratch/` | 是 | 5 | 5,061 | 临时文档与 Playwright 探针 | 筛选有用测试再迁移，忽略草稿 |
| `.cache/` | 否 | 0 | 0 | 本轮副本与证据 | 已忽略，按保留期管理 |
| `output/` | 是 | 2 | 389,645 | 首页分类截图 | 迁出或明确改成基准图 |
| `coverage/` | 否 | 0 | 0 | 覆盖率产物 | 已忽略 |
| `.output/` | 否 | 0 | 0 | Worker 构建 | 已忽略 |
| `.nuxt/` | 否 | 0 | 0 | 中间产物 | 已忽略 |
| `.wrangler/` | 否 | 0 | 0 | 本地状态 | 已忽略 |
| `.workbuddy-ai/` | 是 | 3 | 8,248 | 编辑器辅助 | 已忽略但仍追踪，复核用途 |
| `docs/audits/` | 是 | 533 | 81,316,729 | 历史回归证据，含录制产物 | 保留摘要、校验值与必要样本，其余压缩归档 |
| `docs/mcp/` | 是 | 6 | 271,682 | 项目阶段记录 | 保留，标明历史日期和关联版本 |
| `public/` | 是 | 27 | 5,003,578 | 产品静态资产 | 保留运行依赖与许可证 |

### 最大 20 个受追踪文件

| 路径 | 字节 |
|---|---|
| `public/vendor/pngdeer/e7446d6e/pngdeer_wasm_bg.wasm` | 1,973,072 |
| `public/llms-full.txt` | 984,849 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/release-downloads/multi-sheet.xlsx-phase3-fictional-private-multi-sheet.redacted.xlsx` | 720,951 |
| `docs/audits/sensitive-redactors-review-2026-10-31/release-downloads/multi-sheet.xlsx-phase3-fictional-private-multi-sheet.redacted.xlsx` | 720,951 |
| `docs/audits/video-trimmer-2026-11-01/ja-completed-320.png` | 572,649 |
| `docs/audits/sensitive-redactors-review-2026-10-31/ja-file-320.png` | 571,096 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/ja-file-320.png` | 571,092 |
| `docs/audits/sensitive-redactors-phase2-2026-10-30/ja-file-320.png` | 559,589 |
| `docs/audits/video-trimmer-2026-11-01/ja-processing-320.png` | 543,503 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/release-downloads/large-csv.csv-phase3-fictional-private-large-csv.redacted.csv` | 537,900 |
| `docs/audits/sensitive-redactors-review-2026-10-31/release-downloads/large-csv.csv-phase3-fictional-private-large-csv.redacted.csv` | 537,900 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/en-file-1440.png` | 521,130 |
| `docs/audits/sensitive-redactors-review-2026-10-31/en-file-1440.png` | 521,130 |
| `docs/audits/sensitive-redactors-phase2-2026-10-30/en-file-1440.png` | 509,302 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/en-file-1366.png` | 508,310 |
| `docs/audits/sensitive-redactors-review-2026-10-31/en-file-1366.png` | 508,293 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/zh-tw-file-320.png` | 498,412 |
| `docs/audits/sensitive-redactors-review-2026-10-31/zh-tw-file-320.png` | 498,389 |
| `docs/audits/sensitive-redactors-phase2-2026-10-30/en-file-1366.png` | 497,576 |
| `docs/audits/sensitive-redactors-phase3-2026-10-31/en-file-768.png` | 493,903 |

**CODE-CONFIRMED**　`.gitignore:1–36` 已覆盖 Nuxt、依赖、生成资源、Wrangler、日志、coverage、CodeGraph 和部分编辑器。缺少 .env 本身、.playwright-cli、.scratch 和 output 的匹配，已忽略 .workbuddy-ai 仍有历史受控文件。空 .env 是未来误提交配置风险，本轮没有认定存在凭据泄漏，也没有读取个人配置内容。`*.log` 又误排除必要测试夹具。建议单独列举允许提交的非敏感样本，归档前核查引用和基准用途。`.openidea/` 为审计前已有未跟踪目录，归属未知，保持原样。

**CODE-CONFIRMED**　`README.md:1–15,19–30` 仍以 “Nuxt SaaS Starter” 开头，沿用已移除 PDF、通用主页和模板初始化的叙述，与当前文档工具和公开页面不符。`nuxt.config.ts:59` 也保留模板默认名称和描述。当前工具的实际 SEO 见第 20 节，没有将这些默认值直接当作线上标题。`README` 仍有可用的迁移与部署说明，建议保留，另补充实际工具、主线验证、MCP 边界、版本回退和日期规则。`docs/audits/` 主要承载旧图像、下载物和执行快照，本次全项目正式报告保存在 `docs/` 根目录。

## 25. CI/CD Assessment

**VERIFIED**　隔离快照单独执行 `node --env-file-if-exists=.env scripts/check-deployment.mjs` 退出 0，脚本报告公开计数启用、业务 API 排除。另行核对构建及 dry-run 结果。只读检查和 dry-run 都不会切流。本次未执行真实部署或回滚。

**CODE-CONFIRMED**　`README.md:132,164` 说明 dry-run 范围及回退计数器时保留已有表的策略。现有发布脚本未定义应用版本回退时如何核对 API、资产与 D1 的兼容性。最低成本的起点是让 Pull Request 检查无生产凭据即可执行，独立保存失败详情。再复用同一构建产物做发布前确认，避免测试结束后重新构建引入差异。上线凭证至少应包括最终 Git 树、构建参数摘要、产物摘要、Worker Version、Deployment、流量、北京时间及上一稳定版本。

**VERIFIED**　对 `2191c71` 的受追踪文件检查未发现 `.github/workflows/`、GitLab CI、Jenkinsfile、CircleCI、Travis、Bitbucket Pipelines、Buildkite、Azure Pipelines、Drone 或 Gitea workflow。GitHub 连接器按 main SHA 与 push 事件查询为 0 次。另用 `gh api repos/webszy/webify.tools/actions/workflows` 和 `actions/runs` 读到总数均为 0。**UNKNOWN**　Cloudflare Workers Builds 针对该服务的触发器只读接口返回 403，无法据此确定 Git 集成是否启用。十次部署的来源均为 Wrangler，该字段无法区分个人终端和自动化任务。

**CODE-CONFIRMED**　`package.json:65–71` 将发布前检查、构建、Wrangler 发布串联。数据库迁移与 seed 为独立命令。`scripts/check-deployment.mjs:6–21` 会阻止 DB ID 缺失、非有效 HTTPS origin 或两个 URL 不一致，业务 API 启用时的占位 ID、环境与登录配置部分仅警告。该脚本不验证远端实际迁移、分支与工作树、测试结果、产物来源或部署后页面。`deploy:check` 仅构建和 dry-run，未调用上述配置检查。README 第 109、124–132 行单独描述迁移与发布。当前脚本未强制附 Git SHA、未记录产物摘要，也未提供自动回滚或上线后对照。已有版本历史可供以后经授权选择回退目标，需另行核实绑定、资产与数据库兼容性，本轮未做回滚演练。

**INFERRED**　建议恢复 MCP 前先建立最小 CI。可先复用现有脚本，按以下五个阶段逐步增加检查。第一步只需一个只读 workflow、固定 Node 与 pnpm、锁文件安装和测试报告归档，不需要生产凭据。对已知失败保留可见的失败详情，不修改断言。后两步应在具备明确发布授权、环境保护与人工审批后再接入。

| 阶段 | 最小验证或控制 |
|---|---|
| Pull Request | 依赖冻结安装，lint、typecheck、单元和受影响专项，核查 llms 同步 |
| main | 完整专项、隔离 D1 迁移、SSR SEO/GEO、构建与 Worker dry-run，归档首败 |
| Release | 用固定 Chrome 做关键下载和多语言矩阵，核对隐私请求，记录干净 commit 与产物摘要 |
| Production Deployment | 经审批以同一产物发布，记录版本、Deployment、流量、变更单、上一个可用版本，分离 D1 变更 |
| Post-deployment | 低频只读检查域名、版本、关键 HTML/JS、Sitemap 及 llms 摘要。偏差应阻断继续放量，人工评估回滚 |

## 26. Changelog and Token Usage

**CODE-CONFIRMED**　远端 `AGENTS.md:54–73` 与本地旧规范有关键差异。按远端规则，完成后先报告，用户明确指定才登记。公开日期取首次成功生产部署的北京时间，未上线的已授权项目可以暂存。重复部署或回滚不改首发日。`2191c71` 更新登记流程，`ebb05dd` 改动 AGENTS 和 `app/data/changelog.ts:15–24`，把 slimdeer 更名从 12 月 12 日移至 12 月 13 日。功能提交 `77e8eb6` 本身在 12 月 12 日。仅凭这次日期修订仍无法证明每一条历史记录对应的首次生产部署。尤其要区分旧规则 `084982d` 下的 UTC 提交日期与后来的上线日期。历史记录在缺少版本映射时保持 **UNKNOWN**，本轮未改写数据。

**VERIFIED**　以 `app/data/changelog.ts:14–249`、`app/data/token-usage.ts:15–170` 为输入，实际调用 `summarizeChangelog` 复算并核对引用。共 27 条更新，含新增 16、改进 10、修复 1，分布在 11 天。`docs/changelog-pending.json:1–4` 的 entries 和 tokenRecords 均为空，无积压。22 个唯一 TokenRecord 产生 24 个关联，24 个关联目标互异，没有未知 ID、重复引用、跨日共享或重复累计。唯一的一对多记录覆盖 11 月 21 日两个 PDF 转换工具和 Palette Extractor，数值为空。17 份非空用量的数值组合互异，未独立复核其原始遥测来源。去重和未归属逻辑见 `app/utils/changelog.ts:18–32,44–98`。

| 类别 | 条数或值 | 解释 |
|---|---:|---|
| 可归属更新 | 17 | 17 份非空用量，每份计一次 |
| 有记录但用量未知 | 7 | 5 份 null 记录，含上述三工具共享项及目标大小压缩、Markdown、Face Blur、Sprite 首发 |
| 未关联记录 | 3 | smart-print、save-your-paper、chinese-homework-printer 的首发 |
| 已知 Input | 187,837,447 | 已包含缓存输入 |
| 其中 Cached | 183,904,640 | 未缓存输入 3,932,807 |
| 已知 Output | 838,781 | 与 Input 相加 |
| 可归属 Total | 188,676,228 | 页首显示 188.68M，仅为已登记历史用量，不能用于推算本次审计 |

**VERIFIED**　在隔离 dev 逐语言读取 `/{locale}/changelog?date=2026-12-13` 和 `?date=2026-11-20` 共 10 份 SSR。页首均显示 27 条更新、188.68M、11 天。12 月 13 日只显示 slimdeer 更名，合计 11,998,431。11 月 20 日显示 9 条，只有 6 条有用量，合计 128,841,106。日期选择见 `app/utils/calendar.ts:1–16,47–66`，按上海时区求当天，再按日历键显示日期，内部 UTC 格式化不改变选中日。

- **P2，VERIFIED**　五种语言的页面说明和 SEO description 仍向读者说明按代码提交日统计，而且描述只提新增工具。日期口径与页面实际的改进和修复条目均需校正。来源为 `app/i18n/changelog.ts:28,48,79,99,127,147,175,195,223,243`，页面使用点为 `app/pages/changelog.vue:75,98`。连带影响 `scripts/lib/llms.mjs:356` 输出的 `public/llms-full.txt:493,3272,6051,8830,11609`。后续应同步修订五语及相关提示，重新生成并语义核对。现有 `scripts/changelog.e2e.mjs:53–79` 对标题、链接和条目数的断言不能自动发现该偏差。
- **P3，VERIFIED**　11 月 13、19、20、21 日及 12 月 5 日均被标记为不完整。没有任何数值的日期展示横线，11 月 20 日有部分数值，页面仍显示“Total Tokens”且没有不完整提示。`app/pages/changelog.vue:152–165` 仅展示跨日未归属及已知共享提示，未使用 `day.incomplete`。建议明确标注“已记录部分”，缺失量保持未知。

本地 `561fe5e` 另登 `heic-to-jpg-story` 及对应 TokenRecord，未计入以上远端合计。审计自身未登记、未暂存，也未触发发布。

**VERIFIED**　注册的 `pnpm test:changelog:browser` 另通过 55 组 SSR 语言日期、20 组布局和 2 个时区。生产与 main 记录数及首次上线时间见第 7–8 节。没有将本次审计写入公开 Changelog 或 TokenRecord。

## 27. Complete Issue Register

本轮按独立原因和可独立验收的改动编号。同一 XLSX 误判触发的四条测试只计一个问题。同一个旧路径在 SW 和独立校验脚本中的失效对象不同，拆开记录。P0 表示有错误交付路径，P1 为重要版本或核心格式阻断，P2 为局部使用和工程风险，P3 为文案、诊断与优化。以下为审计建议，均未在本轮实施。

| ID | Priority | Module | Issue | Evidence | Impact | Recommended Fix | Verification |
|---|---|---|---|---|---|---|---|
| REC-001 | P0 | 生产压缩 | 改质量后两处仍交付旧文件 | VERIFIED 第 17.2 节 同哈希旧模块，65→73 仍为 25,904 B | 用户可能把 65 当 73 交付。真实线上事件 UNKNOWN | 优先选取 main 已修保护作为受控修复候选，核验实际发布模块 | 主入口、弹窗过期均 0 事件，65 和 73 重算正确，原件不变 |
| REC-002 | P1 | 发布版本 | #57 与 GitHub main 功能不一致 | DEPLOYMENT-CONFIRMED 第 7 节，VERIFIED 第 8 节 | MCP 六路径、页脚、v1、3 个 Story 及发现资源等缺失 | 确认期望发布范围及干净树，保留版本映射 | 版本、JS、SSR、五语 Sitemap、两份 llms 逐项比对 |
| REC-003 | P1 | 文档元数据 | 普通 SheetJS XLSX 被拒为宏 | VERIFIED 第 16 节，4 个测试和双环境 UI | 合法输入无法清理 | 在解析部件及关系后判定未使用的默认类型，保留危险内容拒绝 | 两种生成器与危险成员对照，复跑 28 项及全 E2E |
| REC-004 | P2 | 文档元数据 | 加密 PDF 被归入损坏 | VERIFIED 第 16 节，两种样本 | 用户错误排查，仍安全拒绝 | 统一库异常分类，禁止绕开加密检查 | 加密、损坏、正常、签名样本分开验证 |
| REC-005 | P2 | Git | 基线分叉，审计中另出现三处合并冲突 | VERIFIED 第 3–5、32 节 | 当前工作树无法代表验收版本，HEIC Story 与登记可能丢失 | 由合并负责人保留双方成果与 stash，按最新规则处理登记 | 无冲突、查五语 Story、重算发现和登记并复测最终树 |
| REC-006 | P2 | Video Loudness | SW 仅认可旧页面路径 | VERIFIED 第 23 节，双向断网重载失败 | 已完成在线处理也无法确认离线就绪 | 同步允许路径，保持同源及资源范围限制 | 两个入口都断网重载、分析、处理、导出 |
| REC-007 | P2 | Sensitive File Redactor | 禁用 HTTP 缓存后离线 TXT 首扫失败 | VERIFIED 第 14.3 节，Worker ERR_ABORTED | 特定缓存条件下无法离线处理 | 核查专用 Worker 的实际加载和就绪提示 | HTTP 缓存开启和禁用两组均完成九格式扫描 |
| REC-008 | P2 | 测试夹具 | 干净检出缺少 sample.log | VERIFIED 第 13 节，ENOENT，补齐后通过 | 单测、格式审计和交互验收不可直接复现 | 白名单保留合成样本或在测试前按清单确定性生成 | 新检出比对摘要，44/44、18/18、两个离线入口 |
| REC-009 | P2 | 音量发现测试 | 断言未带 video-tools 分类 | VERIFIED 第 14.1 节，脚本第 15 行 | 后续发现检查被提前截断 | 从当前正式路径验证 10 页，同时单测旧路由 | 与 SEO、GEO、Sitemap 对照 |
| REC-010 | P2 | 测试环境 | 静音固定 canonical，脱敏依赖模拟分析及安全上下文剪贴板 | VERIFIED 第 14.1 节，调整本机参数后通过 | 同一套默认命令产生误报 | 显式声明测试 origin、模拟脚本前提及安全隔离 | 无真实第三方请求，独立配置下各自复跑 |
| REC-011 | P2 | SVG Animation 测试 | 离线导出时同时切断原页面清单请求 | VERIFIED 第 14 节，Worker 端离线控制台报错 | 功能断言已执行，整套验收不稳定 | 明确导出文档与原页面的网络作用域，保留零意外请求检查 | 两个文件离线运行，主页面无无关网络错误 |
| REC-012 | P2 | 视觉基准 | 2 个套件硬编码本机模板路径 | VERIFIED 第 14 节，DEPENDENCY_ISSUE | 其他环境无法做基准比较 | 确认模板授权与固定版本，参数化输入和服务地址 | 干净环境下完整对比，无忽略项 |
| REC-013 | P2 | CI | GitHub 无 Workflow 和运行记录 | VERIFIED 第 25 节，其他托管触发器 UNKNOWN | 版本、格式和夹具问题可跨提交保留 | 先建立无生产凭据的 PR / main 检查 | 用已知失败验证会拦截，归档首败 |
| REC-014 | P2 | CD | 缺少强制源码、产物、部署及回退关联 | CODE-CONFIRMED 第 7、25 节 | #57 有注释补丁但不能证明整树相等 | 记录最终树、制品摘要及版本，明确 D1 兼容回退步骤 | 在非生产做发布与回退演练、只读上线核对 |
| REC-015 | P2 | 隐私说明 | 工具计数、离线缓存与 Clerk 条件描述不全 | CODE-CONFIRMED 第 23 节 | 数据使用告知存在偏差 | 按实际默认配置同步五语，并核对注入条件 | 使用合成标记复核页面、网络、D1 与文字 |
| REC-016 | P2 | 压缩 FAQ | 全站 FAQ 未说明未变小时可能交付含原始元数据的原件 | CODE-CONFIRMED 第 21 节，VERIFIED 第 19 节 场景 02 | 用户可能误判元数据已清除 | 同步条件到站点 FAQ 及生成文本 | 分别用 compressed、unchanged 样本比对五语 |
| REC-017 | P2 | Changelog | 五语正文、SEO 与发现文本仍称按提交日期、仅含新增 | VERIFIED 第 26 节 | 发布时间和变更范围易误读 | 对齐首次生产成功的北京时间及真实类别 | 以 slimdeer 和一条修复记录核查页面与 llms |
| REC-018 | P2 | 仓库配置 | 空 .env 被追踪且未忽略 | VERIFIED 第 24 节 | 后续本地配置误提交风险，未证实泄漏 | 授权后停止追踪真实配置，保留脱敏示例 | 新工作树写入占位配置后不出现在待提交项 |
| REC-019 | P2 | 工程卫生 | 历史截图、下载、草稿与编辑器产物被追踪 | VERIFIED 第 24 节，历史审计文件约 81 MB | 扩大克隆和审核范围 | 先区分引用、合法基准与临时文件再归档 | 比较清单和体积，回归脚本引用有效 |
| REC-020 | P2 | GEO 测试 | 固定清单漏五语 FAQ，正文匹配可能包含脚本 | VERIFIED 第 21 节，本轮已补测 | 脚本总数相同仍可能漏页或误判 | canonical 与 noindex 分列，限定可见正文 | 295 个 canonical 集合相等，移除正文负例应报警 |
| REC-021 | P3 | Token 展示 | 部分日期已知总量缺不完整提示 | VERIFIED 第 26 节 | 低估实际用量 | 使用已有 incomplete 状态标注 | 比较 11 月 20 日和完整日期 |
| REC-022 | P3 | 术语 | MB 与 MiB 混用 | CODE-CONFIRMED 第 9 节 | 文件大小临界值解释不一 | 按真实字节阈值统一 | 五语及边界输入校验 |
| REC-023 | P3 | 黑白转换 | 英文用途对适用格式表述过宽 | CODE-CONFIRMED 第 21 节 | 发现文本预期偏差 | 明确支持的静态格式 | 比对页面、结构化数据及两份 llms |
| REC-024 | P3 | 文档 | README 和默认配置仍有 SaaS 模板描述 | CODE-CONFIRMED 第 24 节 | 新维护者可能误判断产品与开关 | 更新当前基线和操作说明 | 新检出按说明完成检查 |
| REC-025 | P3 | Bundle | 大分块、多个 Worker 边界携带相似库 | VERIFIED 第 11 节 | 可能增加按需传输和解析开销 | 先测实际路由下载，再决定拆包 | 对比首次访问、二次访问和压缩尺寸 |
| REC-026 | P3 | 本地测试 | 预构建、传输尾部、临时 Worker 及退出时序影响验收 | VERIFIED 第 14–17 节，部分根因 UNKNOWN | 长时间回归偶发失败或等待 | 固定启动顺序、健康检查、结果快照、等待网络收尾 | 冷启动与预热分列，检查结束后的异常计数 |
| REC-027 | P3 | 服务端 | 默认关闭的业务仍保留表定义与条件入口 | CODE-CONFIRMED 第 22 节 | 未来误开启与迁移范围不符 | 业务开关与迁移范围联动校验 | 隔离环境验证启用前置条件与关闭时 404 |

## 28. Unverified Items and Blockers

| 状态 | 缺口 | 要补的证据 |
|---|---|---|
| UNKNOWN · PERMISSION_ISSUE | Workers Builds 触发器接口 403 | 持有读取权限的维护者核验 Git 绑定、分支和构建事件。没有据此推断自动发布已关闭 |
| UNKNOWN | #57 的构建树、所有版本与源码映射，线上全部浏览器路径 | 保留最终树及制品摘要，受控验收候选，发布后按版本作静态核对。未使用线上真实文件或执行下载 |
| UNKNOWN | 生产实际用户影响、计数成功率、日志留存、完整缓存及 Beacon 注入 | 仅有 HTTP 样本和迁移元数据。需另行授权的配置与合规观测，不能外推线上全部数据流 |
| BLOCKED · DEPENDENCY_ISSUE | 两套视觉基准无法启动 | 恢复版本确定且可合法使用的参考和样式，重新执行原对照 |
| FAIL 导致尚未覆盖 | 文档元数据脚本 XLSX 后的步骤、音量离线处理、音量发现后段 | 保留首个失败断言并在修复后从头重验，不把独立探针当作原脚本通过 |
| UNKNOWN | 冷缓存自然驱逐、长跑时序底层原因、X 帖正文 | 真实缓存生命周期和多浏览器对照，依赖加载及进程退出日志，原始公开引用 |
| NOT_APPLICABLE | 真实账号、设备命令、广告、支付、外部 MCP 客户端、实际发布与回退 | 超出本轮授权。对生产从未进行注入、上传、真实交易、写库或压力测试 |
| UNKNOWN | 正在整合的本地工作树 | 当前未解决冲突，只有独立 main 快照经过完整验收。合并后的树须重新验证 |

## 29. Recommended Recovery Roadmap

以下为建议，未自动启动下一阶段。

1. **优先控制错误交付并确认发布基线。** 保留本地 HEIC 工作和旧 stash，先明确由谁处理当前合并。以可追溯的干净提交准备最小压缩修复候选，核对两处下载、回退原件、重算与授权失败，再在同一构建物上比对生产特征和回退方案。紧急修复与全站积累功能的发布范围需独立决策。
2. **恢复文件格式和离线可靠性。** 优先让合法 XLSX 与加密 PDF 的分类正确，维持安全拒绝。同步恢复合成夹具，修复两种音量页 SW 路由和发现脚本，验证脱敏离线 Worker、脚本时序与可移植性。验收要求原专项从头结束，清单中断的后续分支都获得直接证据。
3. **把上述验证固定到 CI 再推进 Phase 3。** 首批检查固定工具链和构建参数，保留首次失败与独立计数，校验最终树、发现产物和真实部署记录。将第 30 节的请求隔离矩阵作为下一阶段准入项，不直接接通生产发布。

## 30. MCP Phase 3 Readiness

**READY_WITH_LIMITATIONS（INFERRED）**　可以基于已核验的 `2191c71` 设计并隔离开发 Agent Mode，首个验证对象限定为 Compress Image。当前不具备开放生产自动化或自动发布的条件。生产 #57 的压缩模块仍允许交付旧结果，线上缺少 Contract v1。现有本机 SDK 通过拦截隔离网络，页面自身没有实施 Agent Mode。`app/agent/tools/compress-image.ts:18–29` 已明确标记其支持边界。

### 30.1 需要控制的入口

以下为 **CODE-CONFIRMED** 的现状及后续建议。本轮未新增开关、路由或服务。

| 位置 | 当前风险 | 建议 |
|---|---|---|
| SSR 与 Cloudflare | `nuxt.config.ts:43–64`、`app/app.vue:1–8` 使用共享渲染与布局。`server/middleware/sensitive-redactor-privacy.ts:3–13` 仅保护两个脱敏页。第 8 节的公开样本未发现 Beacon 注入，其他边缘条件仍为 UNKNOWN | 在首个 HTML、预加载及客户端插件执行前确定模式。核对边缘规则与实际响应，按模式隔离 HTML 缓存或禁用缓存。保留可共用的版本化静态资源。模式标记只用于减少副作用，不能代替文件授权或鉴权 |
| GA 与广告 | `app/plugins/analytics.client.ts:17–47,51–75` 会加载 Google tag 并监听就绪与换页。Compress Image 不在豁免集合。`app/pages/index.vue:39`、`public/ads.txt` 为广告声明，`app/components/home/AdPlacement.vue:5–15` 和 `Sponsor.vue:6–14` 为预留展示与链接，未见主动投放 | 模式判断必须早于脚本插入、预连接及事件排队。跨模式新建干净文档。`app/middleware/sensitive-redactor.global.ts:1–7` 已在从其他页面进入两款脱敏工具时采用整页导航，可参考其边界 |
| Open Pixel 与批量统计 | `app/layouts/default.vue:10–24`、`app/components/tools/OpenPixel.client.vue:4–10` 按路径重挂像素，可能写 D1。`app/composables/useToolStats.ts:2–9` 的五处调用包括首页、分类、文档查看、文本和文件计数。第 23 节实测切换语言可再次触发像素 | 统一控制像素组件及统计读取。在调用前阻止请求。分别记录尝试数与实际发送数，不能把拦截成功算作页面主动静默 |
| 语言、导航与缓存 | `nuxt.config.ts:10–23` 以工具 ID 复用工作区。`app/middleware/locale.global.ts:6–27` 处理别名、重定向与语言偏好，`app/utils/locale.ts:25–43` 保留查询串与片段。音量与脱敏工具各有 Service Worker | 同模式换语保留有效输入和结果，切换模式时隔离临时浏览器状态。覆盖重定向、历史返回和旧缓存。执行专用地址不得进入公开 Sitemap、llms 清单或改变既有 canonical（`app/composables/usePageSeo.ts:46–65`） |
| Header 与 Dockbar | `app/components/site/Header.vue:8–30,41–64`、`app/components/home/Dockbar.vue:17–21,77–90,301–315,360–376` 使用站内链接，可能触发资源预取。未见两者直接请求统计。`app/plugins/recent-tools.client.ts:1–11` 会恢复并记录最近路径 | 审核入口链接与菜单预取，按执行所需限制额外资源，避免读写个人浏览器的历史和语言偏好。不要将图标、懒加载模块和统计请求混计 |

### 30.2 最小验收矩阵

**INFERRED**　下表是后续验收条件，尚未作为 Phase 3 实现运行。在隔离环境启用正常的分析配置并以假资源接收请求，另用浏览器网络白名单兜底。全程不访问真实广告、GA 或远端计数。

| 场景 | 通过条件 |
|---|---|
| 普通模式对照、执行模式直达与刷新 | 先查 SSR HTML、Link 与响应头，再查水合后请求。普通对照可观察预期假请求。执行模式的 GA、广告、Beacon、打开像素及批量统计请求尝试均为 0，临时 D1 计数不变 |
| 进入和退出、导航与错误 | 覆盖首页、分类、Dock、Header、SPA、别名 301、404、前进与后退。跨模式不继承第三方脚本，普通模式可恢复。模式意外丢失时在选文件前停止 |
| 语言与视口 | Compress Image 复跑五语 × 四视口。换语后保持当前有效结果，已失效结果不得恢复，两个下载入口行为一致。再次确认像素请求为 0 |
| 缓存与出站 | 普通先访问、执行先访问两个方向均测冷缓存与热缓存，覆盖 Service Worker 已注册和无注册的情形。验证 SSR、缓存返回和实际脚本一致，文件名、内容及元数据合成标记不进入请求或日志 |
| 授权与结果交付 | 宿主逐项验证文件选择授权、网络限制、唯一工作区、版本及执行 ID、控件读回、下载事件、排他保存、磁盘回读与图像解码。覆盖 65→73→65、取消、替换、同名冲突、未知版本及下载失败。过期交付和原件覆盖均为 0 |

**进入下一步的条件**　先确认开发基线并建立能保留首败的基础 CI。发布前须解除旧结果交付风险、复核所选构建与部署版本的对应关系，并在获准的等效边缘环境验证上述隔离条件。复用 `scripts/mcp-poc/compress-image-contract.mjs:69–90,240–264` 及 `local-session.mjs:103–145,230–278` 做宿主校验。缺少必要能力时终止交付。Playwright MCP、Chrome DevTools MCP、WebMCP 和 Remote MCP 的支持结论需各自取证。

## 31. Test Commands and Evidence Index

以下是本轮执行方式与复核入口。证据路径相对于项目下已忽略的 `.cache/project-recovery-01/`。`main/` 为导出的远端快照。临时脚本只服务本次复核，未加入项目或发布包。全部决定所用数据已在本文展开，原始记录无需随报告外发。

| 用途 | 实际入口或等价复核命令 | 辅助证据 |
|---|---|---|
| Git 快照 | `git status --short --branch`、`git remote -v`（只保留脱敏仓库名）、`git branch -vv`、`git rev-parse HEAD`、`git diff --stat`、`git diff --cached --stat`、`git fetch origin`、`git ls-remote --heads origin` | `remote-log`、`local-log`、`tree`、`local-tree` |
| 历史及分叉 | `git log -30 --date=iso-strict --pretty=format:"%h %ad %s"`，分别读取 HEAD 和 origin/main。`git rev-list --left-right --count HEAD...origin/main`、`git merge-base HEAD origin/main`、`git cherry -v origin/main HEAD` | 第 3–5 节，末次另核对 MERGE_HEAD、冲突路径和两种 diff |
| 隔离准备 | `git archive origin/main` 导出到独立目录，`pnpm install --frozen-lockfile`，仅使用仓库声明版本 | `install*.log`、`before`、`after`、`inventory.log` |
| 工程检查 | 第 11 节五条命令。另行执行 `node --env-file-if-exists=.env scripts/check-deployment.mjs` | `build.jsonl`、`logs/{lint,typecheck,build,db:check,dryrun}.log`、`dry/` |
| 本地服务 | `pnpm dev --host 127.0.0.1 --port 43138 --no-fork`，`pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8787 --inspector-port 9297 --persist-to ../chrome-state --var NUXT_PUBLIC_GA_MEASUREMENT_ID:disabled --show-interactive-dev-session=false` | `dev.log`、`worker.log`、`worker2.log`。特殊环境在第 14 节单列 |
| 套件与命令 | 第 12–14 节完整命令表。MCP 使用 `WEBIFY_TEST_PORT=43138`。通用 Chrome 入口附加缓存下 `guard.cjs`，只允许回环和独立输出。主流程工具可见性按 `smoke.mjs` 的四档规则采样 | `reg.json`、`unit.jsonl`、`fix.jsonl`、`browser.jsonl`、`mcp.jsonl`、`focus.jsonl`、`logs/<套件名>.log`、`evidence/<套件名>/` |
| 全站和内容 | `smoke.mjs`、`inventory/recompute.mjs`、`inventory/ssr.mjs` 及原 Tool Content 脚本 | `smoke.json`、`smoke-network`、`inventory/{data,ssr,changelog}.json`、`evidence/tool-content.work2/report.json` |
| 回归与契约 | 第 12、17、19 节。Viewer 单项重跑以 `--matrix document-viewer` 指定，传输诊断另加等待 | `main/.cache/mcp-phase15/{tools-cLHlu1,tools-HUTyNU,tools-g4Rift,locale-pbhvda}/results.json`、`main/.cache/mcp-phase2/sdk-M05QqO/results.json` |
| 首败及代表性截图 | dev 首次 Viewer、文档输入对照、过期质量与移动端布局 | `main/.cache/mcp-phase15/tools-cLHlu1/document-viewer-en-failure.png`、`sheetjs.png`、`pypdf.png`、`openpyxl.png`、`quality-73.png`、`evidence/tool-content.work2/exif-viewer-en-320.png` |
| 文件反例 | `meta.mjs`、`quality.mjs`、`backend/old-compress.mjs`，同像素配方与磁盘回读 | `meta.log`、`logs/quality.log`、`backend/old-control.json`，第 16–17 节 |
| 发现 | 先 `pnpm check:llms`、`pnpm test:llms`、`pnpm test:geo`。再 `pnpm check:seo $D $S ../check:seo.json`、`pnpm check:geo $D $S ../check:geo.json` | `check:seo.json`、`check:geo.json`、`before`、`after` |
| Worker、D1 与隐私 | 第 22–23 节的本机迁移、临时接口和 Chrome 测试。仅线上迁移记录只读查询 | `backend/{network,network-text}.json`、`backend/offline-*.png`、`prod/d1.json` |
| 部署、域名和生产比较 | 第 7 节 Wrangler 只读命令、Cloudflare 公开绑定元数据、匿名低频 GET、GitHub Actions 只读查询 | `prod/{cf,status,edge,public,local}.json`、`backend/prod-loudness-sw.js` |

## 32. Git Diff Summary

**VERIFIED**　正式交付仅新增未暂存的 `docs/PROJECT_RECOVERY_01_REPORT.md` 一份。测试服务均已停止。缓存目录含独立安装和旧版对照，约 3.0 GiB，未删除。原始日志、下载、截图、测试夹具副本、额外脚本、隔离依赖和构建物保存在忽略目录。按 Git blob 重新核对导出的 1,395 个受控文件，差异 0。锁文件和两份发现文本 SHA-256 前后一致。本次审计没有写入业务源码、原工作区配置、公开更新或用量数据，没有提交、推送、清理、自动合并、回退或部署。

**必须分开看的工作区变动。** 审计开始时 HEAD 为 `561fe5e`，跟踪文件和暂存区无差异，已有 `.openidea/`。北京时间 10:59 复核时，工作区已由其他操作进入合并，HEAD 仍为 `561fe5e`，MERGE_HEAD 为 `2191c71`。本轮未发起该操作，发起者 UNKNOWN。冲突均在两个分支同时修改的登记及五语文案中。未尝试还原或解决，测试副本不含合并中的内容。

交付复核时 `git status --short --branch` 为 `main...origin/main [ahead 1, behind 11]`。暂存含 19 个新增、90 个修改、1 个重命名，`git diff --cached --shortstat` 为 110 个文件，+8,487 / −476。另有 3 个 UU，分别为 `app/data/changelog.ts`、`app/data/token-usage.ts`、`app/i18n/changelog.ts`。`git diff --shortstat` 显示 3 个文件、+232，含未合并内容，不能视为本次报告增量。未跟踪项为原有 `.openidea/` 和本报告。报告未暂存，因此不会出现在普通 `git diff --stat` 中。最后一次 `git ls-remote --heads origin main` 仍返回 `2191c7129efcb36549a18eb2ce913ccfdb37ba62`。

**审计结束。** 未新增公开 Changelog 或 TokenRecord。当前任务没有可确认的独立 token 增量，Input、Output、Cached、Total、Source、TokenRecord ID 均为 Unavailable。
