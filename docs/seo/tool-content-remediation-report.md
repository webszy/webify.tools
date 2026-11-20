# Webify 工具页 SEO 与内容整改报告

2026-11-21。范围取自 [工具注册表](../../app/data/tools.ts) 中 `ready`、`indexable` 且有实际页面的工具。前后对照见 [整改前审计](tool-content-audit.md)。

## 覆盖结果

| 指标 | 数量 |
| --- | ---: |
| 发现且审计的正式工具 | 40 |
| 涉及的规范语言路由 | 200 |
| 原有正文已达 A 级 | 23 |
| 正文需要补写或实质修正 | 17 |
| 完成内容、去重、元数据或推荐调整的工具 | 40 |
| 调整 Title 或 Description 的工具 | 6 |
| 新增独立指导章节的工具 | 16 |
| 修正重复正文或操作说明的工具 | 24 |
| 尚待完成的本轮内容整改 | 0 |
| 仍有既有功能兼容性测试失败的工具 | 1 |

6 个工具的 Description 均同步五语言。Video Thumbnail 更新了英、简中、繁中、日语的 Title，Video Contact Sheet 更新了简中 Title。工具路径和主标题沿用原规范。16 个工具新增独立指导，另有 Document Viewer 实质修订原有预览说明。

## 逐工具结果

