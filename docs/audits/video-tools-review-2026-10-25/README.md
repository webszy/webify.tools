# Video Mute / Video Contact Sheet / Video Thumbnail Review

日期：2026-10-25（Asia/Shanghai）。工作区：`/Volumes/Development/Workspace/webify.tools`。
开发服务复用 `http://localhost:3001`，canonical 配置为 `http://localhost:3000`；原有 dev 进程保持运行。
Google Chrome：155.0.8059.86，通过 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` 启动。

三个工具的功能 review 与修复已完成。代码检查、构建、功能及 SEO/GEO 检查通过；依赖审计与本地 D1 的遗留项见第 2、3 步，不能视为全仓依赖安全或控制台零错误。

本次源代码修改以任务开始的工作区快照为基线，单独保存为 [review-changes.patch](review-changes.patch)，文件清单为 [review-files.json](review-files.json)。页面原有的开发中改动已包含在快照中。

## 1. 静态代码 review

| 已修复的问题 | 实际修改与位置 |
| --- | --- |
| Thumbnail 只有编辑器，生成和下载按钮永久禁用 | [video-thumbnail.vue](/Volumes/Development/Workspace/webify.tools/app/pages/video-tools/video-thumbnail.vue:193) 接入现有捕帧、裁剪、标题绘制和编码模块，提供 PNG/JPG 生成、下载和共享 ImagePreviewer 预览。 |
| 视频预览与 CSS 标题不能保证导出一致 | [画布绘制入口](/Volumes/Development/Workspace/webify.tools/app/pages/video-tools/video-thumbnail.vue:166) 用同一捕获帧、裁剪矩形和 renderThumbnail 绘制预览及导出；支持拖动和方向键调整裁剪。 |
| 参数修改、取消或换文件时，异步结果可能过期 | [导出与资源清理](/Volumes/Development/Workspace/webify.tools/app/pages/video-tools/video-thumbnail.vue:134) 增加任务 token、AbortController、结果设置签名、过期下载禁用与 URL/canvas 清理；[capture.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-thumbnail/capture.ts:70) 防止已释放会话重新保存迟到的视频源。 |
| 大源帧的截图画布无上限，超长或微小画布标题可能裁切 | [capture.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-thumbnail/capture.ts:110) 在分配画布前限制长边 4096 像素、1600 万像素；[text.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-thumbnail/text.ts:179) 校验 80 字符、三行和实际宽高边界，无法容纳时明确报错。 |
| 编码后的图片验证无法响应取消，fallback 图片加载可能长时间挂起 | [Thumbnail encode.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-thumbnail/encode.ts:34) 与 [Contact Sheet encode.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-contact-sheet/encode.ts:42) 复用既有 openCompressionImage，使用其取消、30 秒超时及 URL 释放能力。 |
| Contact Sheet 参数修改后，旧图片 alt 采用了新列数 | [video-contact-sheet.vue](/Volumes/Development/Workspace/webify.tools/app/pages/video-tools/video-contact-sheet.vue:131) 从结果保存的列数/帧数生成描述；重新生成时释放旧结果，取消时没有旧图冒充新输出。 |
| 320px 超长输出文件名挤压字段标签 | 两页 `.thumb-output` / `.sheet-output` 使用均分且允许收缩的列，标签可换行；Chrome 增加 metadata 溢出断言。 |
| 最后一个 coming 工具完成后，类型推断和 LLMS 测试依赖“必有占位工具” | [tools.ts](/Volumes/Development/Workspace/webify.tools/app/data/tools.ts:25) 保留字面量 ToolId 与公共 Tool 状态类型；[llms.test.mjs](/Volumes/Development/Workspace/webify.tools/scripts/llms.test.mjs:72) 用独立状态变化 fixture 验证生成流程。 |
| 既有 Contact Sheet 测试存在误报和等待问题 | [contact-sheet.e2e.mjs](/Volumes/Development/Workspace/webify.tools/scripts/contact-sheet.e2e.mjs:116) 等待完整 hydration；不为不存在的结果等待 30 秒；按真实 PNG channels 解码；移除未使用变量。 |

为完成全仓 `pnpm lint`，另外清理了 `.scratch/doc-build.mjs` 两个未使用变量，并在 document-viewer / file-text 中为明确匹配二进制控制字符及 deferred void 类型的代码添加局部 lint 说明；这些位置及具体 diff 均在 patch 中。相关文档测试 125/125、文件文字测试 75/75 通过。

最终验证：`pnpm lint`、`pnpm typecheck`、`pnpm build` 均退出 0。相关视频、布局、共享文件/预览组件、i18n、Sitemap 与 JSON-LD 测试 **132/132** 通过，analytics 测试 **4/4** 通过。

相关测试实际使用命令：

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs --test \
  app/processing/video-mute/*.test.ts \
  app/processing/video-frame-extractor/*.test.ts \
  app/processing/video-frames/*.test.ts \
  app/processing/video-contact-sheet/*.test.ts \
  app/processing/video-thumbnail/*.test.ts \
  app/utils/contact-sheet-layout.test.ts \
  scripts/file-image-components.test.mjs scripts/image-preview-components.test.mjs \
  app/i18n/catalog.test.ts server/utils/sitemap.test.ts app/utils/structured-data.test.ts
pnpm test:document-viewer
pnpm test:file-text
pnpm test:analytics
```

