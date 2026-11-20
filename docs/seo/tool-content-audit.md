# 全站工具内容审计

2026-11-21，整改前基线。

从 [工具注册表](../../app/data/tools.ts) 动态选取 ready 且 indexable 的路由，使用 [语言列表](../../app/config/locales.ts) 请求本地 Nuxt SSR 页面。实际发现 40 个工具，200 个语言路由均返回 200，并有 Title、Description、H1 与 Canonical。各行路由、元数据和 H1 取英文 SSR，五语言列表示上述字段的覆盖情况。内容等级结合模板与处理入口人工判定，相关工具统计排除面包屑和公共导航。

A 23 个、B 16 个、C 1 个。A 表示已有可保留的独立正文，B 表示有事实说明但缺少对任务重要的解释，C 表示工具界面和简要事实之外几乎没有独立指导。A 级仍可能需要去重或修正相关链接。

## 逐工具发现

| Tool ID | 规范路径 | 分类 | 状态 / 索引 | 等级 | 主要搜索意图 | SSR 正文 | ToolsFacts | FAQ | Related Tools | i18n | 发现 | 本轮处理 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `smart-print` | `/en/print-multiple-images-on-one-page` | document-tools | ready / true | A | 把多张图排在同一张 A4 | A4 排版、DPI 提示及纸张预览齐全 | SSR 有 | FAQ 有打印比例与清晰度解释 | 无 | 5/5 | 操作步骤与事实卡重复，缺少从普通布局进入省纸与作业模式的链接 | 保留布局说明与精确上限，收拢重复步骤，补场景入口 |
| `save-your-paper` | `/en/save-your-paper` | document-tools | ready / true | A | 打印同一批图片时减少纸张 | 有页数与可读性比较步骤 | SSR 有 | FAQ 讨论自动布局和打印设置 | 无 | 5/5 | 操作步骤重复，缺少通用 A4 排版入口 | 保留页数取舍与 A4 限制，合并步骤，补通用排版入口 |
| `chinese-homework-printer` | `/en/chinese-homework-printer` | document-tools | ready / true | A | 按顺序打印中文作业照片 | 有顺序、旋转、字形和拼音检查 | SSR 有 | FAQ 讨论密度与打印 | 无 | 5/5 | 操作步骤重复，缺少截除照片无关边缘的下一步 | 保留辨字和拼音的预览指导，合并步骤并补裁图链接 |
| `video-trimmer` | `/en/video-trimmer` | video-tools | ready / true | A | 截取视频片段或剪除选中的区段 | 模式、范围、预览和导出有实质指导 | SSR 有 | 有关键帧与精确模式问答，首问重复流程 | 3 条视频工具 | 5/5 | 事实卡、导语与 FAQ 复述操作；部分相关卡只有名称 | 合并操作说明，保留轨道与关键帧限制，给推荐加用途 |
| `sensitive-text-redactor` | `/en/privacy-tools/sensitive-text-redactor` | privacy-tools | ready / true | A | 识别并遮盖纯文本中的敏感信息 | 有人工复核、检测类型和替换说明 | SSR 有 | 有检测覆盖和误报说明 | 3 条隐私工具 | 5/5 | 操作与隐私重复；需明确自动检测和部分遮盖的边界 | 保留字符上限及可识别风险，减少重复，补推荐用途 |
| `sensitive-file-redactor` | `/en/privacy-tools/sensitive-file-redactor` | privacy-tools | ready / true | A | 在文档或数据文件正文中遮盖敏感信息 | 有格式差异、匹配复核和导出流程 | SSR 有 | 有结构变化和漏检说明 | 3 条隐私工具 | 5/5 | 操作与上传说明重复；真实格式改写限制需保留 | 合并重复说明，保留兼容、ZIP 与超时上限，补推荐用途 |
| `document-metadata-remover` | `/en/privacy-tools/document-metadata-remover` | privacy-tools | ready / true | A | 删除 Office 与 PDF 的文档属性 | 有处理步骤、属性支持与验证边界 | SSR 有 | 有签名、PDF 标准和保留内容 | 4 条相关工具 | 5/5 | 限制同时出现在可展开入口和事实卡；步骤重复 | 只展示一份完整限制，保留验证说明和格式差异 |
| `exif-viewer` | `/en/metadata-tools/exif-viewer` | metadata-tools | ready / true | C | 查看照片内的 EXIF、GPS 与相机信息 | 只有静态事实卡，分组意义需要选文件后自行理解 | SSR 有 | 无 | 无 | 5/5 | 缺少 GPS、方向及日期解读和空结果排查 | 补字段解读、缺失原因及去元数据的后续动作 |
| `video-frame-extractor` | `/en/video-tools/video-frame-extractor` | video-tools | ready / true | B | 批量将视频画面提取为独立 JPEG | 事实卡覆盖上限和基础流程 | SSR 有 | 无 | 无 | 5/5 | 间隔与固定帧数的选择、重复画面原因未解释 | 补采样选择、定位误差和缩略图／联系表分流 |
| `screenshot-redactor` | `/en/privacy-tools/screenshot-redactor` | privacy-tools | ready / true | B | 遮盖截图上的文字或敏感区域 | 有模式、输出与隐私基础事实 | SSR 有 | 无 | Face Blur 链接有解释 | 5/5 | 图中小字的复核方法和原文件处理边界不够具体 | 补处理后检查、保留实体遮盖方案与图片/文档分流 |
| `compress-image` | `/en/image-tools/compress-image` | image-tools | ready / true | A | 缩小静态图片文件体积 | 独立正文说明格式、质量、原文件回退及限制 | SSR 有 | 5 项，部分解释与正文各有分工 | 4 条带理由的图片工具 | 5/5 | 当前实际 SSR 仍输出旧事实块，格式与步骤重复 | 恢复单一正文展示并核对 PNG 元数据、动画限制与事实来源 |
| `remove-metadata` | `/en/privacy-tools/remove-metadata` | privacy-tools | ready / true | B | 分享照片前去掉 EXIF 与 GPS | 事实卡提及保留方向、色彩与原编码 | SSR 有 | 无 | 无 | 5/5 | 缺少如何确认删除结果、为什么仍能看见部分信息 | 补检查步骤与照片／文档属性工具分流 |
| `resize-image` | `/en/image-tools/resize-image` | image-tools | ready / true | B | 按像素宽高缩放静态图片 | 事实卡提及尺寸、锁定比例及重编码 | SSR 有 | 无 | 无 | 5/5 | 未解释锁定比例的自动取整、拉伸及放大的边界 | 补选择尺寸和比例指导，关联裁剪和压缩 |
| `convert-image` | `/en/image-tools/convert-image` | image-tools | ready / true | B | 在 JPG、PNG 和 WebP 间转换静态图片 | 事实卡说明白底、重编码及格式限制 | SSR 有 | 无 | 无 | 5/5 | 缺少格式选择与降级失败时的行动 | 补照片、透明图与浏览器编码选择，关联 HEIC 和压缩 |
| `qr-generator` | `/en/qr-generator` | image-tools | ready / true | A | 将文本或链接编码成可下载二维码 | 有 UTF-8、PNG/SVG 与容量说明 | SSR 有 | 6 项覆盖静态链接和扫码 | 无 | 5/5 | 事实卡同操作步骤重叠；缺少印刷下一步 | 收拢重复说明并补 PNG 排版打印入口 |
| `local-llm-hardware-calculator` | `/en/local-llm-hardware-calculator` | developer-tools | ready / true | A | 估算本机内存能否容纳本地语言模型 | 有量化、上下文、KV 和硬件模式解释 | SSR 有 | 有估算差异、余量与兼容性 | N/A | 5/5 | 事实卡和指南重复讲两种模式如何切换 | 保留估算范围、输入与分项输出，收拢模式步骤 |
| `android-tv-debloat` | `/en/android-tv-debloat` | developer-tools | ready / true | A | 审查电视的 ADB 包列表并生成停用和恢复脚本 | 设置、脚本行为、风险与恢复边界完整 | SSR 有 | 有品牌、未知条目和恢复问答 | N/A | 5/5 | 设置与恢复顺序多处复述 | 保留风险、包数量和本地边界，检查步骤是否可去重 |
| `face-blur` | `/en/image-tools/face-blur` | image-tools | ready / true | A | 检测并遮盖照片中的人脸 | 已有检测局限、手动选择和遮盖模式 | SSR 有 | 有检测失败与遮盖方式问答 | 3 条图片与隐私工具 | 5/5 | 事实卡步骤重复，导出格式和像素限制仍有独特信息 | 收拢重复步骤，保留导出与检测限制 |
| `make-picture-black-and-white` | `/en/make-picture-black-and-white` | image-tools | ready / true | A | 将彩色静态图片变成灰度或黑白二值图 | 有两种模式、阈值和导出 | SSR 有 | 6 项覆盖透明度与画质 | 3 条图片工具 | 5/5 | 事实卡步骤重复部分正文 | 保留格式与预览分辨率，收拢重复操作 |
| `sprite-normal-map-generator` | `/en/image-tools/sprite-normal-map-generator` | image-tools | ready / true | A | 为像素精灵图生成法线贴图 | 有图集、光照和 Unity/Godot 格式说明 | SSR 有 | 6 项覆盖对齐、光照预览与导出 | 3 条图片工具 | 5/5 | 操作步骤与事实重复；细粒度 PNG 档限独有 | 保留工作上限、WebGL2 条件，合并重复步骤 |
| `crop-image` | `/en/image-tools/crop-image` | image-tools | ready / true | B | 按矩形或固定比例裁出图片的一部分 | 事实卡区别裁剪与缩放 | SSR 有 | 无 | 无 | 5/5 | 未解释预览缩放、输出尺寸与画布选区的区别 | 补固定比例及缩放预览含义，关联后续改尺寸 |
| `heic-to-jpg` | `/en/image-tools/heic-to-jpg` | image-tools | ready / true | B | 把 iPhone HEIC/HEIF 照片导出为 JPG | 事实卡覆盖单张静态导出和解码限制 | SSR 有 | 无 | 无 | 5/5 | 缺少解码失败的替代操作、输出取舍 | 补单张 JPG 的用途、透明度及编码兼容说明 |
| `compress-image-with-pngdeer` | `/en/image-tools/compress-image-with-pngdeer` | image-tools | ready / true | A | 用 pngdeer 自动压缩 PNG、APNG 或 JPEG | 有具体引擎行为、文件限制、原字节回退 | SSR 有 | 有有损压缩、APNG 与无损选项 | 3 条图片工具 | 5/5 | 引擎／FAQ 重复描述同类事实，仍需保留实测上限 | 保留独立 PNG/APNG 取舍，整理最重复的问答 |
| `png-optimizer` | `/en/image-tools/png-optimizer` | image-tools | ready / true | B | 无损缩小静态 PNG 文件体积 | 事实卡覆盖无损、回退和元数据 | SSR 有 | 无 | 无 | 5/5 | 未解释像素不变与大小不变的区别 | 补交付取舍、动画替代和元数据后续步骤 |
| `app-icon-alpha-remover` | `/en/image-tools/app-icon-alpha-remover` | image-tools | ready / true | B | 导出没有 Alpha 通道的 PNG 应用图标 | 事实卡覆盖验证的 RGB 8 位和重编码 | SSR 有 | 无 | 无 | 5/5 | 缺少已不透明却仍有通道的解释与背景选择指导 | 补透明边缘合成和检查要点，关联缩放／网站图标 |
| `favicon-generator` | `/en/favicon-generator` | image-tools | ready / true | A | 从一张标志生成浏览器、Apple 与 PWA 图标包 | 有尺寸、ICO/PNG/SVG、安装和安全区 | SSR 有 | 有图标兼容及 manifest 问答 | 4 条图片工具 | 5/5 | 选择、预览和 ZIP 下载重复；格式与清理上限应保留 | 收拢步骤，保留包中内容、源限制和安装文字 |
| `svg-optimizer` | `/en/image-tools/svg-optimizer` | image-tools | ready / true | B | 缩减 SVG 标记大小并比较外观 | 事实卡覆盖精度、危险内容清理和大小上限 | SSR 有 | 无 | 无 | 5/5 | 缺少默认精度和清理导致外观变化时如何处理 | 补比较决策、资源移除后检查，并引向受支持的动画工具 |
| `svg-animation-presets` | `/en/image-tools/svg-animation-presets` | image-tools | ready / true | A | 为 SVG 添加动画预设并导出 | 有动态效果、配时与三种导出差异 | SSR 有 | 有描边绘制及效果支持问答 | SVG Optimizer 有用途 | 5/5 | 事实卡重复动画选择和导出步骤 | 保留 1 MiB、元素数量与清理边界，收拢重复步骤 |
| `merge-pdf` | `/en/document-tools/merge-pdf` | document-tools | ready / true | B | 按指定文件顺序合并 PDF | 事实卡说明基础流程和文档层级限制 | SSR 有 | 无 | 无 | 5/5 | 缺少合并前后的顺序与交互特性复查 | 补顺序核对、文档级特性取舍和拆分入口 |
| `split-pdf` | `/en/document-tools/split-pdf` | document-tools | ready / true | B | 按页或页码范围拆分 PDF | 事实卡给出范围示例与不重叠条件 | SSR 有 | 无 | 无 | 5/5 | 还缺范围分组、遗漏页及交付验证的解释 | 补页码模式选择、输出校验和重新合并入口 |
| `document-viewer` | `/en/document-tools/document-viewer` | document-tools | ready / true | B | 本地预览常见 PDF、Word 和文本文件 | 有预览实现、格式差异与安全步骤 | SSR 有 | 包含过度确定的离线和安全表述 | 4 条工具卡，一条指向无关照片元数据 | 5/5 | 预览边界措辞不准确；操作重复，推荐未贴合文档任务 | 按实际隔离与资源加载修正 FAQ，调整推荐并同步 llms |
| `markdown-to-html` | `/en/document-tools/markdown-to-html` | document-tools | ready / true | A | 将 Markdown 转成可复制或下载的 HTML | 有语法支持、片段与 HTML 文件差异 | SSR 有 | 有 HTML 安全处理与不支持的语法 | 无 | 5/5 | 步骤在事实卡与独立正文重复，缺少浏览/提取分流 | 保留语法和清理限制，收拢步骤并加下一步链接 |
| `document-field-extractor` | `/en/document-tools/document-field-extractor` | document-tools | ready / true | A | 将指定字段从文档提取成可核对的 JSON | 有字段、匹配、范围及人工核对 | SSR 有 | 4 项，解释文本层和复杂表格 | 3 条相关工具 | 5/5 | 事实卡与操作说明部分重复，字段来源、格式档限独有 | 合并步骤并保留来源、缺失值与档限 |
| `word-counter` | `/en/text-tools/word-counter` | text-tools | ready / true | A | 统计输入文本的词数和阅读时长 | 有计数规则和使用示例 | SSR 有 | 有混合文字与时长说明 | 4 条宽泛工具卡 | 5/5 | 相关工具漏了对应的文件词数统计，操作说明重复 | 换成文件统计与文本处理下一步，合并重复流程 |
| `file-text-count` | `/en/text-tools/file-text-count` | text-tools | ready / true | A | 统计文件文本层中的字词与篇幅 | 有各格式提取行为及无 OCR 限制 | SSR 有 | 有扫描件和 Word 旧格式 | 4 条通用工具卡 | 5/5 | 相关工具有图片元数据链接，事实卡重复步骤 | 用文档查看和纯文本计数替换不相关入口，收拢步骤 |
| `video-thumbnail` | `/en/video-tools/video-thumbnail` | video-tools | ready / true | B | 从一个选定视频帧生成封面 | 事实卡覆盖比例、标题与导出限制 | SSR 有 | 无 | 无 | 5/5 | 缺少选比例时如何检查裁切、帧定位和文字边缘 | 补单帧封面制作建议，关联原帧提取和联系表 |
| `video-contact-sheet` | `/en/video-tools/video-contact-sheet` | video-tools | ready / true | B | 把按时序采样的视频帧排成一张图 | 事实卡覆盖数量、时间戳和单格上限 | SSR 有 | 无 | 无 | 5/5 | 缺少均匀抽样、素材索引及单帧细节区别 | 补帧数、列数和输出选择，引向独立帧提取 |
| `video-mute` | `/en/video-tools/video-mute` | video-tools | ready / true | B | 去掉 MP4 或 WebM 的全部音轨 | 事实卡说明流复制与输出验证 | SSR 有 | 无 | 无 | 5/5 | 缺少音轨检查的原因和静音／调低音量的区别 | 补声轨与附加轨说明，关联降低音量和视频裁剪 |
| `increase-video-volume` | `/en/video-tools/increase-video-volume` | video-tools | ready / true | A | 提高过安静视频的音频响度 | 有 LUFS、峰值保护和导出模式 | SSR 有 | 有目标达不到及画质问题 | 3 条相关视频工具 | 5/5 | 事实卡与操作指南重复，编解码及音轨限制独有 | 保留 10 分钟和目标范围事实，合并重复步骤 |
| `decrease-video-volume` | `/en/video-tools/decrease-video-volume` | video-tools | ready / true | A | 降低过响视频的音频响度 | 有 LUFS、响度一致性与输出说明 | SSR 有 | 有音轨和目标阈值问答 | 3 条相关视频工具 | 5/5 | 事实卡与操作指南重复，编解码及音轨限制独有 | 保留范围和轨道事实，合并重复步骤 |