| Tool ID | 原级 → 新级 | SEO | 正文 | FAQ | Related | i18n |
| --- | --- | --- | --- | --- | --- | --- |
| `smart-print` | A → A | 通过 | 合并重复 A4 操作说明 | 保留打印比例、清晰度 | 省纸、作业打印 | 5/5 |
| `save-your-paper` | A → A | 通过 | 合并步骤，保留布局取舍 | 保留自动布局问答 | 通用 A4 排版 | 5/5 |
| `chinese-homework-printer` | A → A | 通过 | 合并步骤，保留题序、辨字和拼音复核 | 保留打印密度问答 | 图片裁剪 | 5/5 |
| `video-trimmer` | A → A | 通过 | 合并模式、范围和导出说明 | 精简流程问答，保留关键帧和音轨限制 | 静音、生成封面 | 5/5 |
| `sensitive-text-redactor` | A → A | 通过 | 合并流程，保留人工复核和部分遮盖边界 | 保留自动检测局限 | 文件正文、截图脱敏 | 5/5 |
| `sensitive-file-redactor` | A → A | 通过 | 合并流程，保留格式变动、ZIP 和超时限制 | 保留 Office 兼容与漏检问题 | 文档属性清除、纯文本脱敏 | 5/5 |
| `document-metadata-remover` | A → A | 通过 | 保留完整限制和输出验证说明 | 补 XLSX 兼容条件和重存建议 | 文件正文脱敏、照片元数据清除 | 5/5 |
| `exif-viewer` | C → A | 通过 | 补 GPS、方向和日期的解读 | 新增字段缺失排查 | 删除照片元数据 | 5/5 |
| `video-frame-extractor` | B → A | 通过 | 补固定帧数、间隔和用途 | 新增重复帧说明 | 缩略图、联系表 | 5/5 |
| `screenshot-redactor` | B → A | 通过 | 补结果放大检查和实体覆盖 | 新增原件与导出边界 | 人脸、文件脱敏 | 5/5 |
| `compress-image` | A → A | 通过 | 删除重复事实区，保留格式、限制和原件回退说明 | 保留结果、格式和隐私问答 | 保留带理由的 4 条链接 | 5/5 |
| `remove-metadata` | B → A | 修订 Description | 补导出后的复核以及保留字段 | 新增仍显示文件信息的原因 | EXIF 查看、文档属性清除 | 5/5 |
| `resize-image` | B → A | 通过 | 补像素尺寸、锁定比例和取整 | 新增放大清晰度解释 | 裁剪、压缩 | 5/5 |
| `convert-image` | B → A | 通过 | 补格式选择、白底合成和透明度 | 新增转换后体积增加排查 | HEIC 转换、压缩 | 5/5 |
| `qr-generator` | A → A | 通过 | 合并步骤，保留编码容量和 PNG/SVG 选择 | 保留静态内容与扫码问答 | PNG 打印排版 | 5/5 |
| `local-llm-hardware-calculator` | A → A | 通过 | 合并估算步骤，修正 320px 标签栏溢出 | 保留显存余量、格式和误差 | N/A | 5/5 |
| `android-tv-debloat` | A → A | 通过 | 合并设置流程，保留风险和恢复步骤 | 保留未知包与恢复条件 | N/A | 5/5 |
| `face-blur` | A → A | 通过 | 合并步骤，保留模式与检测限制 | 保留自动识别与手动补画 | 截图脱敏、照片元数据 | 5/5 |
| `make-picture-black-and-white` | A → A | 修订 Description | 集中说明灰度、阈值和原尺寸导出 | 保留透明度和预览差异 | 改尺寸、PNG 优化 | 5/5 |
| `sprite-normal-map-generator` | A → A | 通过 | 合并步骤，保留图集、格式和 WebGL2 条件 | 保留图集对齐与光照预览 | 裁剪、PNG 优化 | 5/5 |
| `crop-image` | B → A | 通过 | 补固定比例、缩放预览和实际输出尺寸 | N/A | 改尺寸、截图脱敏 | 5/5 |
| `heic-to-jpg` | B → A | 通过 | 补静态 JPG 的用途与颜色取舍 | 新增浏览器解码失败排查 | 格式转换、图片压缩 | 5/5 |
| `compress-image-with-pngdeer` | A → A | 通过 | 保留引擎和无损模式说明 | 用原件回退问题替换重复的引擎介绍 | PNG 优化、图片压缩 | 5/5 |
| `png-optimizer` | B → A | 通过 | 补大小未变与像素无损的区别 | 新增未缩小结果排查 | pngdeer、去元数据 | 5/5 |
| `app-icon-alpha-remover` | B → A | 通过 | 补背景合成、RGB 输出和边缘复核 | 新增视觉不透明与 Alpha 通道区别 | 改尺寸、生成 Favicon | 5/5 |
| `favicon-generator` | A → A | 修订 Description | 合并步骤，保留源格式、包内容和安装说明 | 保留 ICO、PWA 和图标显示问答 | 改尺寸、优化 SVG | 5/5 |
| `svg-optimizer` | B → A | 通过 | 补精度选择、静态对比与外部资源清理 | 新增优化后外观变化排查 | SVG 动画、Favicon | 5/5 |
| `svg-animation-presets` | A → A | 通过 | 合并步骤，保留输出模式和 SVG 限制 | 保留描边动画适用条件 | 保留 SVG Optimizer | 5/5 |
| `merge-pdf` | B → A | 通过 | 补文件顺序和文档级结构限制 | 新增文件重复、预期外顺序排查 | PDF 拆分、文档预览 | 5/5 |
| `split-pdf` | B → A | 通过 | 补输出分组、页码遗漏和交付复核 | 新增范围选择问答 | PDF 合并、文档预览 | 5/5 |
| `document-viewer` | B → A | 修订 Description | 按实现说明字节校验、沙箱、PDF Canvas 和链接 | 修正绝对安全和离线说法 | 文件词数、PDF 拆分 | 5/5 |
| `markdown-to-html` | A → A | 通过 | 合并步骤，保留 HTML 输出和预览边界 | 保留语法与清理问题 | 文档预览、词数统计 | 5/5 |
| `document-field-extractor` | A → A | 通过 | 合并步骤，保留范围、位置和 JSON 核对 | 保留扫描件与复杂表格问答 | 文档预览、正文脱敏 | 5/5 |
| `word-counter` | A → A | 通过 | 合并流程，保留计数口径与阅读时长说明 | 保留混合文字与时长问题 | 文件词数、文本脱敏 | 5/5 |
| `file-text-count` | A → A | 通过 | 合并步骤，保留文本层和无 OCR 约束 | 保留扫描件和旧 Word 格式问答 | 文档预览、纯文本计数 | 5/5 |
| `video-thumbnail` | B → A | 修订 Title、Description | 补选帧、裁切比例和安全文字边缘 | 新增导出画面检查 | 独立抽帧、视频联系表 | 5/5 |
| `video-contact-sheet` | B → A | 修订 Title、Description | 补抽样、列数、时戳和画布取舍 | 新增单格细节与换用抽帧问答 | 独立抽帧、单张封面 | 5/5 |
| `video-mute` | B → A | 通过 | 补轨道校验、兼容性与原画面保留条件 | 新增静音输出复核 | 调低音量、剪辑 | 5/5 |
| `increase-video-volume` | A → A | 通过 | 合并操作，保留 LUFS、峰值及音轨限制 | 保留未达到目标响度问答 | 调低音量、视频裁剪 | 5/5 |
| `decrease-video-volume` | A → A | 通过 | 合并操作，保留 LUFS、峰值及音轨限制 | 保留目标响度和导出问答 | 调高音量、去音轨 | 5/5 |