证据：[lint](lint.txt)、[类型检查](typecheck.txt)、[构建](build.txt)、[132 项测试](video-unit.txt)、[文档测试](document-viewer-tests.txt)、[文件文字测试](file-text-tests.txt)。

## 2. 代码安全检查

- [inspect.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-mute/inspect.ts:49) 采用最多 4096 字节的受限读取，解析 EBML Header 中的 DocType；EBML magic 不再等同于 WebM，MKV 或不完整头部不会作为 WebM 接收。三页都复用同一文件选择规则并在实际处理前校验容器，伪装扩展名不足以通过。
- [processor.ts](/Volumes/Development/Workspace/webify.tools/app/processing/video-mute/processor.ts:112) 对正常失败或超时错误码拒绝残留输出；FFprobe 的 JSON 仅为固定 core 的已知 -1 返回值保留兼容，其他非零错误不会因出现 JSON 而当作成功。新增回归用例确认失败时虚拟文件仍被清理。
- 文件名只作本地文本与 download attribute 使用；标题直接绘制到 canvas。没有新增 v-html、文件上传、文件日志、文件持久化或服务端处理接口。
- FFmpeg 仅从本站加载固定版本的 core/wasm；视频字节写入 Worker 的固定虚拟文件名，处理后删除。Canvas、URL、媒体源、bitmap 和任务取消的所有权已检查。
- 真实 Chrome 网络记录未发现文件名标记、非预期上传或文件内容请求。已有 GA 请求仍存在；“本地处理”不表示整站零网络请求。

`pnpm audit --prod --json` 有 **50 条既有公告命中：3 critical、22 high、19 moderate、6 low**，退出 1，因此依赖审计不能标记为通过。本次使用的 `@ffmpeg/ffmpeg`、`@ffmpeg/core`、`@ffmpeg/util` 没有 npm 公告命中，也没有新增依赖或修改锁文件。

三条 critical 均位于 Nuxt DevTools 的传递依赖链：