## 整改前搜索信息

| Tool ID | Title | Description | H1 |
| --- | --- | --- | --- |
| smart-print | Print Multiple Images on One Page Free \| Webify | Arrange multiple JPG, PNG, and WebP images on A4 pages. Choose grid or auto layouts, preview your pages, and download a print-ready PDF. Free and private. | Print Multiple Images on One Page |
| save-your-paper | Save Paper Printing Photos and Screenshots on A4 \| Webify | Compare automatic and fixed layouts for your photos or screenshots. Check the A4 page count and image sizes before downloading a PDF to print. | Save Paper When Printing Images |
| chinese-homework-printer | Chinese Homework Printer for Worksheet Photos \| Webify | Arrange Chinese homework photos in question order, rotate sideways worksheets and check characters and pinyin in the A4 preview. Download a printable PDF. | Print Chinese Homework Photos |
| video-trimmer | Video Trimmer Online – Free & Private \| Webify | Trim videos online for free. Cut clips, select fixed durations, or remove unwanted sections directly in your browser. No uploads required. | Free Online Video Trimmer |
| sensitive-text-redactor | Redact Sensitive Text Locally in Your Browser \| Webify | Redact emails, phone numbers, IPv4 addresses, Luhn-valid card numbers and common credentials locally. Review matches, mask selected text and copy the actual result. | Sensitive Text Redactor |
| sensitive-file-redactor | Redact Sensitive Data in Files Locally \| Webify | Scan and redact TXT, MD, LOG, JSON, CSV, DOC/DOCX and XLS/XLSX locally. Review matches, confirm Office compatibility changes and download a validated redacted file. | Sensitive File Redactor |
| document-metadata-remover | Document Metadata Remover – PDF, Word & Excel \| Webify | Remove metadata from PDF, Word, Excel, and PowerPoint files online for free. Clear author details and document properties privately in your browser. No uploads. | Document Metadata Remover |
| exif-viewer | EXIF Viewer — View Image Metadata Online \| Webify | View EXIF, GPS, and camera metadata in JPG, PNG, and WebP images right in your browser. Files are never uploaded. | EXIF Viewer |
| video-frame-extractor | Extract Frames From Video Online (JPG) \| Webify | Extract still JPEG frames from a video in your browser. Set an interval or frame count and download the frames as a ZIP. | Video Frame Extractor |
| screenshot-redactor | Redact Screenshots Online — Blur or Cover Text \| Webify | Blur, pixelate, or cover sensitive parts of a screenshot in your browser. Redaction happens on your device. | Screenshot Redactor |
| compress-image | Compress Images Online for Free \| Webify | Compress JPEG, PNG, and WebP images in your browser. Reduce photo file size without uploading your files. | Compress Image |
| remove-metadata | Remove EXIF & GPS Metadata From Photos \| Webify | Strip EXIF, GPS, and other hidden metadata from images in your browser before you share them. No uploads, no account. | Remove Metadata |
| resize-image | Resize Images Online — Change Width & Height \| Webify | Resize JPG, PNG, and WebP images to exact pixel dimensions in your browser. Lock the aspect ratio and download the result. | Resize Image |
| convert-image | Free Online Image Converter (JPG, PNG, WebP) \| Webify | Convert images between JPG, PNG, and WebP in your browser. Pick an output format and download the converted file, with no upload. | Image Converter |
| qr-generator | Free QR Code Generator — Create QR Codes Online \| Webify | Create simple black and white QR codes from text or URLs. Download high-quality PNG or SVG files. Free, private, and no uploads required. | Generate QR Codes from Text or URLs |
| local-llm-hardware-calculator | What LLMs Can I Run? Local LLM VRAM Calculator \| Webify | Enter your GPU VRAM, Apple unified memory, or system RAM to find local LLMs that may fit. Compare GGUF quantizations and see how context length changes memory needs. | Local LLM Hardware Calculator |
| android-tv-debloat | Android TV Debloat with ADB Disable & Restore Scripts \| Webify | Paste an ADB package list from your Android TV or Google TV, check known package risks, and create paired disable and restore scripts on your device. | Android TV Debloat |
| face-blur | Blur Faces in Photos Online — Free Face Blur Tool \| Webify | Automatically detect and blur faces in photos directly in your browser. Blur, pixelate, or hide faces without uploading your images. | Blur Faces in Photos Automatically |
| make-picture-black-and-white | Make Picture Black and White Online – Free \| Webify | Make any picture black and white online for free. Convert photos to grayscale or pure black and white, preview and download. No uploads required. | Make Picture Black and White Online |
| sprite-normal-map-generator | Sprite Normal Map Generator — Free Online Tool \| Webify | Generate normal maps for pixel art sprites and sprite sheets directly in your browser. Adjust surface details, preview dynamic lighting, and export PNG normal maps. | Generate Normal Maps for 2D Sprites |
| crop-image | Crop Image Online — Free JPG, PNG & WebP Cropper \| Webify | Crop JPG, PNG, and WebP images to a free area or a fixed ratio such as 1:1, 4:3, or 16:9. The crop runs in your browser and nothing is uploaded. | Crop Image |
| heic-to-jpg | HEIC to JPG Converter — Convert iPhone Photos \| Webify | Convert HEIC and HEIF photos from iPhone to JPG in your browser. Free, private, and no files are uploaded. | HEIC to JPG |
| compress-image-with-pngdeer | Compress Images with pngdeer Online \| Webify | Compress PNG, APNG and JPEG images locally with pngdeer. Automatic quality, original-format downloads and no image uploads. | Compress Images with pngdeer |
| png-optimizer | PNG Optimizer — Losslessly Compress PNG Files \| Webify | Optimize static PNG images without losing quality. Lossless PNG compression runs in your browser, so files stay on your device. | PNG Optimizer |
| app-icon-alpha-remover | Remove Alpha Channel from PNG App Icons \| Webify | Remove the alpha channel from a PNG app icon and download an opaque 8-bit RGB PNG. The image stays in your browser. | App Icon Alpha Remover |
| favicon-generator | Favicon Generator — Create ICO, PNG & PWA Icons \| Webify | Create favicon.ico, PNG favicons, Apple Touch Icons, and PWA icons from one image. Download a complete favicon package. Free and private. | Generate Favicons from Any Image |
| svg-optimizer | SVG Optimizer — Compress SVG Files in Your Browser \| Webify | Compress and minify SVG files with local processing. Compare previews and code, preserve coordinates or choose precision, and download or copy the optimized SVG. | SVG Optimizer |
| svg-animation-presets | SVG Animation Generator — Free SVG Animation Presets \| Webify | Add animations to SVG files with ready-to-use presets. Preview effects, customize timing, and export animated SVG, CSS, or HTML. Free and private. | Animate SVGs with Ready-to-Use Presets |
| merge-pdf | Merge PDF Files Online for Free \| Webify | Combine multiple PDF files into one document in your browser. Reorder the files, merge them, and download the result without uploading. | Merge PDF |
| split-pdf | Split PDF Online — Separate Pages & Ranges \| Webify | Split a PDF into separate files by every page or by custom ranges such as 1-3, 4-7. Runs in your browser with no upload. | Split PDF |
| document-viewer | Document Viewer: Open PDF, Word & Text Files Privately \| Webify | Open and preview PDF, DOC, DOCX, TXT and Markdown files directly in your browser. Files are read on your device and never uploaded, and scripts, macros and remote images are blocked. | Document Viewer |
| markdown-to-html | Markdown to HTML Converter — Free Online Tool \| Webify | Convert Markdown to clean HTML instantly. Preview, copy, and download HTML directly in your browser. Free, private, and no uploads. | Markdown to HTML Converter |
| document-field-extractor | Extract Fields from PDF, Word and Excel to JSON \| Webify | Extract named fields from PDF, Word, Excel, TXT and Markdown. Review matches by page, table or cell, then download flat JSON. Files stay in your browser. | Document Field Extractor |
| word-counter | Free Online Word Counter – Count Words & Characters \| Webify | Count words, characters, sentences, paragraphs, and reading time instantly. Free, private, and processed entirely in your browser. | Free Online Word Counter |
| file-text-count | File Word Counter — Count Words in PDF, DOC & DOCX \| Webify | Count words and characters in PDF, DOC, DOCX, TXT, and Markdown files directly in your browser. Free, private, and no upload required. | File Word Counter |
| video-thumbnail | Video Thumbnail Generator — Make a Cover From Any Frame \| Webify | Pick a frame from a local video, crop it to 16:9, 9:16 or 1:1, add a title, and export a PNG or JPG thumbnail in your browser. Nothing is uploaded. | Video Thumbnail Generator |
| video-contact-sheet | Video Contact Sheet Generator — MP4 & WebM Frame Grid \| Webify | Capture frames at even intervals from an MP4 or WebM video and combine them into one timestamped image. Choose 4–25 frames, grid columns, spacing and background, then download PNG or JPG. Nothing is uploaded. | Video Contact Sheet Generator |
| video-mute | Remove Audio from Video \| Webify | Remove audio tracks from an MP4 or WebM video in your browser. The picture is copied without re-encoding, and the file stays on your device. | Remove Audio from Video |
| increase-video-volume | Increase Video Volume Online – Free LUFS Volume Booster \| Webify | Make quiet videos louder with LUFS-based volume normalization. Adjust audio locally in your browser without uploading your video. | Increase Video Volume Online |
| decrease-video-volume | Decrease Video Volume Online – Free LUFS Volume Reducer \| Webify | Reduce loud video audio with LUFS-based normalization. Set a target loudness and process your video privately in your browser. | Decrease Video Volume Online |
