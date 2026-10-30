# Video Loudness MVP v0.1 — 开发与验收报告

两个工具已实现真实的浏览器端 LUFS 归一化：`/increase-video-volume` 与 `/decrease-video-volume`。按项目路由规则，英文 canonical 分别为 `/en/increase-video-volume` 与 `/en/decrease-video-volume`，另外提供简体中文、繁体中文、日语和西班牙语版本。

本报告对应本次工作区中的实现。原有未提交的全局视觉修改不属于本任务的修改清单。本报告记录功能实现与本地验收，后续发布状态以部署记录为准。

## 1. 静态 review、修改文件与共享架构

页面采用 Media Pattern：复用 `TransformToolPage` 的页面标题、面包屑及按钮样式，使用已有 FilePicker，单上传入口最大 960px、水平居中。选中文件后展示真实原视频、设置面板和结果播放器；原视频与结果都保留音频播放，播放其中一个时暂停另一个。

| 文件 | 职责 |
| --- | --- |
| `../../../app/pages/video-tools/increase-video-volume.vue`、`decrease-video-volume.vue` | 独立路由、H1、SEO 与模式参数 |
| `app/components/tools/VideoLoudnessTool.vue` | 共用上传、参数、播放、取消、测量结果与下载 UI |
| `app/components/tools/VideoLoudnessContent.vue` | SSR 说明、FAQ、相关视频工具和标准工具事实 |
| `app/composables/useVideoLoudness.ts` | 共用任务状态、generation 防竞态、Worker 与 Object URL 所有权、重试和重置 |
| `app/processing/video-loudness/types.ts` | 模式、测量数据、结果、错误码、参数及接口 |
| `app/processing/video-loudness/engine.ts` | 复用既有单线程 FFmpeg Worker 客户端，统一公开 API 和安全错误码 |
| `app/processing/video-loudness/analysis.ts` | 文件真实格式检查、音轨选择、时长上限与真实 loudnorm JSON 测量 |
| `app/processing/video-loudness/normalization.ts` | 方向校验、双遍归一化、视频流复制、输出复测和峰值保护 |
| `app/processing/video-loudness/offline.ts`、`public/video-loudness-sw.js` | 必需页面与同源静态处理资源的离线缓存；不缓存用户视频 |
| `app/processing/video-loudness/loudness.test.ts` | 14 项解析、媒体处理、音轨、峰值及清理测试 |
| `app/processing/video-mute/ffmpegClient.ts` | 仅增加可选的、每次调用后解除的本地 `onLog` 回调；Video Mute 处理逻辑不变 |
| `app/data/tools.ts` | 两个工具注册为 Video 类、可用、本地处理、可索引 |
| `app/i18n/video-loudness.ts` | 五种语言分别编写的两页 SEO、正文和共用 UI 文案 |
| `app/i18n/{en,zh-cn,zh-tw,ja,es}.ts` | 将新增内容接入现有 catalog |
| `scripts/copy-ffmpeg-assets.mjs` | 延续既有自托管核心和许可证复制流程，补充共用工具及许可说明 |
| `scripts/lib/llms.mjs`、`public/llms.txt`、`public/llms-full.txt` | 生成流程纳入新增工具及各语言的完整说明和 FAQ |
| `package.json` | 增加 `test:video-loudness`，没有新增依赖或修改锁文件 |
| `scripts/video-loudness-feasibility.mjs` | Chrome 中验证 WASM 版本、滤镜、编码器和真实处理结果 |
| `scripts/video-loudness.e2e.mjs` | Chrome 功能、下载、语言、布局、错误恢复、资源清理与离线测试 |
| `scripts/video-loudness-discovery.e2e.mjs` | 实际请求 Sitemap、robots 和 llms 文件并检查构建一致性 |

核心流程为：真实音轨分析 → LUFS 方向检查 → 为当前目标及峰值重新测量第一遍参数 → 传入 measured_I / TP / LRA / thresh / offset 的第二遍 loudnorm → 重新测量最终编码文件。更改目标后不会复用旧目标的 offset。

默认目标为 −16 LUFS、True Peak −1.5 dBTP、LRA 11 LU；预设为 −14 / −16 / −23 LUFS，自定义范围为 −36 至 −5 LUFS。接近目标的 0.2 LU 范围内不执行处理。Increase 不会降低响度，Decrease 不会提升响度。

优先使用线性归一化，FFmpeg 判定约束不允许时使用动态归一化。为有损编码留出峰值余量，并复测实际导出的 AAC / Opus；超出峰值上限时降低处理峰值并重试，最终仍不合格则不发布结果。输出响度与目标相差超过 0.5 LU 时显示原因说明，所有结果数字均来自真实测量。

本次 review 修复了两个边界：短视频流搭配超长音轨不能绕过 10 分钟限制；主音轨优先选择带默认标记的音轨，没有标记时选择第一条。首次测量和处理使用同一个绝对流索引。双音轨回归样片通过解码后的 880 Hz 内容验证实际导出了第二条默认音轨。

