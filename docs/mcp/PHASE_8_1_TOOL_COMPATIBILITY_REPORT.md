# Webify MCP Phase 8.1 — 工具清单与兼容性调查

2026-12-27 · Research & Planning Only · 只读基线见 B

## A. Executive Summary

**建议 Phase 8.2 先做 PNG Optimizer，再决定是否扩大到自动重算和条件参数。** 它只有一个静态 PNG 输入、无可调参数，优化未变小时返回原件。先验证这个分支和无损结果，能用最小范围检验现有单图适配流程。其余工具按共同缺口分组，不建议一次开放整类工具。

- [全量清单](#c-full-tool-inventory)有 **44** 项，全部 ready。已有 MCP 适配 **6** 项，沿用既有证据。本次[兼容性矩阵](#d-compatibility-matrix)覆盖其余 **38** 项，与历史数量一致。
- 当前提交的远程 CI **FAIL**。SVG Animation Presets 西班牙语窄屏检查失败，详见 B。未验证修复，未重新执行测试。
- 38 项均未注册，当前均不可通过 MCP 获取正式 Recipe。下表是工程判断。即使列为 A，也要通过独立验收后才能登记。
- 推荐把 28 项候选分成四批。另 8 项保留人工复核，2 项暂缓。批次是评审顺序，本次未启动 Phase 8.2。

| 统计口径 | 互斥分组 | 合计 |
| --- | --- | ---: |
| 兼容性 | A 直接 1 · B 有限扩展 27 · C 人工参与 8 · D 暂缓 2 | 38 |
| 主 Pattern | A 单文件 20 · B 多文件 4 · C 提取 8 · D 长任务 4 · 无适用 2 | 38 |
| 相对复杂度 | XS 1 · S 0 · M 21 · L 14 · XL 2 | 38 |
| [建议顺序](#k-recommended-implementation-roadmap) | 8.2 图片 11 · 8.3 文档 7 · 8.4 元数据/文本/计算 5 · 8.5 视频 5 · 人工队列 8 · 暂缓 2 | 38 |

## B. Git & Baseline

| 核对项 | 实际证据与边界 |
| --- | --- |
| 工作树 | 开始时 `main...origin/main` 干净，两者均为 [9f5f2c838f9191994ac4361003c40a5a58cb8388](https://github.com/webszy/webify.tools/commit/9f5f2c838f9191994ac4361003c40a5a58cb8388)。本次只新增本报告。 |
| GitHub Actions | 同 SHA 的 push [Webify CI #7](https://github.com/webszy/webify.tools/actions/runs/51978107926) 由运行中转为 **failure**。[core 第 15 步](https://github.com/webszy/webify.tools/actions/runs/51978107926/job/160708049468#step:15:1) 于北京时间 01:00:58 记录 `scripts/svg-animation.e2e.mjs` 退出 1，[checkLayout 第 503、514 行](../../scripts/svg-animation.e2e.mjs#L503) 的 `es 320 ready` 裁切列表实际含 Aceleración、Repeticiones，预期为空。extended 跳过。根因及其他未执行检查 Unverified，不能推断由 MCP 导致。 |
| 适配前置 | 按 [AGENTS.md](../../AGENTS.md)、[适配指南](TOOL_ADAPTATION_GUIDE.md)、[DOM 契约](AGENT_CONTRACT_SPEC.md)、[Recipe](EXECUTION_RECIPE_SPEC.md)、[MCP 服务](REMOTE_MCP_SERVER_SPEC.md) 核对。[Phase 7](PHASE_7_MULTI_TOOL_RECIPE_REPORT.md) 与 [7.1](PHASE_7_1_ADAPTER_STANDARDIZATION_REPORT.md) 记录本地 PASS，7.1 的 30 份本地化 Recipe 序列化一致，六工具浏览器回归通过。历史结论与本提交远程 CI 分栏处理。 |
| 注册与发现 | [站点定义](../../app/data/tools.ts) → [显式适配状态](../../app/agent/registry.ts) → [正式定义](../../app/agent/tools/) 与 [严格查询/校验](../../app/agent/recipe.ts) → [MCP 服务](../../server/services/mcp/)。`implemented` 可进程内验收，`locally_verified` 只对本地发现开放，`production_verified` 可在两边发现，`disabled` 排除。站点 ready、localOnly 是前提。 |
| 生产范围 | 基线规定回环可发现 6 项，生产只允许 Compress Image。[Phase 6](PHASE_6_PRODUCTION_AGENT_INTEGRATION_REPORT.md) 有该项 JPEG 的生产真实 Agent 证据。另五项只在本地验收。未访问线上端点，当前部署 SHA、开关和实时返回 **Unverified**。 |
| 验证等级 | 六项历史 Playwright SDK 证据可用。Phase 7 新增项中仅 Merge PDF、EXIF Viewer、Video Trimmer 有真实 Agent 抽样。Resize Image 与 Image Converter 不外推。此次未重跑 SDK、真实 Agent、构建、单测或设备流程。 |

### 现有 Recipe 能表达什么

[契约](../../app/agent/contract.ts)版本 `1`，六项的单工具 Recipe 版本都是 `1.0.0`。压缩沿用 Schema `1`、输出 `file`，另外五项使用 Schema `2`、输出 `local-file` 或 `local-data`。`/api/mcp` 仍只有 `webify_list_tools` 与 `webify_get_execution_recipe` 两个发现查询。文件、实参、执行及验证均留在独立授权的本地宿主。

- [有限动作](../../scripts/mcp-poc/drift.test.mjs)覆盖 `check_permissions`、`navigate`、`wait_for`、`select_files`、`set_parameter`、`verify`、`click`、`download`、`verify_file`。Schema 2 另有 `confirm_order`、`read_result`。取消由受限等待的目标触发。动作同名不足以证明任意组合可用，校验器逐字段比对指定版本的完整序列。
- 经验证的能力组合包括隔离浏览器、限制网络、授权选文件、DOM 属性及表单操作、下载事件、独占另存、磁盘回读和图像解码。多 PDF 有 `orderedFileSelection` 与 `pdfParse`，EXIF 有 `scopedTextRead` 和请求字段白名单，视频有 `videoDecode`、`boundedWait`、`cancelOperation`。这些是按工具验收的组合，未证明任意客户端都具备。
- 可复用整数、布尔、固定枚举、条件适用性、宽高联动与整数毫秒区间。已有顺序动作核 PDF 页数，已有自动读取绑定 EXIF，视频只验证固定精确保留模式的有界等待。下文使用相同模式时仍需核对参数、状态及验收语义。

## C. Full Tool Inventory

按 [tools.ts](../../app/data/tools.ts) 的 `category` 计数，分子为未适配项。图片 14/17、文档 9/10、视频 6/7、隐私 5/5、文本 2/2、开发者 2/2、元数据 0/1。注册状态枚举仅有 `ready` 与 `coming`。当前 coming 为 0，`uiPreview` 为真 0，全部 `localOnly`、`indexable` 为真。MCP 的 disabled 和 implemented 各 0。未注册与显式禁用分别统计。

编号固定为本基线站点注册顺序。表中英文名、英文规范 URL 与仓库 [llms-full.txt](../../public/llms-full.txt) 交叉核对，按 [语言路由](../../app/utils/locale.ts) 和 [SEO 路径](../../app/utils/locale-seo.ts) 取 `en`，其余语言不重复计入。页面相对 `app/pages/`，主模块相对 `app/processing/`，均链接实际源码。W 表示业务 Web Worker，M 表示 WASM，— 表示该路径未见显式依赖。Service Worker 另见 J。仅列参考项的既有状态，不重新分级。

| # | Tool ID | Tool Name | Category | Canonical URL | 状态 | 页面 | 主模块 | 本地 | W / M | MCP 既有状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | `smart-print` | Print Multiple Images on One Page | document-tools | <https://webify.tools/en/print-multiple-images-on-one-page> | ready | [print-multiple-images-on-one-page.vue](../../app/pages/print-multiple-images-on-one-page.vue) | [smart-print/pdf.ts](../../app/processing/smart-print/pdf.ts) | 是 | — | 未适配 |
| 02 | `save-your-paper` | Save Paper When Printing Images | document-tools | <https://webify.tools/en/save-your-paper> | ready | [save-your-paper.vue](../../app/pages/save-your-paper.vue) | [smart-print/pdf.ts](../../app/processing/smart-print/pdf.ts) | 是 | — | 未适配 |
| 03 | `chinese-homework-printer` | Print Chinese Homework Photos | document-tools | <https://webify.tools/en/chinese-homework-printer> | ready | [chinese-homework-printer.vue](../../app/pages/chinese-homework-printer.vue) | [smart-print/pdf.ts](../../app/processing/smart-print/pdf.ts) | 是 | — | 未适配 |
| 04 | `video-trimmer` | Video Trimmer | video-tools | <https://webify.tools/en/video-trimmer> | ready | [video-trimmer.vue](../../app/pages/video-trimmer.vue) | [video-trimmer/processor.ts](../../app/processing/video-trimmer/processor.ts) | 是 | W+M FFmpeg | 本地 · SDK/Agent |
| 05 | `sensitive-text-redactor` | Sensitive Text Redactor | privacy-tools | <https://webify.tools/en/privacy-tools/sensitive-text-redactor> | ready | [privacy-tools/sensitive-text-redactor.vue](../../app/pages/privacy-tools/sensitive-text-redactor.vue) | [redaction/engine.ts](../../app/processing/redaction/engine.ts) | 是 | 长文 W | 未适配 |
| 06 | `sensitive-file-redactor` | Sensitive File Redactor | privacy-tools | <https://webify.tools/en/privacy-tools/sensitive-file-redactor> | ready | [privacy-tools/sensitive-file-redactor.vue](../../app/pages/privacy-tools/sensitive-file-redactor.vue) | [redaction/file-task.ts](../../app/processing/redaction/file-task.ts) | 是 | W | 未适配 |
| 07 | `document-metadata-remover` | Document Metadata Remover | privacy-tools | <https://webify.tools/en/privacy-tools/document-metadata-remover> | ready | [privacy-tools/document-metadata-remover.vue](../../app/pages/privacy-tools/document-metadata-remover.vue) | [document-metadata/engine.ts](../../app/processing/document-metadata/engine.ts) | 是 | W | 未适配 |
| 08 | `exif-viewer` | EXIF Viewer | metadata-tools | <https://webify.tools/en/metadata-tools/exif-viewer> | ready | [metadata-tools/exif-viewer.vue](../../app/pages/metadata-tools/exif-viewer.vue) | [exif-viewer/reader.ts](../../app/processing/exif-viewer/reader.ts) | 是 | — exifr | 本地 · SDK/Agent |
| 09 | `video-frame-extractor` | Video Frame Extractor | video-tools | <https://webify.tools/en/video-tools/video-frame-extractor> | ready | [video-tools/video-frame-extractor.vue](../../app/pages/video-tools/video-frame-extractor.vue) | [video-frame-extractor/processor.ts](../../app/processing/video-frame-extractor/processor.ts) | 是 | W 可选 | 未适配 |
| 10 | `screenshot-redactor` | Screenshot Redactor | privacy-tools | <https://webify.tools/en/privacy-tools/screenshot-redactor> | ready | [privacy-tools/screenshot-redactor.vue](../../app/pages/privacy-tools/screenshot-redactor.vue) | [screenshot-redactor/processor.ts](../../app/processing/screenshot-redactor/processor.ts) | 是 | W 可选 | 未适配 |
| 11 | `compress-image` | Compress Image | image-tools | <https://webify.tools/en/image-tools/compress-image> | ready | [image-tools/compress-image.vue](../../app/pages/image-tools/compress-image.vue) | [image-compression/processor.ts](../../app/processing/image-compression/processor.ts) | 是 | W，PNG 用 M | 生产 · JPEG 实证 |
| 12 | `compress-image-to-target-size` | Compress Image to Target Size | image-tools | <https://webify.tools/en/image-tools/compress-image-to-target-size> | ready | [image-tools/compress-image-to-target-size.vue](../../app/pages/image-tools/compress-image-to-target-size.vue) | [target-size/processor.ts](../../app/processing/target-size/processor.ts) | 是 | W 可选，PNG 可用 M | 未适配 |
| 13 | `remove-metadata` | Remove Metadata | privacy-tools | <https://webify.tools/en/privacy-tools/remove-metadata> | ready | [privacy-tools/remove-metadata.vue](../../app/pages/privacy-tools/remove-metadata.vue) | [image-transform/metadata.ts](../../app/processing/image-transform/metadata.ts) | 是 | — | 未适配 |
| 14 | `resize-image` | Resize Image | image-tools | <https://webify.tools/en/image-tools/resize-image> | ready | [image-tools/resize-image.vue](../../app/pages/image-tools/resize-image.vue) | [image-transform/processor.ts](../../app/processing/image-transform/processor.ts) | 是 | — | 本地 · SDK |
| 15 | `convert-image` | Image Converter | image-tools | <https://webify.tools/en/image-tools/convert-image> | ready | [image-tools/convert-image.vue](../../app/pages/image-tools/convert-image.vue) | [image-transform/processor.ts](../../app/processing/image-transform/processor.ts) | 是 | — | 本地 · SDK |
| 16 | `qr-generator` | QR Generator | image-tools | <https://webify.tools/en/qr-generator> | ready | [qr-generator.vue](../../app/pages/qr-generator.vue) | [qr-generator/render.ts](../../app/processing/qr-generator/render.ts) | 是 | — | 未适配 |
| 17 | `local-llm-hardware-calculator` | Local LLM Hardware Calculator | developer-tools | <https://webify.tools/en/local-llm-hardware-calculator> | ready | [local-llm-hardware-calculator.vue](../../app/pages/local-llm-hardware-calculator.vue) | [local-llm-hardware/engine.ts](../../app/processing/local-llm-hardware/engine.ts) | 是 | — | 未适配 |
| 18 | `android-tv-debloat` | Android TV Debloat | developer-tools | <https://webify.tools/en/android-tv-debloat> | ready | [android-tv-debloat.vue](../../app/pages/android-tv-debloat.vue) | [android-tv-debloat/package-list.ts](../../app/processing/android-tv-debloat/package-list.ts) | 是 | — | 未适配 |
| 19 | `face-blur` | Face Blur Tool | image-tools | <https://webify.tools/en/image-tools/face-blur> | ready | [image-tools/face-blur.vue](../../app/pages/image-tools/face-blur.vue) | [face-blur/detect.ts](../../app/processing/face-blur/detect.ts) | 是 | 检测 W 可选、M | 未适配 |
| 20 | `palette-extractor` | Palette Extractor | image-tools | <https://webify.tools/en/image-tools/palette-extractor> | ready | [image-tools/palette-extractor.vue](../../app/pages/image-tools/palette-extractor.vue) | [palette/extract.ts](../../app/processing/palette/extract.ts) | 是 | — | 未适配 |
| 21 | `make-picture-black-and-white` | Make Picture Black and White | image-tools | <https://webify.tools/en/make-picture-black-and-white> | ready | [make-picture-black-and-white.vue](../../app/pages/make-picture-black-and-white.vue) | [black-and-white/processor.ts](../../app/processing/black-and-white/processor.ts) | 是 | W 可选 | 未适配 |
| 22 | `sprite-normal-map-generator` | Sprite Normal Map Generator | image-tools | <https://webify.tools/en/image-tools/sprite-normal-map-generator> | ready | [image-tools/sprite-normal-map-generator.vue](../../app/pages/image-tools/sprite-normal-map-generator.vue) | [sprite-normal-map/generator.worker.ts](../../app/processing/sprite-normal-map/generator.worker.ts) | 是 | W+M | 未适配 |
| 23 | `crop-image` | Crop Image | image-tools | <https://webify.tools/en/image-tools/crop-image> | ready | [image-tools/crop-image.vue](../../app/pages/image-tools/crop-image.vue) | [image-crop/export.ts](../../app/processing/image-crop/export.ts) | 是 | — | 未适配 |
| 24 | `heic-to-jpg` | HEIC to JPG | image-tools | <https://webify.tools/en/image-tools/heic-to-jpg> | ready | [image-tools/heic-to-jpg.vue](../../app/pages/image-tools/heic-to-jpg.vue) | [image-transform/heic.worker.ts](../../app/processing/image-transform/heic.worker.ts) | 是 | W+M libheif | 未适配 |
| 25 | `compress-image-with-pngdeer` | Compress Images with slimdeer | image-tools | <https://webify.tools/en/image-tools/compress-images-with-slimdeer> | ready | [image-tools/compress-images-with-slimdeer.vue](../../app/pages/image-tools/compress-images-with-slimdeer.vue) | [pngdeer/processor.ts](../../app/processing/pngdeer/processor.ts) | 是 | W+M | 未适配 |
| 26 | `png-optimizer` | PNG Optimizer | image-tools | <https://webify.tools/en/image-tools/png-optimizer> | ready | [image-tools/png-optimizer.vue](../../app/pages/image-tools/png-optimizer.vue) | [image-transform/processor.ts](../../app/processing/image-transform/processor.ts) | 是 | W+M OxiPNG | 未适配 |
| 27 | `app-icon-alpha-remover` | App Icon Alpha Remover | image-tools | <https://webify.tools/en/image-tools/app-icon-alpha-remover> | ready | [image-tools/app-icon-alpha-remover.vue](../../app/pages/image-tools/app-icon-alpha-remover.vue) | [png/composite.ts](../../app/processing/png/composite.ts) | 是 | — | 未适配 |
| 28 | `favicon-generator` | Favicon Generator | image-tools | <https://webify.tools/en/favicon-generator> | ready | [favicon-generator.vue](../../app/pages/favicon-generator.vue) | [favicon/generate.ts](../../app/processing/favicon/generate.ts) | 是 | — | 未适配 |
| 29 | `svg-optimizer` | SVG Optimizer | image-tools | <https://webify.tools/en/image-tools/svg-optimizer> | ready | [image-tools/svg-optimizer.vue](../../app/pages/image-tools/svg-optimizer.vue) | [svg/processor.ts](../../app/processing/svg/processor.ts) | 是 | W | 未适配 |
| 30 | `svg-animation-presets` | SVG Animation Presets | image-tools | <https://webify.tools/en/image-tools/svg-animation-presets> | ready | [image-tools/svg-animation-presets.vue](../../app/pages/image-tools/svg-animation-presets.vue) | [svg-animation/animation.ts](../../app/processing/svg-animation/animation.ts) | 是 | — | 未适配 |
| 31 | `merge-pdf` | Merge PDF | document-tools | <https://webify.tools/en/document-tools/merge-pdf> | ready | [document-tools/merge-pdf.vue](../../app/pages/document-tools/merge-pdf.vue) | [merge-pdf/processor.ts](../../app/processing/merge-pdf/processor.ts) | 是 | W | 本地 · SDK/Agent |
| 32 | `split-pdf` | Split PDF | document-tools | <https://webify.tools/en/document-tools/split-pdf> | ready | [document-tools/split-pdf.vue](../../app/pages/document-tools/split-pdf.vue) | [split-pdf/processor.ts](../../app/processing/split-pdf/processor.ts) | 是 | W | 未适配 |
| 33 | `pdf-to-image` | PDF to Image | document-tools | <https://webify.tools/en/document-tools/pdf-to-image> | ready | [document-tools/pdf-to-image.vue](../../app/pages/document-tools/pdf-to-image.vue) | [pdf-image/pdf-to-image.ts](../../app/processing/pdf-image/pdf-to-image.ts) | 是 | PDF W、M 按需 | 未适配 |
| 34 | `image-to-pdf` | Image to PDF | document-tools | <https://webify.tools/en/document-tools/image-to-pdf> | ready | [document-tools/image-to-pdf.vue](../../app/pages/document-tools/image-to-pdf.vue) | [pdf-image/image-to-pdf.ts](../../app/processing/pdf-image/image-to-pdf.ts) | 是 | — | 未适配 |
| 35 | `document-viewer` | Document Viewer | document-tools | <https://webify.tools/en/document-tools/document-viewer> | ready | [document-tools/document-viewer.vue](../../app/pages/document-tools/document-viewer.vue) | [document-viewer/viewer.ts](../../app/processing/document-viewer/viewer.ts) | 是 | PDF W、M 按需 | 未适配 |
| 36 | `markdown-to-html` | Markdown to HTML | document-tools | <https://webify.tools/en/document-tools/markdown-to-html> | ready | [document-tools/markdown-to-html.vue](../../app/pages/document-tools/markdown-to-html.vue) | [markdown-to-html/convert.ts](../../app/processing/markdown-to-html/convert.ts) | 是 | — | 未适配 |
| 37 | `document-field-extractor` | Document Field Extractor | document-tools | <https://webify.tools/en/document-tools/document-field-extractor> | ready | [document-tools/document-field-extractor.vue](../../app/pages/document-tools/document-field-extractor.vue) | [document-field-extractor/task.ts](../../app/processing/document-field-extractor/task.ts) | 是 | W，PDF W、M 按需 | 未适配 |
| 38 | `word-counter` | Free Online Word Counter | text-tools | <https://webify.tools/en/text-tools/word-counter> | ready | [text-tools/word-counter.vue](../../app/pages/text-tools/word-counter.vue) | [text-stats/analyze.ts](../../app/processing/text-stats/analyze.ts) | 是 | — | 未适配 |
| 39 | `file-text-count` | File Word Counter | text-tools | <https://webify.tools/en/text-tools/file-text-count> | ready | [text-tools/file-text-count.vue](../../app/pages/text-tools/file-text-count.vue) | [file-text/extract.ts](../../app/processing/file-text/extract.ts) | 是 | PDF W，M 未核实 | 未适配 |
| 40 | `video-thumbnail` | Video Thumbnail Generator | video-tools | <https://webify.tools/en/video-tools/video-thumbnail> | ready | [video-tools/video-thumbnail.vue](../../app/pages/video-tools/video-thumbnail.vue) | [video-thumbnail/render.ts](../../app/processing/video-thumbnail/render.ts) | 是 | — | 未适配 |
| 41 | `video-contact-sheet` | Video Contact Sheet Generator | video-tools | <https://webify.tools/en/video-tools/video-contact-sheet> | ready | [video-tools/video-contact-sheet.vue](../../app/pages/video-tools/video-contact-sheet.vue) | [video-contact-sheet/processor.ts](../../app/processing/video-contact-sheet/processor.ts) | 是 | — | 未适配 |
| 42 | `video-mute` | Remove Audio from Video | video-tools | <https://webify.tools/en/video-tools/video-mute> | ready | [video-tools/video-mute.vue](../../app/pages/video-tools/video-mute.vue) | [video-mute/processor.ts](../../app/processing/video-mute/processor.ts) | 是 | W+M FFmpeg | 未适配 |
| 43 | `increase-video-volume` | Increase Video Volume Online | video-tools | <https://webify.tools/en/video-tools/increase-video-volume> | ready | [video-tools/increase-video-volume.vue](../../app/pages/video-tools/increase-video-volume.vue) | [video-loudness/engine.ts](../../app/processing/video-loudness/engine.ts) | 是 | W+M FFmpeg | 未适配 |
| 44 | `decrease-video-volume` | Decrease Video Volume Online | video-tools | <https://webify.tools/en/video-tools/decrease-video-volume> | ready | [video-tools/decrease-video-volume.vue](../../app/pages/video-tools/decrease-video-volume.vue) | [video-loudness/engine.ts](../../app/processing/video-loudness/engine.ts) | 是 | W+M FFmpeg | 未适配 |

## D. Compatibility Matrix

**读表方法。** 输入、限制、参数、触发、输出来自 C 中页面及模块。Pattern、Level、工作量、缺口、风险和批次为建议。编号可在 C、E–K 间对照。组合的第一项是主模式，“部分”只表示其中一个阶段可借用。主模式对应输入和操作形态，Level 衡量完整交付缺口。例如仅一次下载的 ZIP 仍需验内部成员。实时计算和设备指南不强归四类。

- **S** 为静态 JPEG/PNG/WebP。**I** 为 [非空、逐件验签与尺寸预检](../../app/processing/black-and-white/image.ts) 的 S，每件 ≤25 MiB、边 ≤8192、≤16,000,000 像素。**G** 为边 ≤32767、总像素 ≤67,108,864 的处理或画布约束。没有注明的输入字节上限不可由画布上限推断。
- **V** 为 [浏览器原生解码](../../app/processing/video-frames/open.ts)，要求时长有限且为正、宽高有效。未见共同的输入字节、时长或像素硬上限。**T** 为输出边 ≤4096、≤16,000,000 像素。**F** 为非空文件，按[设备判断](../../app/processing/video-mute/limits.ts)桌面上限 100 MiB、保守 50 MiB。**H** 还要求 MP4/H.264 或 WebM/VP8、VP9，音轨可测且非静音。
- **复杂度**独立于 Level。XS 复用完整既有交互，S 只需常规契约，M 有界扩展或新验证器，L 新阶段、多产物或高风险复核，XL 要重新界定交付或权限。评估包含现有测试可复用性，不按代码行数估时。**优先级**按 K 的批次及批内顺序。高风险表示可能的内容或权限影响，不代表发现传输。
- **实证边界**。文件选择后可直接处理的工具均需授权该单件。列表逐件授权且严禁目录扫描。输出列的文件均有页面导出/下载路径，明确标注的预览、复制、统计除外。E–H 的“现状”描述静态代码路径，“保留与验收”是后续要求。所有候选的真实运行、布局、网络零泄漏及输出正确性均为 **Unverified**。下文“未见”不代表无限制或保证不存在。

| # | Tool ID | Tool Name | Category | 输入及校验 | 参数 | 触发 | 输出 | Pattern | Level | 复杂度 | 主要缺口 | 隐私风险 | 优先批次 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | `smart-print` | Print Multiple Images on One Page | document-tools | 1–20 张 I，按指定顺序 | A4 方向、自动或每页 1/2/4/6 张、边距/间距、逐张转向 | 自动排版→手动导出 | 单 PDF | B+A | B | M | 图序、逐项旋转、毫米、导出即下载 | 中 · 原图/位置 | 8.3 |
| 02 | `save-your-paper` | Save Paper When Printing Images | document-tools | 1–20 张 I，有序 | 同 01，含自动排版 | 自动预览→手动导出 | 单 PDF | B+A | B | M | 同 01，读回实际张数与布局 | 中 · 内嵌图片 | 8.3 |
| 03 | `chinese-homework-printer` | Print Chinese Homework Photos | document-tools | 1–20 张 I，有序 | 同 01，含逐张 90° 旋转 | 自动预览→手动导出 | 单 PDF | B+A | B | M | 同 01，逐项身份 | 高 · 学生姓名/作业 | 8.3 |
| 05 | `sensitive-text-redactor` | Sensitive Text Redactor | privacy-tools | 单段文本 ≤200 万 UTF-16 单元 | 五类规则、多选、替换方式、自定文本、手选区间、逐条决定 | 改文防抖或刷新→复核 | 只读文本，可复制 | C 部分 | C | L | 文本授权、选区、审核、文本结果 | 高 · 凭据/原文 | 复核 |
| 06 | `sensitive-file-redactor` | Sensitive File Redactor | privacy-tools | 1 份 TXT/MD/LOG/JSON/CSV、DOC(X)、XLS(X)，≤10 MiB | 同 05 的规则与决定，重建/类型转换确认 | 手动扫描→复核→应用 | 单件同类文件 ≤64 MiB，DOC 转 DOCX | C+A | C | L | 两阶段、结构校验、有损确认 | 高 · 整份文件 | 复核 |
| 07 | `document-metadata-remover` | Document Metadata Remover | privacy-tools | 1 份 PDF/DOCX/XLSX/PPTX ≤10 MiB | 一次移除全部支持项，无逐项开关 | 自动检查→手动清除→复查 | 同格式副本或无可删项 | C+A | C | L | 属性范围、签名拒绝、残留核验 | 高 · 作者/历史 | 复核 |
| 09 | `video-frame-extractor` | Video Frame Extractor | video-tools | 1 个 video/*，V | 张数 1–100 或间隔 ≥0.1 s，最多 100 张 | 自动首批 10 张→手动再抽 | 逐张 JPEG 或 ZIP | D+A | B | L | 时间点序列、批次、归档 | 高 · 截帧/位置 | 8.5 |
| 10 | `screenshot-redactor` | Screenshot Redactor | privacy-tools | 1 张 S，G | 归一化矩形列表、实色/模糊/像素化、撤销重做 | 手绘复核→手动导出 | 同尺寸同格式图片 | A | C | L | 区域列表、变换、人工审查 | 高 · 屏幕秘密 | 复核 |
| 12 | `compress-image-to-target-size` | Compress Image to Target Size | image-tools | 1 张 S，G | 1,000–20,000,000 B，十进制 KB/MB ≤3 位小数，默认 100 KB，格式/缩放/条件底色 | 手动，迭代搜索 | 单图，达标/最佳候选/原件 | A+D | B | M | 单位换算、条件色、超限结果政策 | 中 · 原件回退 | 8.2 |
| 13 | `remove-metadata` | Remove Metadata | privacy-tools | 1 张 S，未见统一字节/像素上限 | 无，固定清理策略 | 手动 | 同格式图片副本 | A | B | M | 逐格式元数据白名单验证 | 高 · EXIF/GPS/残留 | 8.4 |
| 16 | `qr-generator` | QR Generator | image-tools | 单段文字或 1 个 UTF-8 TXT ≤64 KiB | 原文含换行，预筛 ≤5,596 UTF-16 单元，实际容量依内容和 M 纠错 | 编辑 250 ms 自动 | 1024² PNG 或 SVG | A 部分 | B | M | 文本来源、稳定快照、离线解码 | 高 · 可逆明文 | 8.4 |
| 17 | `local-llm-hardware-calculator` | Local LLM Hardware Calculator | developer-tools | 结构化模型或硬件参数，无文件 | 模型/硬件模式、内存、量化、上下文、KV、预留、筛选与排序 | 挂载后实时计算 | 估算、适配列表、明细，可复制 | — | B | M | 结构化输入、单位、实时表格 | 中 · 配置/部署意图 | 8.4 |
| 18 | `android-tv-debloat` | Android TV Debloat | developer-tools | 系统/路径、地址端口、粘贴包列表 | 平台、风险筛选、逐包选择、分级确认 | 手动解析→复核→脚本生成 | 指南、可复制命令、禁用/恢复脚本 | — | D | XL | 设备授权与真实效果不可验证 | 极高 · 设备/应用清单 | 暂缓 |
| 19 | `face-blur` | Face Blur Tool | image-tools | 1 张 I | 检测框启用、手动框 ≤64，模糊/像素化强度 1–100 或实色，原格式或 S，有损质量 40–100 | 自动检测→手动编辑/导出 | 单图 | A+D | C | L | 模型、框身份、人工漏检复核 | 高 · 人脸 | 复核 |
| 20 | `palette-extractor` | Palette Extractor | image-tools | 1 张 I | 色数 4/6/8/12、忽略白色、HEX/RGB/HSL | 选图/改参自动 | 色值可复制，CSS/JSON/PNG 可下载 | C+A | B | M | 稳定列表、空结果、交付选择 | 中 · 颜色/来源 | 8.2 |
| 21 | `make-picture-black-and-white` | Make Picture Black and White | image-tools | 1 张 I | 灰度/二值，条件阈值 0–255 默认 128，PNG/JPEG/可用 WebP | 自动预览→点击全量生成并下载 | 单图 | A | B | M | 预览与最终代次、导出即下载 | 中 · 图像内容 | 8.2 |
| 22 | `sprite-normal-map-generator` | Sprite Normal Map Generator | image-tools | 1 个静态 PNG ≤64 MiB，含平滑填充 ≤4,194,304 px | 强度/细节/体积 0–8，平滑 0.6–8，步 0.05，DirectX、帧宽高 | 选择/改参 250 ms 自动 | 法线 PNG、可选色图和帧 JSON | A+D | B | L | 小数联动、帧网格、多产物 | 中 · 美术资产 | 8.2 |
| 23 | `crop-image` | Crop Image | image-tools | 1 张 S，G | 自由/1:1/4:3/16:9/9:16，源像素矩形，PNG 或 JPEG/WebP 质量 1–100 | 拖动/键盘调整→点击即导出 | 裁剪图 | A | B | M | 源坐标、舍入、一次点击交付 | 中 · 画面主体 | 8.2 |
| 24 | `heic-to-jpg` | HEIC to JPG | image-tools | 1 个 HEIC/HEIF，含序列类型，未见字节上限，解码后 G | 固定首图、白底、JPEG 0.92 | 自动读取预览→手动 | 单 JPEG | A | B | M | HEIF 独立解码、主图对应 | 高 · 原片/多图 | 8.2 |
| 25 | `compress-image-with-pngdeer` | Compress Images with slimdeer | image-tools | 1 个 8 位 JPEG（1/3 分量）或 PNG/APNG ≤10 MiB，边 ≤8192，宽×高×帧 ≤400 万 | 固定优化，无用户质量参数 | 手动 | 同格式，可能回退原件 | A | B | M | 动画帧时序和方向验证 | 中 · 动画/原件 | 8.2 |
| 26 | `png-optimizer` | PNG Optimizer | image-tools | 1 个非空静态 PNG，验签/解码，拒动画，未见统一字节/像素上限 | 无，固定无损 | 手动 | 单 PNG，未变小用原件 | A | A | XS | 无新动作，须绑定回退结果 | 中 · 原件元数据 | 8.2 |
| 27 | `app-icon-alpha-remover` | App Icon Alpha Remover | image-tools | 1 个静态 PNG ≤10 MiB，边 ≤8192、≤1600 万 px，CRC/结构，拒 APNG | 白/黑/自定义 3 或 6 位 HEX | 自动检查→编码→验证 | 等尺寸 RGB PNG | A | B | M | 颜色归一、自动重算、PNG 块校验 | 中 · 透明层内容 | 8.2 |
| 28 | `favicon-generator` | Favicon Generator | image-tools | 1 张 S ≤20 MiB 或净化 UTF-8 SVG ≤1 MiB，边 ≤8192，≤1600 万 px | contain/cover、边距 0–30%、透明/实色、名称 120/短名 40、主题/底色 | 自动预览→手动导出 | ZIP 或单 ICO/HTML，可复制 HTML/manifest | A | B | L | 文本/颜色、归档与引用校验 | 中 · 品牌/清单 | 8.2 |
| 29 | `svg-optimizer` | SVG Optimizer | image-tools | 1 个 SVG ≤5 MiB | 精度保留或 2–5，多轮、去元数据/注释 | 选择/改参自动 | SVG，可复制 | A | B | L | 惰性 XML/CSS 验证、自动重算 | 高 · 主动内容/外链 | 8.2 |
| 30 | `svg-animation-presets` | SVG Animation Presets | image-tools | 1 个 SVG（UTF-8/UTF-16 BOM）或确认粘贴，≤1 MiB | 10 预设，draw 有条件，时长 0.2–10 s、延迟 0–5 s 步 0.1，5 缓动、重复 1/2/3/无限、4 方向 | 实时预览→选择导出 | SVG/CSS/HTML，可复制 | A 部分 | C | L | 粘贴授权、多形态导出、视觉验收 | 高 · 活动内容 | 复核 |
| 32 | `split-pdf` | Split PDF | document-tools | 1 份 PDF，首 1 KiB 验签、可读未加密、≥1 页，未见字节/总页硬上限 | 逐页或逗号分组，1 基闭区间，组内升序，无重复/重叠 | 读取后手动 | 逐组 PDF 下载，无 ZIP | A+D | B | M | 范围列表、成组独占保存 | 高 · 文件拆分泄露 | 8.3 |
| 33 | `pdf-to-image` | PDF to Image | document-tools | 1 份 PDF ≤50 MiB、1–100 页，拒密码/权限限制 | 全部或去重按页排序，PNG/JPEG，质量 1–100 默认 90，150/216/300 DPI | 自动缩略图→手动转换 | 单图或多页 ZIP，总图 ≤128 MiB | A+D | B | M | 页集合、降采样、ZIP | 高 · 页面内容 | 8.3 |
| 34 | `image-to-pdf` | Image to PDF | document-tools | 1–20 张 I，合计 ≤80 MiB、4000 万 px | 有序，可移除，A4/Letter/适图，边距 0/10 mm，方向自动 | 读入→手动 | 单 PDF，一图一页 | B+A | B | M | 图片列表身份、几何、图页比对 | 高 · 姓名/嵌入 EXIF | 8.3 |
| 35 | `document-viewer` | Document Viewer | document-tools | 1 份 PDF/DOC/DOCX/TXT/MD ≤50 MiB，核后缀及 MIME/签名 | 翻页、浏览、链接 | 选择自动打开→按需渲染 | 仅视觉预览，无结果下载 | C 部分 | D | XL | 缺可验收交付和逐页完成契约 | 高 · 整文/外链 | 暂缓 |
| 36 | `markdown-to-html` | Markdown to HTML | document-tools | 编辑文本或 1 个 .md/.markdown/.txt，UTF-8 ≤5 MiB，拒二进制控制符 | 正文、预览/代码视图，换行归一 | 初始化或编辑 180 ms 自动 | HTML 片段复制或整页 HTML5 下载 | A+C | B | M | 文本快照、片段/整页、惰性验证 | 高 · 文档/联网图片 | 8.3 |
| 37 | `document-field-extractor` | Document Field Extractor | document-tools | 1 份 PDF、DOC(X)、XLS(X)、TXT、MD/Markdown ≤10 MiB | 1–32 个唯一键、别名、精确/包含、页/表、方向、引用或表头行 | 自动读→手动提取→复核 | JSON 复制/下载，可有 null | C+D | C | L | 字段结构、范围、候选消歧 | 高 · 字段/隐藏表 | 复核 |
| 38 | `word-counter` | Free Online Word Counter | text-tools | 单段 textarea，无声明长度上限 | 正文，统计规则固定 | 实时或延后更新 | 统计数字，无下载 | C 部分 | B | M | 文本授权、编辑代次、数值读取 | 高 · 私密原文 | 8.4 |
| 39 | `file-text-count` | File Word Counter | text-tools | 1 份 PDF/DOC/DOCX/TXT/MD ≤50 MiB，后缀优先、MIME 兜底 | 无，按格式提取，无 OCR | 自动读取→提取→计数 | 统计与适用的页数，无下载 | C | B | M | 多格式正文独验、统计字段 | 高 · 正文/统计 | 8.4 |
| 40 | `video-thumbnail` | Video Thumbnail Generator | video-tools | 1 个 MP4/WebM，V，签名/MIME/后缀 | 以秒取当前帧，步 0.1，原比或 16:9/9:16/1:1，拖裁、标题 ≤80 字/3 行、位置颜色大小 | 加载→选帧构图→手动导出 | PNG 或 JPEG 质量 40–100，T | A+D | C | L | 时间点、矩形、文字与视觉确认 | 高 · 肖像/标题 | 复核 |
| 41 | `video-contact-sheet` | Video Contact Sheet Generator | video-tools | 1 个 MP4/WebM，V，签名/MIME/后缀 | 4/9/16/25 格，2–5 列，间隔 0–24，时间/编号、黑白背景、格式质量 | 加载→手动生成 | PNG 或 JPEG 质量 40–100，T | A+D | B | M | 采样序列、标签与拼版核验 | 高 · 多帧画面 | 8.5 |
| 42 | `video-mute` | Remove Audio from Video | video-tools | 1 个 MP4/WebM，F，须有音轨，未见独立时长/像素上限 | 固定取首个有效视频流，索引 0–31，去音轨/字幕/数据 | 自动探测→手动 | 同容器无声视频 | D+A | B | M | 负向轨道断言、比例容差、替换保护 | 高 · 影像/丢轨 | 8.5 |
| 43 | `increase-video-volume` | Increase Video Volume Online | video-tools | 1 个 H，≤600 s | 提高，目标比测量高 >0.2 LU，预设或自定 | 自动分析→手动归一→复测 | 同容器，复制视频，单音轨 | D | B | L | LUFS、真峰值、受限结果、离线隔离 | 高 · 声纹/附轨 | 8.5 |
| 44 | `decrease-video-volume` | Decrease Video Volume Online | video-tools | 1 个 H，≤600 s | 降低，目标比测量低 >0.2 LU，预设或自定 | 自动分析→手动归一→复测 | 同容器，复制视频，单音轨 | D | B | L | 同 43，反向边界 | 高 · 对话/附轨 | 8.5 |

### 交互与预算补充

**按参数类型对照。** 09 张数、21 阈值、33 质量和 41 列数可按整数读回。12 允许缩小、20 忽略白色、22 DirectX、41 时间标签是布尔值。21 模式、33 DPI 档位、34 纸型和 41 背景为有限枚举。12 底色、21 阈值和 33 质量可借用条件参数的检查思路。新控件的提交方式和适用条件仍须单独核准。09 是时间点序列，40 是单一取帧时刻，都不能直接套用裁剪的起止区间。其余小数、文本、列表、区域与依赖关系的边界见 I。

以下限定只适用于对应的代码路径。后续宿主在业务限制之内另设总输入、解码面积、内存、时间、输出总量/件数和磁盘预算，无上限声明时尤其需要先限量再解码。超限、未知大小或无法验证时停下。

| 编号 | 代码中影响规划的具体条件 |
| --- | --- |
| 01–03、34 | [打印布局](../../app/composables/useSmartPrint.ts) 的边距为 [0,105) mm，间距 ≥0 mm，仍需实际排得下。逐件检查失败可能只加入问题列表。前三项没有 34 的 [80 MiB/4000 万像素批量上限](../../app/processing/pdf-image/shared.ts)，宿主须限总量。34 的页面设置不沿用打印布局的任意数值。 |
| 05、06 | [规则](../../app/processing/redaction/types.ts)有邮箱、电话、IP、卡号、令牌，可替换、局部遮挡或自定。[校验](../../app/processing/redaction/validation.ts)要求自定内容非空且无非法字符，≤128 码点，界面 maxlength 256 不能替代它。≤1 万命中，每页最多复核 50 条。手选文本边界不能拆代理对。 |
| 06 | [适配器](../../app/processing/redaction/file-adapters/)按类别处理。文本 UTF-8 或 UTF-16LE/BE，拒二进制。总 200 万 UTF-16 单元，结构化分段 ≤5 万、每段 ≤50 万。Office 归档 ≤2048 项、单项 ≤12 MiB、展开 ≤64 MiB、压缩比 ≤200，XML 深 ≤128、节点 ≤20 万。表格 ≤64 表、10 万格、单格 ≤32767 字符、面积限 200 万，预览上限 2 万字符。拒绝加密、损坏或不安全输入。 |
| 07 | [专属限制](../../app/processing/document-metadata/types.ts)与 Office 归档预检并用。XML ≤8 MiB、深 64、10 万节点，属性 ≤2048、单项 ≤65536 字符、总 200 万。PDF 1–2000 页、≤10 万对象。加密、签名、合规保护、宏或不支持的 XMP 等拒绝路径必须保留。 |
| 09、21、33、40–44 | [原生视频等待](../../app/processing/video-frames/open.ts)默认 15 s，09 主线程单帧编码计时 30 s。21 的 W 有 45 s 终止计时。33 的读取与渲染分别有 30 s 和 45 s 计时。42–44 [FFmpeg 客户端](../../app/processing/video-mute/ffmpegClient.ts)每次探测 60 s、执行 180 s。这些是局部等待，宿主还应限制全程累计预算。 |
| 09、10、12 | [抽帧](../../app/processing/video-frame-extractor/timestamps.ts)单张取中点，多张按末帧安全时间分布，间隔模式不得越过张数限制。截图有损重编码质量固定 0.92。目标压缩允许保留原格式或另选 S、允许缩小开关，仅在输出 JPEG 且源可能透明时可选底色 `#RRGGBB`。[单位换算](../../app/processing/target-size/units.ts)按十进制四舍五入至字节，不能使用二进制 MiB。 |
| 17 | [引擎](../../app/processing/local-llm-hardware/engine.ts)为本地估算。GPU/统一内存/CPU，内存 0–16384 GiB，GGUF 覆盖 0.000001–16384 GiB。模型参数 1–4×10¹²，注意 UI 的十亿单位。上下文 1–1048576、层数 1–1024、KV 头 1–256、头维 1–2048、开销 0–100%，另含权重量化、缓存精度和预留。 |
| 18 | [包清单](../../app/processing/android-tv-debloat/package-list.ts) ≤256000 JS 长度单位、≤2000 个去重合法包名、每个 ≤255。Windows/macOS/Linux、路径、IPv4/IPv6、端口 1–65535 供[本地生成说明与脚本](../../app/processing/android-tv-debloat/adb.ts)。不授予设备权限。 |
| 22、23、30 | [精灵图预算](../../app/processing/sprite-normal-map/settings.ts)看整张图加平滑填充，逐帧尺寸须整除。裁剪以 [outputCrop](../../app/processing/image-crop/geometry.ts) 的源像素整数矩形为准。[动画 SVG](../../app/processing/svg-animation/source.ts)限 2000 元素、深 40、CSS 65536 字符、文本 16384 字符、选择器 160、展开成本 24000。 |
| 37 | [字段限制](../../app/processing/document-field-extractor/types.ts)按格式限 300 PDF 页、20 万文本片段、5 万块/行、200 万字符。键/标签/引用 ≤160，别名总长 ≤600，候选 ≤100，预览 ≤12。[表格](../../app/processing/document-field-extractor/spreadsheet.ts)预检 ≤64 表、10 万格、4096 合并区、单值 ≤32767 字符，不能照搬 06 专用面积规则。Excel 方向 auto/right/below 或按引用、表头与目标行定位。 |
| 43、44 | [分析](../../app/processing/video-loudness/analysis.ts)核容器和报告的音视频流时长，默认或首条音轨。预设 −14/−16（默认）/−23 LUFS，自定 −36 至 −5，步 0.1。[输出](../../app/processing/video-loudness/normalization.ts)一条视频和一条 AAC 或 Opus 音频，移除额外轨道。时长差 ≤0.25 s，真峰 ≤−1.5 dBTP，偏离目标 >0.5 LU 标受限，实际变化仍须方向正确。 |

**定位源码。** E–H 中页面行号指 C 的对应页面。以 use 开头的名称位于 [app/composables](../../app/composables/)，组件位于 [app/components](../../app/components/)，其余模块名相对 [app/processing](../../app/processing/)，同目录文件可从 C 的主模块追溯。

## E. Level A Tools

**可直接适配。** 仅 26。现有 PNG 无损与 unchanged 语义、单图文件权限、图像解码、独占保存及回读可组合。无需引入新参数类型、动作或引擎。仍须批准新 ID 的严格定义并证明两个输出分支。

| # / 工具 | 源码线索与状态、取消、结果有效性 | 精简布局必留区域、交付核验与边界 |
| --- | --- | --- |
| 26 PNG Optimizer | image-transform/processor:66–71，image-compression/processor:79–87，useImageTransformOutput。沿用选图就绪、单次执行、取消终止和换代失效。 | 保留状态、比较、主/预览下载。限定 PNG，核签名、MIME、尺寸、解码像素、字节与原件完整性。无收益须核对原件，不能报压缩成功。 |

## F. Level B Tools

**有限扩展。** 共 27 项。可沿用部分动作，但完整业务范围至少还缺一种可验证的参数、事件、授权或输出检查。具体复用组和版本判定见 I，按批次收敛，不按最简单的单个样例推定全量支持。

| # / 工具 | 源码线索与状态、取消、结果有效性 | 精简布局必留区域、交付核验与边界 |
| --- | --- | --- |
| 01 Print Multiple Images on One Page | SmartPrintPage、useSmartPrint:20–52、178，print-layout。有效列表与布局同时就绪，读取/导出可取消，改图或参数撤销旧导出。 | 保留列表、移动/移除、旋转、纸张预览、DPI 警告。核每页几何、图序、方向、出界和空白，禁止调用打印机。 |
| 02 Save Paper When Printing Images | 本页委托 SmartPrintPage，同一 useSmartPrint 读取与导出代次，可取消。坏文件可能只进 issues，核足数才就绪。 | 保留纸张设置、逐项操作、布局与质量提示。独验页数与摆放，不能承诺绝对最省纸。 |
| 03 Print Chinese Homework Photos | 本页同一 SmartPrintPage 与 useSmartPrint。增删、换序、旋转都影响布局与代次，可取消读/导出。 | 保留排序、旋转、预览与警告。按授权逐页比对，不读取或转述作业内容。顺序或朝向不明交用户。 |
| 09 Video Frame Extractor | video-frames/open、video-frame-extractor/{video,timestamps}。元数据可用后首次抽取，抽取/打包需区分。可取消，代次与中止防迟到，改参须清旧批。 | 保留进度、帧列表、预览弹层与打包区。逐帧验时间、图像、顺序和归档成员；容差按实际 seek 另测，不能宣称逐帧精确。 |
| 12 Compress Image to Target Size | target-size/{constants,units,dimensions,compress}，settingsKey 与 useStaleResult。有效目标才执行，取消与改参失效。 | 保留目标、保持原格式或另选格式、JPEG 底色、缩放和超限告警。读回实际字节、格式、尺寸与透明策略，超限或原件不当达标，例外需另行决定。 |
| 13 Remove Metadata | image-transform/processor:88、metadata:83–148，useImageTransformOutput。读图后可执行，可取消，换代中止，清理分支早于画布限制。 | 保留原图、状态、预览和下载。按明确政策核段/块、方向 2–8、ICC/颜色、允许的 Adobe 数据和像素。EXIF 空值不足为证，发布前另审画面。 |
| 16 QR Generator | 页面:73–124、198–233、qr-generator/text。拒二进制控制符/PDF 头。fileRequest 与中止，清空打断，无单独取消。替换失败须确认来源。 | 保留文本/TXT、容量错误、Canvas、预览弹层与两下载位。按所选格式独立离线解码逐字核对 CRLF 等，不访问载荷链接。 |
| 17 Local LLM Hardware Calculator | useLocalLlmHardwareCalculator:23–145、engine:5–13、data/local-llm-models。有效值驱动 computed，无单次任务和取消。 | 保留模式、下拉浮层、筛选、MemoryBreakdown。核输入快照、公式、边界、不确定值和排序，无设备探测或性能实测，不跟随参考链接。 |
| 20 Palette Extractor | palette/{extract,colors,export}。Canvas 缩样至 160 边界，ColorThief 本地计算，watch 中止并比较源和结果引用，无单独取消。 | 保留色块、数量、过滤及空态。优先读取请求色值。核有序去重、数量可不足或空、转换和导出色卡，不为凑数编色。 |
| 21 Make Picture Black and White | useBlackAndWhite:65、108，black-and-white/render。100 ms 防抖，预览长边 ≤1200，可取消，代次与 Abort 守护。 | 保留比较弹层、阈值与进度。预先监听，验全尺寸、灰阶/阈值、JPEG 白底及有损误差。预览不交付。 |
| 22 Sprite Normal Map Generator | sprite-normal-map/settings:3–45、generator.worker:30–75，useSpriteNormalMap。整除且预算合法才启动，换代终止旧 W，无独立取消。设置错误可见上一版，须核 canDownload 与本轮参数。 | 保留设置、生成状态、下载与 SpriteLightingPreview。光源拖动只影响预览。核分帧坐标/张数、通道方向、尺寸和跨件关联，主观效果另审。 |
| 23 Crop Image | image-crop/geometry:21、145，页面:109、287。输出矩形、格式及有效质量变化令 exportGeneration 失效，无显式取消。 | 保留手柄、方向键与数值回读。100–400% 缩放仅显示。只接受用户明确矩形，核方向/整数边界及像素内容，要求代选主体时转人工。 |
| 24 HEIC to JPG | image-transform/processor:72–110、heic.worker、useImageTransformOutput。等预览读完，W 必需，取消/换源中止，代次保护。 | 保留读入、PNG 预览及实际下载位。宿主先限解码量，核所选图、方向、白底与输出尺寸。不得默丢用户要求的其他帧。 |
| 25 Compress Images with slimdeer | pngdeer/{validation,pngdeer.worker}、usePngdeerOutput。头部/结构预检，就绪后处理，取消/换图中止并换代。 | 保留源、比较、节省量和下载。验 JPEG 朝向、APNG 帧数/延时/循环和回退字节。静态子集可先评，不能据此宣布动画通过。 |
| 27 App Icon Alpha Remover | 页面:96–108、205–303、338–391，png/{inspect,encode-rgb,validate-rgb}。改有效色 250 ms，generation、encodeToken 与 outputColor，无手动取消。 | 保留色板/HEX、检测、Canvas 对比和下载。无效草稿或换图失败停止。验 8 位色型 2、无 alpha/tRNS 与合成像素。 |
| 28 Favicon Generator | useFaviconGenerator:73–132、148–194，favicon/{source,svg,model}。SVG ≤1500 元素、深 32、style ≤32768。60 ms 预览，读可取消，源/布局/清单改动中止旧导出。 | 保留设置、预览和各导出位，圆角蒙版仅预览。验 9/10 项、ICO 16/32/48、6 PNG、manifest、HTML 与可选 SVG，核相对引用，失败换源停。 |
| 29 SVG Optimizer | 页面:60–90、210–295、321–344，svg/{measure,optimize,svg-optimize.worker}。DOMPurify 与 SVGO 前后净化，取消/重试、代次与 Abort，失败换源停。 | 保留设置、源码/对比、取消和下载。核静态结构、外部引用与隔离渲染；不得访问保留的 HTTP(S)/mailto 锚。需要视觉等价时用户确认。 |
| 32 Split PDF | pdf/info、split-pdf/{ranges,split}。页数和范围合法才就绪，W 可取消，编辑清旧组并换代。 | 保留页数、范围错误、进度和各下载位。按用户书写的组序逐件解析并比源页，逐页模式限件数，部分失败不报整组成功。 |
| 33 PDF to Image | pdf-image/{geometry,shared}、pdf/loader、usePdfImageOutput。缩略每批 12 页，读/导出可取消，改选或参数变化作废。 | 保留分页选区、DPI/质量及缩放提示。核页码映射、实际栅格长边 ≤4096 且 ≤1400 万 px，内嵌图限 3200 万 px，独立限额解包比对。 |
| 34 Image to PDF | pdf-image/{shared,geometry}、usePdfImageOutput。读完校总量，忙时锁定，可取消，换序/设置清结果。中间图和输出各限 128 MiB。 | 保留列表、箭头/拖动、页面设置及下载。独验页数、实际顺序、方向、边距与嵌入图，保留原件。 |
| 36 Markdown to HTML | 页面:56、112、176、215、300，markdown-to-html/{input,document}。读取可取消，readGeneration，更新时禁导出。读失败/取消可留旧文或示例，须绑定新来源。 | 保留编辑器、错误、代码与 sandbox 预览。核 markdown-it 禁原始 HTML、DOMPurify、CSP 及 URL。导出可载远图，只做离线惰性核验，不打开联网页面。 |
| 38 Free Online Word Counter | 页面:26、42、94、110，text-stats/types。短文同步，≥2 万/20 万分别延后 120/400 ms，updating 隐藏旧值，清空/卸载撤计时，无手动取消。 | 保留编辑器、更新态与字段。禁自动读写剪贴板，复制涉及原文。按汉字、拉丁词/数值、字素、句段行与阅读时间规则独验，只读请求统计。 |
| 39 File Word Counter | 页面:83、102、203，file-text/{detect,pdf,doc,docx,markdown}、text-stats。重置/换源中止换代，阶段提示延迟 200 ms，无正文/扫描件须按失败处理。 | 保留来源、进度、错误、统计与页数。按授权独立解析再核聚合值，不读取 DOM 全文，不把无正文报成零词。 |
| 41 Video Contact Sheet Generator | video-frames/{open,sampling,seek}、video-contact-sheet/layout。读/执行令牌、中止和失效保护，取消后不可交付旧画布。 | 保留播放器、设置、进度、拼图和预览弹层。核格序、每格采样与时间标签、格边 ≤480、最终边界和编码。 |
| 42 Remove Audio from Video | 页面:198–212、313、362，video-mute/{removeAudio,validateVideoOutput}。分析/处理可取消，任务号与终止。无效类型/空件可早于 releaseResult 返回，下载函数依赖 result，存在沿用风险。 | 保留探测、无音频提示、预览、取消和下载。只按明确丢轨意图执行，独验无音频/字幕/数据、视频编码/尺寸/帧，时长差 ≤max(0.5 s, 2%)。先证明失败替换不会交付。 |
| 43 Increase Video Volume Online | VideoLoudnessTool、useVideoLoudness:90–108、video-loudness/{analysis,normalization}。分析成功且方向合法才执行，目标改动清结果，取消换代、终止引擎。 | 保留原/目标响度、播放器、峰值警告和取消。额外轨道丢弃须授权，独立复测提升方向、峰值、时长和轨道，不能把受限输出说成达标。 |
| 44 Decrease Video Volume Online | 同一 VideoLoudnessTool、useVideoLoudness 与 normalization.directionIssue，方向独立。目标改变即失效，分析与生成可取消，拒迟到。 | 保留测量、方向错误、播放器、警告和下载。独验下降、静音拒绝、峰值与主轨对应。丢轨须授权，核取消后的无结果状态。 |

## G. Level C Tools

**需要人工决定。** 共 8 项。可授权本地准备、扫描、解析或预览。用户的决定和不能代办的环节见右列。确认前不得擅自导出、复制、分享或宣称安全。

| # / 工具 | 源码线索与状态、取消、结果有效性 | 精简布局必留区域、交付核验与边界 |
| --- | --- | --- |
| 05 Sensitive Text Redactor | useTextRedaction、redaction/{validation,task}。300 ms，≤4 万同步不可抢占，长文 W 30 s 可取消。编辑清结果并换代，决定变化重算，复制复核当前值。 | 保留编辑器、选区、RedactionReview 分页及结果。可扫描，用户核漏检、保留项和去向。对照替换范围读 textarea.value，不默认复制或回传全文。 |
| 06 Sensitive File Redactor | useFileRedaction:23–95，redaction/file-adapters。保留解析态，分阶段各 30 s，取消终止 W。换文件/规则清扫描，改决定/样式/确认撤销输出，下载再查。 | 保留错误、预览、命中、结构警告与下载。可扫描，必须由用户决定保留项、Office 重建和 JSON 类型变化。重开全件核授权差异，不能仅看截断预览。 |
| 07 Document Metadata Remover | useDocumentMetadata:28–105，document-metadata/{types,ooxml,pdf,task}。每操作 30 s，可取消/重试，重置换代。无可删项即停，只有空闲且 verified 才可下载。 | 保留 PropertyList、部分成功与残留警告。可检查，用户确认全清及残留范围。独验属性、PDF 页几何/流或非目标包内容。不得声称匿名。 |
| 10 Screenshot Redactor | ScreenshotRedactorCanvas，screenshot-redactor/{types,render}、processor:96–148。就绪后拖选，编辑 invalidateExport，导出代次和中止，可取消。 | 保留缩放、平移、历史、对比与两个下载位。方向校正后 x/y/w/h 在 0–1 内，正面积，最小拖动 8 CSS px。用户逐块核残留。验扁平化图像，不能以模糊代表安全。 |
| 19 Face Blur Tool | face-blur/{image,render}、detect:53，页面:82–84、232。检测可退主线程或手标，换图中止，改区撤旧导出，取消绘制不等于中断检测。 | 保留 FaceBlurEditor、检测状态、手绘和预览。可标候选，必须由用户确认每张人脸、漏检与遮挡强度，再核输出覆盖。不得把置信度当匿名保证。 |
| 30 SVG Animation Presets | useSvgAnimationPreview:60–181、svg-animation/{source,svgElements,animationPresets}。读入令牌/取消，净化后按当前配置生成。需区分加载与预览完成。 | 保留净化警告、选项、sandbox iframe 和 CSP。可校结构与时间，用户确认动画、减弱动态及嵌入语境，不执行导出脚本、不代粘贴。 |
| 37 Document Field Extractor | useDocumentFieldExtractor、document-field-extractor/{types,parse,match,spreadsheet}。open/match 各 30 s，取消销毁，revision 与 controller，改键清结果，改候选撤旧导出。 | 保留字段、范围、来源、候选及 JSON。可提候选，用户确认授权来源与歧义，未决阻断。依状态区别缺失与错误，逐值溯源，不跨隐藏表、不推填。 |
| 40 Video Thumbnail Generator | video-thumbnail/{capture,crop,text,encode}。load/capture/run 与 exportKey 控制迟到，支持取消，失败替换需防沿用旧图。 | 保留播放器、拖动裁剪、标题预览和结果。可按给定时刻取帧，用户确认帧与文字无截断遮挡，核来源时间、矩形、尺寸和可解码格式。 |

## H. Level D Tools

**暂缓与复评条件。** 共 2 项。保留人工使用方式。若目标或授权边界改变，按右列重新评审，当前不开放自动执行。

| # / 工具 | 源码线索与状态、取消、结果有效性 | 精简布局必留区域、交付核验与边界 |
| --- | --- | --- |
| 18 Android TV Debloat | 页面:83、106，android-tv-debloat/{package-list,adb}，SetupGuide/ReviewPackages/ScriptExport。解析去重并报忽略数，粘贴重置结果，选择变化重置许可，同步无取消。 | 保留指南、风险与恢复提示。关键项锁定，高风险与未知项需分别同意。禁止代选、生成交付脚本、连接或操作设备。只有独立定义只读清单审查、隔离设备与可验证输出后再评。 |
| 35 Document Viewer | 页面:78、97、210–247，document-viewer/{detect,text,sanitize,pdf}。换源/重置换代并中止销毁。opened 后 PDF 仍可能逐页失败，TXT 截至 20 万 JS 字符。 | 保留 DocumentSurface、懒加载 Canvas（宽 ≤1000、DPR ≤2）、净化 iframe 及错误。严禁全页快照、跟随链接。待限定授权页/字段、截断及页级独验后再评。 |

## I. Shared Capability Gaps

**版本判定。** “复用”指可以沿用现有形状与动作，仍需新增该工具的严格定义和对应宿主支持。“参数”指优先以有限值、单位、范围或读回条件表达。若严格旧宿主看不懂新的类型、动作、枚举语义、检查项或输出结构，应评审下一版 Schema（可称候选 3，未定版），同时明确要求支持该版和相应能力的宿主。既有 Schema 1/2 及六项定义保持不动。单工具已发布步骤或交付约束变化单独评估 Recipe 版本。只有破坏必要属性、状态或身份语义才评估契约升版。没有可据以承诺的通用宿主版本号。

P0 为最先验证的安全和交付基础，P1 为同批共用的有限扩展，P2 随后续场景引入，复核项先评估安全设计。编号对应 D。每行最后的“宿主”均指本机，不能转移到 MCP 服务。

| Capability | Related Tools | Existing Support | Required Extension | Risk | Priority |
| --- | --- | --- | --- | --- | --- |
| 单图与未变小 | 26、25 的静态子集 | 已有单件、无损条件、原件回退、文件独验 | 26 可复用既有动作，无新宿主能力。25 全量另需动画检查 | 把原件当处理件 | P0 |
| 自动执行与实时结果 | 05、09、16、17、20–22、27、29、30、36、38 | 自动 EXIF 读取、等待和代次 | 可用 wait_for / verify 表示一次稳定结果。多次防抖需定义最终生效输入、预览与产出关联、忙闲后双读。新增阶段语义才升版 | 定时器或旧画布冒充完成 | P0 |
| 生成同时下载 | 01–03、19–21、23、28、30 | click、download、下载监听 | 先核 download 能否约束一次点击和有界等待。若须在结果成立前监听，定义单次触发、暂存、事后复核和失败销毁，禁止补点。新时序需版本支持 | 漏接或重复下载 | P0 |
| 数值单位、条件、颜色 | 01–03、12、17、19、21–23、27–30、33、34、40、41、43、44 | 整数、布尔、枚举、条件、毫秒 | 可无损映射时沿用现有控件读回。其余仅扩参数，明确十进制、符号、步长、单位、舍入、色值或百分比及依赖。新类型需升版，无需任意表达式 | 选中值与实际值偏离 | P1 |
| Canvas 与源坐标 | 10、19、23、40 | 有尺寸读回，无矩形或区域集合 | 优先现有键盘/控件和源像素矩形。规范化坐标需方向、边界、换算与反读。只有必须手势时才评估受限区域动作及宿主版本，任意屏幕坐标不准入 | 错裁、遮挡漏失 | P1 / 复核 |
| 新格式和内容独验 | 12、13、16、19、21–29、33、34 | 静态图解码、PDF 页解析 | 文件仍为 local-file。补宿主端 HEIF、APNG、元数据块、PNG 结构、颜色/阈值、法线图、QR 或图页核验。检查词或能力声明增加时按严格版本处理 | 只验扩展名漏错 | P1–P2 |
| 有序图片与页面列表 | 01–03、32–34 | 有序 PDF 与 confirm_order | 复用授权列表和移动。把文件身份与页数分离，声明旋转、页面分组/选择、原始顺序与几何，新增列表语义需升版。32 的分组是参数 | 漏图、乱序或重复页 | P1 |
| 多文件输出 | 09、22、32 | 单独一次文件交付 | 需要有上限的成员清单、逐件事件与原件保护、整组一致性及失败清理。新输出基数/收据和宿主支持需要升版 | 部分交付或覆盖 | P1 |
| 归档输出 | 09、28、33 | ZIP 外层可视为一个文件 | 沿用单件保存，增加宿主惰性解包核验及格式规则。目录逃逸、重复名、链接、层数、解压比及总字节有界。无需默认增加 ZIP 输出类型 | 解压炸弹、成员错配 | P1 |
| 文本来源与处理 | 05、06、16、28、30、36、37、38、40 | 只有受限表单和本地文件 | 明确授权文本、编码/换行、长度、空值、只读结果与日志隔离。可走 TXT 文件的先复用选择，但不能暗建临时文件或读取剪贴板。新文本输入需升版 | 原文、密钥、提示注入 | P1 / 复核 |
| 结构化数据、计算器 | 05、07、17、20、37–39 | local-data、按字段读取 | 复用 read_result 和字段授权。另需有界列表、来源、缺失/空/错误、计量单位和独立算法核对。17 另需结构化无文件输入，先按参数扩展评估 | 编造缺字段、区域化数值 | P2 |
| 活动文档与代码 | 28–30、35、36 | 文件独占保存，缺内容策略 | 仅做惰性解析和隔离渲染，核 MIME、结构、净化、外链和 CSP。独验可先在宿主实现，新增验证语义再升版 | 主动内容及隐式联网 | P1 / 复核 |
| 时间点、采样、流、响度 | 09、40–44 | 整数毫秒时间段、有界处理、取消和视频解码 | 复用任务编号与预算。点/间隔要精确换算秒、核时间戳与拼图。42 需禁止流与相对误差，43/44 需独立音频测量。新参数或轨道语义须宿主明确支持 | 过载、丢轨、误报达标 | P2 |
| 人工确认 | 05–07、10、19、30、37、40 | 文件或字段授权、停止 | 可先停止并由用户接手。若需继续，须有本地可信确认界面、绑定当前对象/代次/决定、超时撤销与恢复杂验。新确认动作需升版 | 代签、误披露 | 复核 |

**模式结论。** 文本编辑与稳定结果读取值得作为共用流程评审。计算器当前仅有一例，先验证无文件输入和单位化结果。多件交付、归档核验属于输出问题，坐标属于参数或受限交互，人工决定属于权限边界。不建议现在增加通用脚本、任意 DOM 选择、设备操作、模板引擎或跨工具运行时。无法识别版本时应在导航前返回 `unsupported_schema_version`，缺能力则停止，禁止忽略检查继续执行。

## J. Security & Privacy Assessment

### 逐项权限判定

每项的默认策略由 C 的本地与引擎列、D 的输入/输出和隐私列、E–H 的停点及下列覆盖表共同给出。38 项静态处理路径均在浏览器，本次未发现把用户文件、原文或实际结果发给 Webify MCP 或第三方处理服务的调用。下表覆盖全部 38 项。所有可自动化结论均以未来完成适配、宿主具备明确授权和独立验证为前提。**目前 38 项均未开放，运行时请求审计全部 Unverified。**

| 编号 | 最小授权与输出风险 | 允许的自动化边界 |
| --- | --- | --- |
| 01–03、34 | 每张图、身份、顺序、旋转、排版及新文件目的地。PDF 可能携带原图、内嵌标记和学生信息 | 目标明确可自动导出。少一张、未经授权重排、无法接受的清晰度提示均停止。无实体打印权限 |
| 12、13、21–29 | 单件和明确设置，含允许降尺寸、透明层、坐标、清理范围、清单内容与输出成员。原件、EXIF/GPS、图层内容可能保留 | 可自动执行确定的变换。超标交付、主观构图、丢帧、对外匿名或视觉等价要求转人工。SVG、ICO、HTML 不作为指令 |
| 16、17、20、36、38、39 | 指定文字/文件/结构化值与请求字段或一个输出。明文二维码、模型配置、色表、文本统计都可能敏感 | 可限定输入与结果后自动核验。拒绝默认读取剪贴板、DOM 全文、无关字段、内置示例或远程参考资料 |
| 32、33 | 单份文档与明确页组/选择，以及允许的所有输出成员 | 许可范围内可自动，密码、损坏、限制、超限或部分失败即停。不得扩大选页、绕过保护或解包到任意路径 |
| 09、41–44 | 单段视频、采样或轨道策略、资源和目的地。截帧、声纹、画面与附轨有风险 | 可按确切参数自动。未同意删除额外轨道、输出质量降级或受限结果时停。不得自动播放外部媒体或无限等待 |
| 05–07、10、19、30、37、40 | 仅授权输入和本地必要候选。脱敏稿、脸框、属性、文档字段、画面和活动内容均可能敏感 | 仅自动到 G 的复核点。确认必须来自用户且绑定本次输入、工作区、参数、候选和交付去向。改动、取消、超时或换页后作废，禁止代勾 |
| 18、35 | 设备包、路径、地址与完整文档均可能敏感 | 暂不交付。仅网页说明或浏览不构成设备、脚本、跟随链接、截屏或全文权限 |

**本地与模型边界。** 宿主可在本地取得用户指定的文件或数据，发现端只需 ID 与语言。浏览器的本地解析不能保证模型提供方看不到用户写进提示、网页快照或工具回执的内容。按请求最小化读取，禁止将路径、文件名、文本、元数据、Blob URL、命令或凭据放进契约属性、埋点、日志、截图或缓存。写新文件需独占目标、磁盘回读与原件完整性复核。剪贴板、对外打开、共享、覆盖原件分别需要授权，本轮没有执行。

### Agent Mode 适配条件

[模式识别](../../app/agent/mode.ts)只匹配显式注册的本地化路径与唯一的 `mode=agent`。未适配项即使附带查询也保持普通模式。后续按[初始文档](../../app/composables/useAgentMode.ts)、[切换](../../app/middleware/agent-mode.global.ts)、[响应头](../../server/middleware/agent-mode.ts)与 [SEO](../../app/composables/usePageSeo.ts)核 SSR、客户端一致、跨模式新文档、退出清理、私有禁缓存和 noindex。Sitemap 不应收录查询变体。

- **布局**。38 项均未见必须由 SiteHeader、Dockbar 或打开计数组件完成的业务操作。除下列专门条件外，可先复用[精简布局](../../app/layouts/default.vue)，保留 E–H 对应区域、文件控件、错误、警告、取消、结果和必要对话框。未实测的焦点、弹层挂载和响应式可操作性均为 Unverified。
- **浮层与手势**。09、10、12、13、16、20、21、24–26、28、40、41 含 ImagePreviewer。17 有 USelect 浮层。01–03、34 需要列表操作。10、19、23、40 要保留交互画布或裁剪层，22 的拖光仅预览。30、35、36 需保留隔离预览边界，不能为读取结果去掉 sandbox。独立弹层里的第二下载入口必须核当前任务，不能凭全页第一个按钮操作。
- **统计**。[分析插件](../../app/plugins/analytics.client.ts)对 Agent 初始文档直接退出，正常页配置有效时另有敏感路径保护（05、06、12、16–18、20、36、37）。普通打开像素排除 05、06、16–18。Agent 布局排除打开像素、Header、Dockbar 等，[最近使用](../../app/plugins/recent-tools.client.ts)独立跳过。**35、38、39** 页面直接调用 [useToolStats](../../app/composables/useToolStats.ts)，客户端懒请求 `/api/tool-stats`，未见模式判断。它与单工具打开计数是不同请求。接入前必须独立隔离并抓取验证，不能只隐藏布局。未见这 38 个工作区必须加载第三方广告或统计脚本。
- **离线**。05、06 的 [RedactionOffline](../../app/components/privacy/RedactionOffline.vue) 主动准备 [脱敏 SW](../../public/sensitive-redactor-sw.js)，作用域 `/<locale>/privacy-tools/`。保留[敏感文档切换](../../app/middleware/sensitive-redactor.global.ts)与[额外隐私头](../../server/middleware/sensitive-redactor-privacy.ts)。43、44 的 [useVideoLoudness](../../app/composables/useVideoLoudness.ts#L90) 有自动初始化与预热，[音量 SW](../../public/video-loudness-sw.js) 作用域为根。页面内联设置资源计时缓冲区。两种 SW 都排除带查询的 URL，但[预热](../../app/processing/video-loudness/offline.ts)可用无查询路径。后续使用空白隔离上下文，禁止 Agent 注册、预热或复用离线缓存，检查退出后 CacheStorage，不改用户普通配置。其余 34 项未见专用 SW，仍要防已有根作用域控制。
- **结果关联**。提交前记录工作区、输入代次、执行编号及有效参数。自动任务需等待本次稳定结果，手动任务只提交一次。换序、换源、无效替换、有效配置改变、超时和迟到回调须有负例。尤其核 16、27–29、36、40、42 的失败替换和保留旧稿分支。即使普通 UI 允许保留旧稿，本次任务也必须终止。42 的静态早退路径见[选择](../../app/pages/video-tools/video-mute.vue#L198)与[下载](../../app/pages/video-tools/video-mute.vue#L362)，能否实际误交付仍为 Unverified。无显式取消时仅可停止宿主等待、丢弃候选并释放隔离文档，不能报告处理器已取消。

### 网络与执行边界

| 类型 | 相关编号与证据 | 约束 |
| --- | --- | --- |
| 公共静态资源、本地处理引擎 | 12、26 [OxiPNG](../../app/processing/image-compression/png/optimizer.ts)，19 [MediaPipe WASM 与 BlazeFace 模型](../../app/processing/face-blur/detect.ts)，22 `/wasm/sprite-normals/`，24 heic-decode/libheif 包，25 `/vendor/pngdeer/e7446d6e/`，42–44 [FFmpeg 0.12.10 core JS/WASM.gz](../../app/processing/video-mute/assets.ts) | 区分打包依赖与同源按需下载，只允许固定资源。引擎在浏览器本地运行。禁止外部推理、远程转码或将样本发到下载地址 |
| PDF 资源 | 33、35、37 的 [PDF.js](../../app/processing/pdf/loader.ts) Worker 与按需同源 `/pdfjs/` 字体、CMap、ICC、WASM。39 [无 limits 分支](../../app/processing/file-text/pdf.ts#L93)禁 eval、可用系统字体，未显式配置同样的 wasmUrl | 39 的具体 WASM 请求 Unverified。须分别验证。32、34 与打印的 PDF 处理不据此推定会加载 PDF.js |
| 外部引用与公开资料 | 17 为内置模型数据和可点参考，18 为平台说明链接。28–30、35、36 涉及 SVG/HTML/文档外链。36 的预览限制远图，导出文档图片 CSP 策略不同 | 未发现必须在线查询第三方数据的计算。禁止点击链接或执行生成物，导出后联网打开可能泄露访问行为。18 只是文字说明、分析与脚本生成，本阶段没有连接设备或执行任何设备命令 |
| 用户内容 | 全 38 项。其余路径可见本地解析、浏览器 API 或打包库。页面常规请求与业务上传分开审查 | 后续用合成标记审计主文档、Worker、iframe、请求体、URL、日志及缓存。拒绝意外来源、导航和任何内容外传。无运行证据时不标 PASS |

## K. Recommended Implementation Roadmap

**建议审批单元是 8.2 首项 26。** 先处理 B 节的远程 CI 失败并取得可追溯基线，再按下列依赖逐组批准。每行编号顺序即建议先后，编号与 C、D 一一对应。批次是候选数量上限，任何单项阻断都不应扩大其他项的权限或提前进入 Discovery。

| 批次 | 清单与数量 | 范围与前置依赖 | 独立验收重点 |
| --- | --- | --- | --- |
| 8.2 图片 | **11** · 26 PNG 优化 → 21 黑白、27 去 Alpha、12 目标大小 → 20 色板、23 明确裁剪 → 24 HEIC、25 slimdeer → 22 法线图、28 Favicon、29 SVG 优化 | 先复用 A、[单图步骤](../../app/agent/tools/image-transform.ts)与下载独验。第二组前核防抖、生成即下载、有限颜色/条件。后续分别依赖结构化列表、源矩形、格式解码、成员与惰性验证。若归档/多件未准备好，22、28 留队 | 不变小与失败替换、预览非成品、真实字节与透明度、像素对应、帧/成员完整性、禁止活动内容。各工具独立验收 |
| 8.3 文档 | **7** · 34 图片转 PDF → 01–03 三个打印入口 → 32 拆分、33 PDF 转图 → 36 Markdown | 先以 34 解决有序图输入、页几何，再复用到同一打印组件，三个路由分开验证。32、33 复用成员清单/归档，36 与文本组共享授权和稳定读取 | 乱序、缺页、旋转、密码/损坏拒绝、按页核对、批次原子性、预览与下载差异、HTML 惰性检查 |
| 8.4 隐私与其他 | **5** · 13 图片元数据 → 38 文本统计、39 文件统计 → 16 二维码、17 硬件估算 | 13 先有按格式核验策略。38、39 先解决页面直接统计请求，再共享计数口径与按需取值。16 复用文本授权，17 再评结构化无文件入口 | 仅授权字段、缺值/空值、多语言数值、CRLF、二维码离线解码、估算公式和排序。禁剪贴板默认权限 |
| 8.5 视频 | **5** · 42 静音 → 41 视频拼图、09 抽帧 → 43 增益、44 降低音量 | 先闭合 42 的无效替换风险与轨道政策。帧组共享原生采样和归档验证。音量组须先隔离 SW，具备本机独立响度测量 | 实际播放、无额外轨道、时间/格序、正反方向、峰值、受限结果、资源预算、处理中取消及迟到回调。禁止重复提交 |
| 独立人工设计 | **8** · 05 文本脱敏、06 文件脱敏、07 文档属性、37 字段提取、10 截图遮挡、19 人脸、40 缩略图、30 动画 | 共同评审本地停点、授权撤销、候选显示和用户确认。30 加查西班牙语 320 px 失败。不得随批量任务自动开放 | 错误候选、漏检、隐藏表、重建损失、视觉误判、拒绝和确认后改动均不可交付 |
| 暂缓 | **2** · 35 文档预览、18 设备指南 | 仅在 H 所列重新评估条件达成后另行立项 | 当前不承诺自动输出或设备效果 |

**可复用的已有证据入口。** 以下是选择复杂度与后续样本的依据，未在本阶段执行。图片已有 [转换输出](../../scripts/image-transform-output.test.mjs)、[目标压缩](../../scripts/compress-image-to-target-size.e2e.mjs)、[PNG 合成](../../scripts/png-composite.browser.test.mjs)、[Favicon](../../scripts/favicon-generator.e2e.mjs)、[SVG 优化](../../scripts/svg-optimizer.e2e.mjs)。文档有 [打印](../../scripts/smart-print-pdf.e2e.mjs)、[图文互转](../../scripts/pdf-image.e2e.mjs)、[字段](../../scripts/document-field-extractor.e2e.mjs)、[Markdown](../../scripts/markdown-to-html.e2e.mjs)。隐私与其他可查[脱敏](../../scripts/sensitive-redactors.e2e.mjs)、[属性](../../scripts/document-metadata.e2e.mjs)、[统计实现](../../app/processing/text-stats/)、[二维码](../../scripts/qr-generator.e2e.mjs)、[估算](../../scripts/local-llm-hardware.e2e.mjs)。视频有[主流程](../../scripts/video-tools-review.e2e.mjs)、[静音](../../scripts/video-mute.e2e.mjs)、[音量](../../scripts/video-loudness.e2e.mjs)。普通工具已有脚本不能代替 Recipe 端到端证据。

**每批退出条件。** 沿用指南与 [mcp-poc](../../scripts/mcp-poc/) 内的查询、漂移检查、隔离上下文和 DOM 断言。仅用合成夹具走正式 Recipe，核正常页对照、SSR、稳定 ID、参数读回、取消/失败/失效与独立输出。按需要验证兼容拒绝，分开记录 SDK、真实 Agent、CI 和生产。未通过验收保持不发现，生产须另行批准和复验。

**本次只读核对。** 逐项比对注册 ID、英文 canonical、页面文件、主模块及适配集合。C 有 44 个唯一 ID，D 有 38 个且与六个参考项无交集。E–H 每个编号只归一个等级，K 批次互斥。无业务代码、契约、注册、Recipe、测试设施或发布状态变更。

首次只读统计把 D 的补充表中 5 行也算成工具，断言退出 1。将解析范围限定到 D 主表后，使用原注册集合重新比对 ID、页路径、类别、数量、各分级和链接，退出 0。未更改业务测试或删减工具。

## L. Token Usage

Agent 为 Codex。Model 为 `gpt-6.3-astra`，Reasoning effort 为 `ultra`，均由开发会话的 `turn_context` 核实。TokenRecord ID 为 `codex-mcp-phase81-tool-compatibility-20261227`。

Source 为主会话本轮与三个直属协作会话的 `token_usage_record`。逐响应去重，合计与各自的 `turn_token_usage` 一致，主会话另与任务开始前后的线程增量复核。截止北京时间 2026-12-27 01:12:43，不含先前任务、此后填表与最终回复。Input 包含 Cached，Total 为 Input 加 Output。未写入 Changelog 或站点 Token 表。

| 范围 | Input | Output | Cached | Total |
| --- | ---: | ---: | ---: | ---: |
| 主会话本轮 | 11,397,292 | 43,173 | 11,179,844 | 11,440,465 |
| 三份协作会话合计 | 12,932,645 | 25,705 | 12,660,300 | 12,958,350 |
| 本阶段合计 | 24,329,937 | 68,878 | 23,840,144 | 24,398,815 |