## 内容组织

- Compress Image 的完整说明已覆盖输入输出、格式、操作、隐私及限制，移除了重复的 `ToolsFacts` 展示。结构化事实仍供生成和校验使用。
- 保留其余 39 个工具的 `ToolsFacts`。其中 22 个改由详细正文给出步骤，事实区继续给出输入、输出、隐私和限制。Document Metadata Remover 的完整技术限制保留一份。pngdeer 去掉重复的引擎介绍，保留原件回退的解释。
- `ToolsGuide` 在 16 个工具上提供独立章节，同时为另外 19 个工具提供带用途的后续入口。新增 15 组原生可折叠 FAQ。已有 FAQ 针对问题保留或修订。
- GEO 核对了每种语言的 137 组工具问答和 70 条带理由的推荐。原有 5 个工具的 `FAQPage` 逐语言核对问题、答案和页面内容。全部工具继续输出 `WebApplication` 和 `BreadcrumbList`。

## 文件

| 范围 | 文件及用途 |
| --- | --- |
| 审计和规范 | [基线](tool-content-audit.md)、[SEO 规范](../TOOL_PAGE_SEO_GUIDELINES.md)、[llms 生成说明](../LLMS_GENERATION.md) |
| 页面正文 | `app/pages/` 对应的工具入口、[Guide](../../app/components/tools/Guide.vue)、[Facts](../../app/components/tools/Facts.vue)、[CompressImageContent](../../app/components/tools/CompressImageContent.vue)、`RedactionContent.vue`、`SmartPrintPage.vue`、`VideoLoudnessContent.vue` |
| 五语言与搜索文案 | [指导目录](../../app/i18n/tool-guides/)、五份主语言目录、`compress-image.ts`、`black-and-white.ts`、`pngdeer.ts`、`video-trimmer.ts`、`favicon-generator.ts`、`document-metadata.ts`、[Document Viewer 内容](../../app/data/document-viewer-content.ts) |
| 注册和发现 | [tools.ts](../../app/data/tools.ts)、[tool-categories.ts](../../app/data/tool-categories.ts)、[public-paths.ts](../../app/utils/public-paths.ts)、Sitemap 测试 |
| 验证及生成 | [Chrome 矩阵脚本](../../scripts/tool-content.e2e.mjs)、[SSR 正文断言](../../scripts/lib/tool-editorial.mjs)、`check-seo.mjs`、`check-geo.mjs`、`catalog.test.ts`、[llms 生成器](../../scripts/lib/llms.mjs)、生成的 [llms.txt](../../public/llms.txt) 与 [llms-full.txt](../../public/llms-full.txt) |
| 浏览器回归 | Face Blur 改用区域像素验证效果，视频静音测试接受传入的开发端口，打印 PDF 测试只跟踪参与导出的 Canvas，开发者工具测试随正文展示更新 |
| 发布记录 | [changelog-pending.json](../changelog-pending.json) 增加两个工具的新增条目和 40 条内容更新 |

工作区在审计开始时已包含 7 个未提交的正式工具及其共享依赖和 Changelog 页面。交付包含这些源码与注册集成，使 40 工具基线可复现。整改本身的处理相关检查使用了既有引擎、默认参数和交互。生成文件由 `pnpm check:geo` 中的生成步骤同步。

## 验证

开发服务为 `http://127.0.0.1:3002`，Canonical 检查使用 `http://localhost:3000`。浏览器为 Google Chrome 158.0.8127.37。