静态验证：`pnpm lint`、`pnpm typecheck`、`pnpm build`、`pnpm test:video-loudness`（14）、`pnpm test:unit`（207）、`pnpm test:video-mute`（22）、`pnpm test:video`（11）均通过。对应文本日志保存在本目录。提交前已移除日志中的临时开发服务连接 token。

## 2. 安全、隐私与 WASM 许可

真实头部与 FFprobe 双重检查 MP4 / WebM，未知视频编码、损坏输入、无音轨、静音、超出大小或时长限制均返回可恢复错误。原始文件名不进入 FFmpeg 参数，使用固定虚拟文件名；只允许有界数值进入滤镜参数。FFmpeg 日志限制为末尾 32 KiB，仅用于本地解析，不作为用户错误或 telemetry 返回。

没有新增服务端媒体处理、上传、第三方音视频 API 或依赖。用户文件、文件名、测量值和虚拟文件系统不进入离线缓存。新缓存只接受同源静态资源及两个工具的公开 SSR 初始页面；API 与 analytics 不缓存。测试浏览器阻断所有第三方请求，主流程没有媒体上传请求，所有测试下载均通过本地复测。

实际使用已有 `@ffmpeg/ffmpeg 0.12.15`、`@ffmpeg/core 0.12.10`，保留已有 `@ffmpeg/util 0.12.2`。WASM 内报告 FFmpeg 5.1.4、Emscripten 3.1.40，`--disable-pthreads`，无需新增 COOP / COEP 或 SharedArrayBuffer 条件。Chrome 实测确认 `loudnorm`、AAC 与 libopus 可用，详见 [feasibility.json](feasibility.json)。