| 包及已安装版本 | 审计给出的修复版本 | 公告 |
| --- | --- | --- |
| `@simple-git/argv-parser@1.1.1` | `>=2.0.1` | [GHSA-v5rq-49vh-5v5c](https://github.com/advisories/GHSA-v5rq-49vh-5v5c) |
| `simple-git@3.36.0` | `>=4.0.1` | [GHSA-x6jw-m9v5-85vh](https://github.com/advisories/GHSA-x6jw-m9v5-85vh) |
| `shell-quote@1.10.0` | `>=1.11.0` | [GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv) |

剩余待办：对现有 Nuxt/DevTools 等全仓依赖另行升级并验证兼容性；这些不属于本次三个工具引入的依赖。这里记录的是 npm 依赖图公告，不能据此推断 wasm 内部原生库不存在其他问题。

证据：[依赖审计摘要](dependency-audit-summary.json)、[完整审计输出](dependency-audit.json)、[Chrome 网络与错误记录](chrome-review.json)。

## 3. dev 环境 Google Chrome 自动化

```sh
node scripts/video-mute.e2e.mjs http://localhost:3001
node --test scripts/contact-sheet.e2e.mjs
node scripts/video-tools-review.e2e.mjs http://localhost:3001
```

三个脚本均使用真实 Google Chrome，最终退出 0。

| 工具 | 覆盖与结果 |
| --- | --- |
| Video Mute | H.264/AAC、MPEG-4、VP8/Opus、VP9/Opus；ffprobe 确认输出无音轨并保留视频编码/尺寸，ffmpeg 独立解码；原片/结果切换；静音、损坏、超限、AVI 拒绝、取消、重试、同文件重选与离页处理。 |
| Contact Sheet | **20/20 测试**；颜色与明暗序列逐帧像素确认；时间戳/编号、间距、背景、4/9/16/25 帧与列数；横竖/方形/小视频/720p/WebM；PNG/JPG 实际下载，JPG 重编码复用画布；旧设置禁用下载、重复生成、取消、处理中换文件和离页。 |
| Thumbnail | 损坏/无效文件及恢复；指定时刻的真实蓝帧 PNG；四种比例、拖动/键盘裁剪、PNG 下载与预览逐像素一致；标题位置/尺寸/颜色/纯文本/长度限制；JPG 50/95 质量下载字节确实不同；编码失败重试、取消与迟到回调、编码中换文件、同文件重选、失败替换、模态预览/Esc/焦点恢复及 SPA 离页 URL 清理。 |
| 共同检查 | **11 组综合检查**；三个工具分别在 **1440、768、390、320px** 验证入口与结果，共 **24 个视口/状态组合**；入口最大 960px 且居中，无横向溢出、离屏控件或输出标签溢出；长文件名、长标题、窄屏弹窗；首页 All/Others 与命令搜索。 |

保留 **21 张截图**。关键证据：[Mute 桌面](mute-workspace-1440.png)、[Contact Sheet 320px](sheet-workspace-320.png)、[Thumbnail 320px](thumb-workspace-320.png)、[Thumbnail 弹窗 320px](thumb-modal-320.png)。

控制台限制：综合测试访问首页/分类页时，`/api/tool-stats` 出现两次 **503**。当前开发环境的 D1 统计读取不可用；[database/client.ts](/Volumes/Development/Workspace/webify.tools/server/database/client.ts:6) 会拒绝不存在的绑定，[tool-stats.get.ts](/Volumes/Development/Workspace/webify.tools/server/api/tool-stats.get.ts:17) 对统计读取失败按既有设计返回 503/no-store，仓库已有测试也明确断言缺少 D1 绑定时的此项降级。当前响应隐藏底层错误，未进一步区分绑定不可用与统计表/迁移未就绪。影响为工具热度数字显示占位；三项本地视频功能仍通过。**没有将控制台标为零错误。** 剩余待办为在具备本地 D1 绑定及迁移的环境复查热度接口。

综合记录中 **pageErrors 为空，unexpectedRequests 为空**。证据：[Mute 日志](mute-chrome.txt)、[Contact Sheet 日志](contact-sheet-chrome.txt)、[综合日志](review-chrome.txt)、[结构化结果](chrome-review.json)。

## 4. SEO 与 GEO

三个工具各自围绕单独任务：移除音轨、生成多帧总览、生成单张可编辑封面。Thumbnail 完成真实生成流程后，在现有注册表中从 coming 改为 ready/indexable，移除 noindex；三者均使用现有 usePageSeo、ToolsFacts、Breadcrumb 与 JSON-LD。

[en.ts](/Volumes/Development/Workspace/webify.tools/app/i18n/en.ts:580)、[zh-cn.ts](/Volumes/Development/Workspace/webify.tools/app/i18n/zh-cn.ts)、[zh-tw.ts](/Volumes/Development/Workspace/webify.tools/app/i18n/zh-tw.ts)、[ja.ts](/Volumes/Development/Workspace/webify.tools/app/i18n/ja.ts)、[es.ts](/Volumes/Development/Workspace/webify.tools/app/i18n/es.ts) 补全 Thumbnail / Contact Sheet 的独立格式、输出、步骤和限制，更新编辑器旧文案，修正 Contact Sheet 标题中过宽的格式承诺，以及 Mute 的设备上限说明。

```sh
pnpm generate:llms
pnpm check:llms
pnpm test:llms
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/video-tools-review-2026-10-25/seo.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/video-tools-review-2026-10-25/geo.json
```

- SEO：**165/165** 页面/语言组合、**302/302** 跳转、**14/14** 无效路由通过；**160** 个 Sitemap URL 与 canonical、robots、hreflang 一致。含 Title/Description/H1、OG/Twitter 与 SSR 输出。
- GEO：**160/160** 实际渲染页面/语言组合、**100** 个 ready 工具说明区块通过；各语言事实与正文、JSON-LD 的工具身份相符。
- `public/llms.txt` / `public/llms-full.txt` 已通过生成流程同步并检查 diff，增加两个工具的可用链接与五语言说明，删除旧 Coming Soon 文案；**8/8** LLMS 测试通过。
- 最终生产构建后，两个 `.output/public/llms*.txt` 与 `public/` 源文件均逐字节相同；`git diff --check` 通过。

证据：[SEO JSON](seo.json)、[SEO 日志](seo.txt)、[GEO JSON](geo.json)、[GEO 日志](geo.txt)、[LLMS 生成](llms-generate.txt)、[LLMS freshness](llms-check.txt)、[LLMS 测试](llms-tests.txt)。