| 检查 | 结果与证据 |
| --- | --- |
| 静态检查 | `pnpm lint`、`pnpm typecheck`、`pnpm build` 通过。`pnpm test:unit` 216/216，包括 i18n、Sitemap 和 Changelog |
| 既有处理测试 | 汇总执行 762 项，757 通过、5 失败。相同依赖在整改前提交 `98d7030` 上复现全部 5 项，见下文 |
| 安全检查 | 检查输入类型及字节校验、预览隔离、输出文本插值、本地请求和 analytics 入口。`pnpm test:document-viewer-security`、`pnpm test:analytics`、`pnpm test:components` 通过。OSV 查询了锁文件中新增的 20 个公开 npm 版本，查询结果无已匹配通告 |
| Chrome 与 i18n | 200 个工具路由、800/800 档位检查（1440、768、390、320px）、300 次新增 FAQ 的可达性和键盘操作、5 次语言切换。脚本报告 0 个页面异常、控制台错误或非预期请求，页面统计流量单独计数 |
| 工具功能抽样 | 五语言下验证图片压缩、PDF 合并、逐帧 JPEG 下载和词数统计。另验证黑白转换、Face Blur、精灵法线贴图、视频去音轨、敏感信息脱敏、A4 打印 PDF 和注册表内近期加入的 7 个工具 |
| 打印 PDF | 34 个用例、42 次预览与输出对比、120 个响应式状态通过。包含纸张尺寸、图像、下载、取消和资源回收 |
| Changelog | 5 种语言 SSR、20 个布局、2 个时区。待发布数据未渲染进公开日历。验证了待发布的 URL 与正式工具表一致，40 条内容更新的工具标题各有五语言翻译 |
| `pnpm check:seo http://127.0.0.1:3002 http://localhost:3000 /private/tmp/webify-seo-ssr.json` | 277/277 页面与语言组合、454/454 重定向、14/14 无效路由、270 个规范 Sitemap URL |
| `pnpm check:geo http://127.0.0.1:3002 http://localhost:3000 /private/tmp/webify-seo-geo.json` | 270/270 SSR 页面检查通过，包含 200 条本地化工具说明 |
| `pnpm check:llms`、`pnpm test:llms` | 生成文件新鲜度通过，8/8 测试通过 |
| 发现入口 HTTP 验收 | `/sitemap.xml`、`/robots.txt`、`/llms.txt`、`/llms-full.txt` 均返回 200，UTF-8 校验通过。两份 llms 文件与本地生成内容逐字节相同，完整清单与 Sitemap 按 URL 路径逐条一致。简版的 60 个索引入口在开发环境直接返回 200 |

本机原始证据保存在 `/private/tmp`。主要文件为 `webify-seo-ssr.json`、`webify-seo-geo.json`、`webify-seo-delivery/report.json`、`webify-seo-chrome/report.json`、`webify-seo-functional/tools-report.json`、`webify-seo-smart-print-pdf/pdf-report.json`、`webify-seo-face-blur/report.json`、`webify-seo-sprite-normal-map/chrome-review.json` 和 `webify-seo-dependency-advisories.json`。四档关键视口截图位于 `webify-seo-chrome/`，含西语 Image Converter FAQ 和硬件计算器的 320px 结果。功能测试目录还保存了合成样例下载及操作截图。

### Document Metadata Remover 兼容性

- 四个 XLSX 既有测试使用的合成工作簿带有未使用的 `.bin` 内容类型声明，触发宏检查，返回 `macros`。工作簿内没有 `.bin` 文件。用符合该工具入口限制的 XLSX 合成样例重试，识别 14 个属性并验证清除 12 个。五语言 FAQ 已补充这种拒绝场景和另存为标准 XLSX 的操作。
- 一个构造的 PDF 加密测试返回 `invalidPdf`，断言期望 `encrypted`。文件仍被拒绝。原版浏览器套件验证 PDF 和 DOCX 后，在上面的 XLSX 测试输入处停止。
- 补充 Chrome 测试验证了兼容性警告及 PDF、DOCX、标准 XLSX、PPTX 四种格式的 Worker 下载和重新解析。19 个用例和 120 个视口状态通过，包含五语言 FAQ、错误恢复、取消和资源释放。证据见 `/private/tmp/webify-seo-document-metadata-compatible/report.json`。
- 当前工作区和整改前执行日志分别保存在 `/private/tmp/webify-seo-tool-tests.log` 与 `/private/tmp/webify-seo-head-metadata.log`。这两项处理行为仍需独立跟进，整改范围内已把可复现的兼容条件反映在页面上。

## 验收结论

40 个工具的五语言内容和技术 SEO 通过本轮开发环境验收，包含 6 个元数据调整、16 个新增独立指导和 24 个去重工具。内容与 SEO 检查未发现待处理的 P0/P1。上线验收需在生产环境复查规范 URL 和资源，文档元数据的既有功能测试仍有 5 项失败。发布状态为待发布。