Wrapper / util 包元数据为 MIT；Core 为 GPL-2.0-or-later，实测构建启用 GPL、libx264 和 libx265，不能因为只复制视频流就将整个 Core 视为 MIT。既有构建继续随核心提供 GPL 正文与 `SOURCE.txt`，源码和构建信息指向上游。正式分发仍须按 GPL 满足对应源码的提供条件；本次没有新增完整的上游源码镜像或替发布者作法律合规认定。依据：[上游包许可](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/main/packages/core/package.json)、[上游许可 FAQ](https://ffmpegwasm.netlify.app/docs/faq/)。

## 3. Chrome 功能、响应式与离线验证

使用真正的 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`，开发服务为 `http://127.0.0.1:3001`。完整回归通过 164 项布局状态检查和 16 次真实下载验证，另外的 focused 回归通过 7 次下载验证并补测 VP9 WebM。记录分别为 [chrome-results.json](chrome-results.json) 与 [chrome-focused-results.json](chrome-focused-results.json)。

覆盖主流程、各预设和自定义目标、错误方向、接近目标、无音轨、静音、损坏文件、未知编码、空文件、超限文件、拖拽、同文件重选、超长文件名、正常播放、取消分析与处理、处理中替换、失败恢复、连续处理、重置、首页 All / Video、分类页、命令搜索及五种语言切换。测量阶段的实际本地化状态文字也记录在 JSON 中。

桌面 1440px、平板 768px、手机 390px、窄屏 320px 均检查上传、分析完成、结果和错误状态，无横向溢出；控件边界在视口内。上传容器宽度及居中均有数值断言。关键截图保存在本目录，例如 [桌面工作区](increase-en-analyzed-1440.png)、[手机结果](increase-en-result-390.png)、[繁体中文窄屏](increase-zh-tw-result-320.png)。

| 实测样片 | 原始 LUFS | 目标 LUFS | 输出 LUFS | 输出 True Peak |
| --- | ---: | ---: | ---: | ---: |
| MP4 增大 | −24.04 | −16 | −16.00 | −9.85 dBTP |
| MP4 减小 | −10.05 | −16 | −16.00 | −11.58 dBTP |
| 自定义目标 | −24.04 | −18 | −17.99 | −11.83 dBTP |
| VP8 WebM | −24.05 | −16 | −16.05 | −12.08 dBTP |
| VP9 WebM | −24.05 | −16 | −16.05 | −12.08 dBTP |
| 第二条默认音轨 | −10.04 | −16 | −16.01 | −9.88 dBTP |
| 高峰值样片 | −30.61 | −16 | −16.45 | −1.99 dBTP |

每次下载均独立用本机 FFmpeg / FFprobe 检查非空、可解码、音轨数量、48 kHz 采样率、时长差及视频包 SHA256。源与结果视频包哈希一致，支持的视频画面没有重编码。重置后断言页面和引擎的 Object URL 数量为零，FFmpeg Worker 数量为零。

首次缓存完成后，在 Chrome 切断网络、重新加载页面、重新选择文件并真实处理和下载，开发环境与生产构建均通过。生产构建用本地 Wrangler Worker 预览 `http://127.0.0.1:3002` 验证，记录为 [production/chrome-offline-results.json](production/chrome-offline-results.json)。缓存预热不会阻塞正常音频处理，界面仅在缓存完成并确认核心资源存在后显示离线就绪。

已检查网络与控制台记录：无应用未捕获异常。负向用例的 503、替换/取消时的视频 Blob 请求终止，以及离线时现有统计像素不可达均保留在证据中。开发模式另有预期的 Vite HMR / Icon 请求离线日志；生产环境离线的失败请求为已有工具访问统计像素，不影响播放、处理或下载。没有将这些日志笼统标记为“控制台零错误”。

复现命令：

```sh
node scripts/video-loudness-feasibility.mjs
node scripts/video-loudness.e2e.mjs
node scripts/video-loudness.e2e.mjs http://127.0.0.1:3001 docs/audits/video-loudness-2026-10-29 --focused
WRANGLER_SEND_METRICS=false pnpm exec wrangler dev --local --ip 127.0.0.1 --port 3002
node scripts/video-loudness.e2e.mjs http://127.0.0.1:3002 docs/audits/video-loudness-2026-10-29/production --offline-only
```

## 4. 多语言检查

以 `supportedLocales` 为准，完整接入 en / zh-cn / zh-tw / ja / es。新增工具名称、独立 SEO、说明、FAQ、字段、预设、状态、错误、隐私、下载、轨道范围与无障碍标签均有五语言文案；单位采用 LUFS / LU / dBTP，数字使用当前语言的 Intl 格式。

Catalog 的 key、占位符和必需 SEO 字段校验通过，包含在 207 项 `pnpm test:unit` 中。Chrome 逐一打开两页全部语言，验证初始、分析/处理阶段、成功、错误及语言切换；四档视口的对应结果均在报告中。主音轨选择范围的说明也已同步五语言。

## 5. SEO、GEO、Sitemap 与 llms

两页分别维护搜索意图及英文指定 Title / Description / H1；通过现有 `usePageSeo` 生成 canonical、hreflang、OG 与索引标记。主要正文、限制、FAQ 和工具事实均在 SSR HTML 中，结构化数据复用既有 WebApplication / BreadcrumbList。相关链接包含相互入口、Video Mute 和 Video Frame Extractor。

依次执行并通过：

```sh
pnpm check:seo http://127.0.0.1:3001 http://localhost:3000 docs/audits/video-loudness-2026-10-29/seo.json
pnpm check:geo http://127.0.0.1:3001 http://localhost:3000 docs/audits/video-loudness-2026-10-29/geo.json
pnpm check:llms
pnpm test:llms
node scripts/video-loudness-discovery.e2e.mjs
```

SEO 为 175/175 页面语言组合、316/316 重定向、14/14 无效路由检查通过；Sitemap 校验 170 个唯一 canonical URL。GEO 为 170/170 页面、110 个已完成工具事实块通过。llms 的 8 项测试通过。

实际请求 `/sitemap.xml`、`/robots.txt`、`/llms.txt`、`/llms-full.txt` 均返回 200。XML 成功解析，包含两页全部语言的 canonical URL；robots 中的 Sitemap 地址正确。两个 llms 文件为有效 UTF-8，响应内容与生成源文件及 `.output/public` 构建文件逐字节一致。`llms-full.txt` 的完整 canonical 清单与 Sitemap 相同，详见 [public-resources.json](public-resources.json)。

## 支持范围、限制与剩余验证

- 输入：一个 H.264 MP4 或 VP8 / VP9 WebM，包含可解码音轨；输出保持对应容器，MP4 为 AAC、WebM 为 Opus，均为 48 kHz。不能复制视频流时停止，不自动转码画面。
- 只导出首个视频流和默认主音轨；未标记默认音轨时采用首条音轨。其余音视频轨、字幕、数据和章节不保留，处理前有明确提示。
- 文件上限按既有设备提示策略为 50 / 100 MiB，时长上限为 10 分钟；这些是产品保护上限。已测试超限拒绝，未对所有临界尺寸、时长或内存机型做压力测试。
- LUFS 目标不保证每个样片精确达到；峰值安全、动态范围和编码误差优先，页面展示实际导出测量。
- 缓存受浏览器存储策略及清理影响；未缓存的页面和资源仍需联网。全站其他页面的完整离线支持不在本次范围内。
- 真正执行过的是 macOS Google Chrome，移动端采用视口模拟。Safari、Firefox、实体手机和高负载长片尚未实机验收，不能标为通过。源视频的特殊编码 profile 仍受浏览器播放能力限制。
- 本次请求的两个 MVP 功能均已实现；没有以模拟数据或音量百分比替代 LUFS。上述未执行的平台与压力测试属于明确保留的验证边界。
