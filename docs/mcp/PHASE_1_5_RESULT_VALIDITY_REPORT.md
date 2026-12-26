# Webify — Phase 1.5 Tool Result Validity Fix

## 1. Executive Summary

**Compress Image 的旧文件下载已修复。** 在 Google Chrome 中把 JPEG 画质从 65 改到 73，主区和弹窗都没有产生旧文件下载。改回 65 仍需重压。重新以 73 压缩后，下载从 25,904 字节变为 30,115 字节。原件回退时，预览和下载使用同一份原件。

审计以 `app/data/tools.ts` 的 `status === 'ready'` 为边界。为避免把语言切换丢失状态误报为旧文件可下载，分两项统计。

| 检查项 | 审计 | 确认缺陷 | 已修复 | 未发现问题 | 不适用 | 待验证 |
|---|---:|---:|---:|---:|---:|---:|
| 生成、显示、复制与交付，对应第 6 节 Issue 列 | 44 | 23 | 23 | 19 | 2 | 0 |
| 切换语言应保留当前输入和结果 | 44 | 38 | 38 | 6 | 0 | 0 |

两项有 17 个工具重叠，按工具 ID 去重共 44 个工具至少受一项影响，均有针对性修复。第一项含 1 个压缩工具和 22 个其他工具。两项只读检查器的旧检查内容已验证清除，只有生成文件交付这一项不适用。统计针对本阶段的结果一致性，不代表工具的每一种格式、配置和环境都已验证。文档元数据专项存在 5 个基线失败，见第 12 节。

## 2. Repository Snapshot

- 检查日期为 2026-12-13（Asia/Shanghai）。分支 `main`，基点 `f69b7a545abbb47855da0e5195501994724ebfd9`，跟踪 `origin/main`。未创建提交、推送或部署。
- 开始时工作区已有 `AGENTS.md`、更新日志及用量数据、日历、压缩页、压缩说明和部分测试改动。`docs/mcp/`、`scripts/mcp-poc/`、`output/pdf/` 已有未跟踪内容。以现有文件为基础合并，保留并行改动。未把工作区的整个 diff 计作本次新增。
- 已阅读仓库规则、页面与 SEO 规范、Phase 0 报告、Phase 1 报告及 JSON、PoC 脚本、工具注册表与语言配置。历史证据沿用原文件，新的运行结果分目录保存。

| 历史文件（`docs/mcp/`） | 核对的 SHA-256 |
|---|---|
| `PHASE_0_TECHNICAL_DISCOVERY_REPORT.md` | `150631021474ab4f689aad88877212f5f7ab0e0bc5f2f368baac3d1b4de979f5` |
| `PHASE_1_BROWSER_EXECUTION_POC_REPORT.md` | `4e8480260207b5f69d0371ad3c098db09794c62bba20b3f7c05479f318087503` |
| `PHASE_1_BROWSER_EXECUTION_POC_RESULTS.json` | `f08b66f825b5e84404f60ee6ac1ad34da0b3da577b85665a62f6501777407be1` |

## 3. Result Validity Principle

A generated result must correspond to the current input and effective parameters. Any change that affects the output must invalidate the previous result until a new result is successfully generated.

提交时记录输入身份、有效参数和任务代次。参数比较使用处理器实际接收的值。输出相关变更在同一事件内使旧结果失效，改回参数也不恢复。防抖等待、处理、失败、取消和重置期间都不能交付旧数据。交付前再检查，异步任务也须在最后一次等待结束后检查。保留旧预览时明确提示。按需渲染的导出从当前参数生成，变更时丢弃未完成的快照。审核决定由用户作出。切换语言、缩放和打开预览等纯展示操作保留结果。

## 4. Compress Image Bug Analysis

Phase 1 的案例 03 在 65 完成后改为 73，页面仍显示成功，实际下载仍是 65 的 25,904 字节。重新压缩才得到 30,115 字节。历史实现通过 `resultQuality` 判断是否显示提示，成功状态、按钮和 `downloadImage()` 却仍可以仅凭旧结果存在继续交付。仅比较两次画质会在改回 65 时误恢复。`generation` 和 `AbortController` 本身只管理任务，不能证明已完成的结果仍有效。

另一个不一致在于旧逻辑可以预览编码候选文件，却在候选不小于原件时下载原件。用户看到的文件大小、压缩方式和实际交付可能不同。当前工作区已有部分压缩保护，历史结论取自保留的 Phase 1 下载记录。

## 5. Compress Image Fix

关键代码在 `app/pages/image-tools/compress-image.vue`。沿用 `app/processing/image-compression/`、`ImageCompressionProcessor`、原有文件选择和 `ImagePreviewer`，未改变编码算法。

| 环节 | 现在的判断和操作 |
|---|---|
| 输入和提交 | `selectImage()` 先 `reset()`。每次选择重新建立代次，包括同文件重选。`compress()` 锁定原始 `File` 对象和 `effectiveQuality`，拒绝重复提交。 |
| 参数 | JPEG、WebP 采用 40–100 的整数，默认 82。`updateQualityInput()` 和 `commitQualityInput()` 处理暂时为空、舍入和上下限。`''`、`65.4`、`065` 提交后仍为 65 时保留结果。PNG 的质量为 `undefined`。 |
| 有效性 | `CompressionOutput` 持有 `source`、`quality` 和实际交付的 `blob`。`isResultValid` 同时要求成功状态、相同 `File` 引用和相同有效质量。文件名、大小、尺寸均不能代替身份。 |
| 参数变更 | 同步侦听有效画质，退回 `selected`，撤销临时下载 URL，显示重压提示和上次预览的真实参数。改回参数不会自行进入 `success`。 |
| 主区和弹窗 | 两处按钮共用 `isResultValid` 和 `downloadImage()`。处理函数在创建 URL 前再次拒绝无效结果。无其他独立下载快捷入口。 |
| 重压及中断 | `clearResult()` 关闭预览并释放 URL。完成时检查代次、取消信号、原文件和质量。`cancel()`、`invalidSelection()`、重选、失败和卸载均不恢复历史输出。 |
| 原件回退 | 候选严格更小时才交付它，否则直接保留原始 `File`。`savings`、`outputMode`、文件名、替代文字、预览和下载都使用实际交付对象。回退显示原件，不宣称节省。 |

## 6. Complete Tool Audit Matrix

按注册表顺序列出。Current Behavior 记录修复前的业务逻辑，Issue 只统计输入、参数、处理与交付。Resolution 末尾的「保留实例」表示该工具还复现了切换语言重建页面，已通过第 9 节的公共修复处理。没有该标记的 6 个工具原本已有稳定页面标识。每行的检查均沿实际调用路径进行。

| Tool ID | Result Type | Execution Mode | Invalidation Trigger | Current Behavior | Issue | Resolution |
|---|---|---|---|---|---|---|
| smart-print | PDF | Multi-file processing | 增删、重排、旋转、版式、方向、边距和间距 | 导出期间编辑后仍交付旧布局快照 | CONFIRMED_BUG | `useSmartPrint` 取消旧导出，反序重导核对两页图像 |
| save-your-paper | PDF | Multi-file processing | 图片、顺序、每页数量、布局 | 节纸入口允许在导出过程中重排，旧任务继续下载 | CONFIRMED_BUG | 共享导出代次，本入口验证重排和重试 |
| chinese-homework-printer | PDF | Multi-file processing | 作业图片、旋转、排序、排版 | 作业入口等待图片读取时修改顺序仍可交付旧 PDF | CONFIRMED_BUG | 共享取消逻辑，单独解析重试后的页序 |
| video-trimmer | 视频 | Manual processing | 片段、保留或移除、剪辑模式 | `key` 再次相等就恢复旧文件 | CONFIRMED_BUG | `useStaleResult` 锁定失效，实测重剪时长；保留实例 |
| sensitive-text-redactor | 脱敏文本 | Debounced processing | 原文、规则、手工选择、替换方式 | `useTextRedaction` 同步清空旧输出，等待新检测时不可复制 | PASS | 新规则生效前两处复制均被拦截，重算后复制 `Revised HIDDEN`，保留实例 |
| sensitive-file-redactor | 脱敏文件 | Manual processing | 文件、检测规则、匹配、替换、确认 | 撤回重建确认后仍可下载已生成文件 | CONFIRMED_BUG | 清输出和 URL，应用及下载再核对确认；保留实例 |
| document-metadata-remover | 验证后的文档 | Manual processing | 更换文件、重置、验证结果 | 固定清理流程，重置丢弃输出，未验证文件不可下载 | PASS | PDF 标题清除、替换和页宽通过，格式限制见第 12 节；保留实例 |
| exif-viewer | 图片属性 | Inspector | 选择、替换、清空 | 重置后按新输入读取属性，无生成文件 | NOT_APPLICABLE | 确认 JPEG 换 PNG 后尺寸更新；保留实例 |
| video-frame-extractor | 单帧、预览、ZIP | Automatic processing / Manual processing | 时间间隔、帧数、模式、视频 | 参数已更改，原帧和批量下载仍在 | CONFIRMED_BUG | 同步清帧、关闭预览、中断 ZIP，重抽 10→3；保留实例 |
| screenshot-redactor | 打码图片 | Preview then export | 图片、遮挡区域、撤销、重做 | 编辑历史变化调用 `invalidateExport`，清除旧下载 | PASS | 增加区域后下载消失，重导字节改变；保留实例 |
| compress-image | JPEG、WebP、PNG 或原件 | Manual processing | 文件身份、有效画质、重压、重置 | 历史案例 03 修改画质后下载旧字节，候选预览和回退原件也可能不一致 | CONFIRMED_BUG | 同一有效性判断和实际交付 Blob，详见第 5 节；保留实例 |
| compress-image-to-target-size | 目标大小结果 | Manual processing | 目标字节、格式、允许缩放、背景 | 已提示过期，但改回原值又允许下载 | CONFIRMED_BUG | 锁定失效，500 KB→20 KB→500 KB 仍须重压；保留原有页面标识 |
| remove-metadata | 清理后图片 | Manual processing | 更换或重选文件 | 无可调清理参数，替换调用 `resetOutput`，旧任务隔离 | PASS | 复选并检查 JPEG 签名和尺寸；保留实例 |
| resize-image | 指定尺寸图片 | Manual processing | 有效宽高、文件 | 默认侦听延迟，同一事件链仍能取得旧尺寸 | CONFIRMED_BUG | 同步比较有效正整数，160×96→80×48；保留实例 |
| convert-image | 转换图片 | Manual processing | 输出格式、文件 | 格式变更和视图更新之间仍可下载旧格式 | CONFIRMED_BUG | 同步重置并提示，核对 WebP→PNG 签名；保留实例 |
| qr-generator | 二维码 | Debounced processing | 文本、导入内容、输出设置 | 先 `resetGeneration` 再等待定时器，旧下载已失效 | PASS | 同一事件改文本后无旧下载，第二份图片改变；保留实例 |
| local-llm-hardware-calculator | 筛选结果和复制文本 | Live computation | 模型、硬件、量化、筛选条件 | 计算和复制均读当前筛选集 | PASS | 模拟剪贴板逐行核对 Llama→Qwen；保留实例 |
| android-tv-debloat | 审核后的脚本文本 | Live computation / Preview then export | 包列表、勾选、风险和授权 | 新导入清空审核，脚本按当前选择计算 | PASS | 两次导入分别检查脚本文本，未执行任何命令；保留实例 |
| face-blur | 模糊或遮挡图片 | Preview then export | 区域、选中状态、效果、强度、格式、画质 | 导出等待期间修改效果仍可能交付旧遮挡 | CONFIRMED_BUG | 中止 `exportRequest`，重新导出并检查中心像素 |
| palette-extractor | 色板和复制内容 | Automatic processing | 图片、色数、忽略白色、复制格式 | 提取任务更新时旧色块的点击仍能复制旧颜色 | CONFIRMED_BUG | `copyCodes` 只接受当前色板成员，实测 6→4；保留实例 |
| make-picture-black-and-white | 黑白图片 | Preview then export | 源图、灰度设置、格式 | 同步调度更新，最终文件按当前参数全尺寸渲染 | PASS | 实测 PNG→JPEG 两份签名；保留实例 |
| sprite-normal-map-generator | 法线图、颜色图和帧 JSON | Debounced processing | 强度、细节、平滑、通道、帧网格 | 防抖前和网格错误时旧结果仍可能导出 | CONFIRMED_BUG | `canDownload` 统一约束三个入口，恢复后验证两帧 |
| crop-image | 裁剪图 | Preview then export | 源图、有效裁剪矩形、格式和有效画质 | 异步编码期间修改裁剪框仍可能下载原范围 | CONFIRMED_BUG | 递增导出代次，320×192→192×192；保留实例 |
| heic-to-jpg | JPG | Manual processing | 文件替换、重选 | PNG 只作预览，转换任务持有原文件，重选清结果 | PASS | 合成 HEIC 两次转 JPG 并核对尺寸；保留实例 |
| compress-image-with-pngdeer | 压缩图片或原件 | Manual processing | 文件、重新处理 | `usePngdeerOutput` 清理任务与输出，`keptOriginal` 区分原件 | PASS | 页面 `compress-images-with-slimdeer.vue`，复选验证 PNG；保留实例 |
| png-optimizer | 无损 PNG 或原件 | Manual processing | 文件、重新处理 | 无画质选项，固定优化流程重置旧结果 | PASS | 两次验证 PNG 和尺寸；保留实例 |
| app-icon-alpha-remover | 不透明 PNG | Debounced processing | 输入、实际背景色 | 交付对比 `outputColor`，等待重绘时拒绝旧结果 | PASS | 白底切黑底后旧点击无下载，新字节变化；保留实例 |
| favicon-generator | ICO、ZIP、HTML、清单 | Debounced processing | 图像、留白、圆角、代码和清单 | 异步侦听开始前可导出旧图标 | CONFIRMED_BUG | 同步清预览并停止旧导出，验证留白 28 的 ICO；保留实例 |
| svg-optimizer | 优化后的 SVG | Automatic processing | SVG、精度、多遍、元数据和注释 | 设置改变后仍有一个旧 SVG 可下载窗口 | CONFIRMED_BUG | 同步启动 `reoptimize`，新文件不含测试注释；保留实例 |
| svg-animation-presets | 动画 SVG | Preview then export | 图稿、预设、动画参数 | 导出时按当前状态序列化，播放和预览缩放不参与 | PASS | 改预设后重新检查 SVG 内容，保留预览沙箱；保留实例 |
| merge-pdf | 合并 PDF | Multi-file processing | 增删、替换、重排 | `onListEdited` 清输出并中止处理 | PASS | 两个 PDF 页宽顺序 150、160→160、150；保留实例 |
| split-pdf | 分拆 PDF | Manual processing | 文档、拆分模式和页范围 | 同步清结果，处理阶段限制修改 | PASS | 第 1 页换第 2 页，解析页宽 150→160；保留实例 |
| pdf-to-image | 图片或 ZIP | Manual processing | 文档、页选、格式、分辨率、JPEG 质量 | 清输出并取消旧任务，处理时锁定控件 | PASS | 同一 PDF 改格式，实测 PNG→JPG；保留实例 |
| image-to-pdf | PDF | Multi-file processing | 增删、排序、纸张和边距 | 列表与选项变更清 `usePdfImageOutput` 输出 | PASS | 提取 PDF 图像宽度，320、256→256、320；保留实例 |
| document-viewer | 文档预览 | Inspector | 更换、清空和取消读取 | 新读取清理旧会话，迟到预览不发布，无生成文件 | NOT_APPLICABLE | 第二份 TXT 预览不再含第一份文本；保留实例 |
| markdown-to-html | HTML、预览、复制 | Debounced processing | Markdown 文本和导入 | 变更到侦听回调之间可下载旧 HTML | CONFIRMED_BUG | 等待 180 ms 前同步清旧结果，核对等长 HTML 正文；保留实例 |
| document-field-extractor | 提取结果、JSON | Manual processing | 文档、字段名、标签、方向 | 编辑字段后可导出旧 JSON，迟到匹配仍可能写入 | CONFIRMED_BUG | 同步失效并核对修订号，`alpha`→`beta`；保留实例 |
| word-counter | 统计与复制 | Live computation | 文本、清空、长文节流 | 长文等待时仍展示旧数字，迟到复制反馈可能错位 | CONFIRMED_BUG | 等待时显示占位，2→等待→40,000→1；保留实例 |
| file-text-count | 文件文字统计 | Automatic processing | 文件、取消或重置 | 先清统计再读取，按任务代次发布 | PASS | 更换合成文本后计数 2→1；保留实例 |
| video-thumbnail | 缩略图 | Preview then export | 选帧、裁剪、标题、格式、JPEG 质量 | 改回旧参数解锁原图，切换比例到裁剪更新之间可下载旧图 | CONFIRMED_BUG | 锁定失效并同步更新裁剪，160×90→120×120，换帧后字节更新，保留实例 |
| video-contact-sheet | 视频联系表 | Preview then export | 排列、取帧、标注、格式、JPEG 质量 | 改回参数恢复旧下载，生成中变更可能发布过时画布 | CONFIRMED_BUG | 锁定失效并取消过期任务，改列数后 512×473→344×783，保留实例 |
| video-mute | 无声视频 | Manual processing | 更换视频或重做 | 输入变更取消并清输出，播放模式不影响结果 | PASS | 更换输入后用 ffprobe 确认两份均只有视频流；保留实例 |
| increase-video-volume | 调响视频 | Manual processing | 文件、实际目标 LUFS、模式 | 修改响度后旧下载 URL 仍可用 | CONFIRMED_BUG | 同步撤销并保留分析，测量 −16→−18 LUFS；保留实例 |
| decrease-video-volume | 调低音量视频 | Manual processing | 文件、实际目标 LUFS、模式 | 调低入口同样保留错误目标的文件 | CONFIRMED_BUG | 单独用较响输入实测 −16.01→−18.01 LUFS；保留实例 |

## 7. Confirmed Bugs

以下按主要成因划分，每个工具只计一次。矩阵中的 23 个工具包含正常交互可见的问题，也包含需在同一事件链或处理等待期间触发的竞态。

| 修复前的缺陷 | 工具数 | 证据和可观察影响 |
|---|---:|---|
| 成功状态和实际交付脱节 | 1 | Compress Image 的历史下载证据见第 4 节。 |
| 改回旧值会恢复结果 | 4 | 目标大小、视频剪辑、视频缩略图、联系表仅检查当前参数键是否相等。缩略图比例切换另有一个侦听间隙，补测实际得到 1 次旧下载。 |
| 等到视图更新才清理上次结果 | 6 | 图片转换、改尺寸、Markdown、SVG 优化、Favicon、文档字段。对照环境中分发输入事件后立即触发旧按钮，每项都下载一次，内容与该项第一次下载逐字节相同。 |
| 编辑时仍交付导出开始时的快照 | 5 | 三个打印入口保留旧排序，裁剪和人脸模糊可交付编辑前的区域或效果。检查了异步完成路径和导出期间实际可编辑的控件。 |
| 改动后旧输出缺少保护 | 5 | 两个响度工具、视频抽帧、精灵法线图和敏感文件脱敏。旧链接、单项与批量文件或已经撤回确认的文件仍可交付。 |
| 旧复制或旧统计 | 2 | 色板重算时旧色块仍能复制，长文本等待更新时仍显示前一份计数。对照中各触发 1 次。 |

另一项共因通过 44 个页面逐一对照发现。切换语言后，原页面标题节点在 38 个工具上脱离文档，压缩工具已完成的内容也随之消失。其余 6 个工具已有稳定页面标识。该问题影响当前有效结果的保留，和旧文件错误交付分开记录。

## 8. Fixed Tools

- **保留旧预览的工具**。压缩工具通过 `isResultValid` 判断，目标大小、剪辑、缩略图、联系表使用 `useStaleResult`。结果引用不变时，曾失效就继续失效。新生成或清空才替换状态。缩略图同步更新实际裁剪框，联系表中止设置已变化的生成任务。
- **需要立即清除旧输出的工具**。`convert-image`、`resize-image` 同步 `resetOutput()`。`document-field-extractor` 同步 `clearResults()` 并在 `extract()` 检查 `revision`。抽帧通过 `clearFrames()` 释放单帧及 ZIP 并关闭预览。两个音量工具撤销旧 URL，保留可复用的输入分析。更换预设但目标 LUFS 不变时下载 URL 保持不变。
- **自动更新和复制**。Markdown 在防抖前清空，SVG 优化立即重算，Favicon 同步清理旧资源并取消旧打包，法线图在等待、错误和无效网格期间封锁交付。色板拒绝空列表与已离开当前色板的对象。字数统计对长文本显示等待状态，短文仍同步更新。
- **按需导出**。三个打印入口的 `invalidateExport()`、裁剪的 `exportGeneration` 和人脸模糊的 `exportRequest` 使编辑前的任务无法交付。纯预览操作不触发重做。敏感文件撤销确认时 `clearExport()` 释放下载，`apply()` 和 `download()` 再次验证。未自动替用户确认或更改审核结论。

## 9. Shared Component Changes

| 共享位置 | 处理和覆盖 |
|---|---|
| `app/composables/useStaleResult.ts` | 新增一个同步侦听器，比较函数留在业务侧。四个调用方均测试参数改回、禁止旧下载和重新生成。 |
| `app/composables/useSmartPrint.ts`、`app/components/smart-print/SmartPrintPage.vue` | 控制导出代次、取消与提示，保留现有 PDF 渲染器。三个入口各自做实际下载和页序检查。 |
| `app/composables/useVideoLoudness.ts`、`app/components/tools/VideoLoudnessTool.vue` | 监听规范化目标和处理方向。分别用低响度与高响度输入走提高、降低两个入口。 |
| `nuxt.config.ts` 的 `pages:extend` | 给缺少显式 `key` 的 ready 页面补充注册表 ID，保持同工具跨语言的实例身份。不同工具各有标识，不缓存离开的页面，不改路径、名称或重定向。原有显式标识继续生效。 |
| `useImageTransformOutput` | 检查转换、改尺寸、HEIC、PNG 和图片去元数据，五者的公共代次和释放逻辑可用。只有前两者需要更早发出参数变更，修复位于页面。 |
| `usePdfImageOutput`、`usePngdeerOutput`、`app/processing/worker-client.ts` | 两个 PDF 互转页面已有同步清理和任务互斥。slimdeer 的替换、回退处理与 Worker 的任务隔离未发现同一缺陷。这三个模块均未改动。 |

没有引入全站任务框架。单工具的 `useDocumentFieldExtractor`、`useFaviconGenerator`、`useFileRedaction`、`useSpriteNormalMap` 保留各自的职责，其余独立处理见第 6、8 节。

## 10. UI and Localization Changes

复用按钮禁用、原有状态行、处理状态、提示与预览组件。压缩保留上次预览和重压文案，弹窗显示上次应用的质量或原件标识。`common.processAgain` 提示重新处理，`common.exportAgain` 提示导出期间输入或设置已变。`localize-message.ts` 处理已有消息转换路径。打印页 `pdfSnapshot` 说明中途更改图片或排版将取消下载。没有新增警告面板、全局样式、Dock 或广告变更。

核对 `app/config/locales.ts` 中 `en`、`zh-cn`、`zh-tw`、`ja`、`es` 五份文案，覆盖简繁用语、参数与操作含义。目录测试检查 key 和插值。浏览器检查本地化 H1、页面语言、原始 key、可见按钮及页面宽度。压缩专项逐语言检查选择、处理中、成功、错误、旧预览和弹窗。长版打印和目标大小测试还覆盖各自的错误及恢复路径。其他工具以矩阵中的输入、变更和结果路径为主，没有逐一人为制造所有引擎错误。

## 11. Regression Test Results

### 11.1 静态检查与专项

macOS，Node 24.19.0，pnpm 11.25.0，Google Chrome 158.0.8127.108。隔离副本使用现有依赖和独立的 Nuxt 缓存，不复制 `.env`，关闭遥测、服务端业务 API 和真实统计。通过 `rsync -ani` 核对副本中的 `app`、`scripts`、`AGENTS.md` 和 `nuxt.config.ts`。运行后仅编辑报告、校验和收集证据。

| 命令 | 结果 |
|---|---|
| `git diff --check`、`pnpm lint`、`pnpm typecheck`、`pnpm build` | 通过。构建有大于 500 kB 的分块及插件耗时警告，没有构建错误。 |
| `pnpm test:unit`、`pnpm test:components`、`pnpm test:images` | 通过，分别为 238、22、9 + 7。包含翻译目录及直接调用压缩处理函数的用例。 |
| `pnpm test:analytics`、`pnpm test:tool-stats` | 通过，5、7。使用本地测试环境。 |
| `node --experimental-transform-types --import ./scripts/alias-register.mjs --test scripts/smart-print-state.test.mjs` | 通过，16。含导出取消、双击、晚到、失败恢复和资源释放。 |
| `pnpm test:video`、`pnpm test:video-trimmer`、`pnpm test:video-loudness`、`pnpm test:video-mute` | 通过，11、8、14、22。 |
| `pnpm test:png`、`pnpm test:metadata`、`pnpm test:black-white`、`pnpm test:sprite-normals`、`pnpm test:svg` | 通过，7、16、9、7、17。`test:metadata` 针对图片。 |
| `pnpm test:sensitive-redaction`、`pnpm test:redactor`、`pnpm test:document-field-extractor`、`pnpm test:markdown-to-html`、`pnpm test:pdf` | 通过，44、20、19、12、26。 |
| `pnpm test:text-stats`、`pnpm test:file-text`、`pnpm test:document-viewer`、`pnpm test:document-viewer-security` | 通过，19、75、125、100。部分专项包含重复测试，不合计为独立用例数。 |
| `pnpm test:llm-hardware`、`pnpm test:android-tv-debloat`、`pnpm test:geo` | 通过，12、10、4。 |
| `pnpm test:document-metadata` | **失败，23/28**。对照副本和当前工作区同样失败 5 项。具体影响见第 12 节。 |

### 11.2 安全复核

检查了文件选择、类型及大小校验、失败和取消、下载前的状态检查、异步覆盖、URL 释放、渲染边界及本地处理链。变更没有新增上传、鉴权、服务端接口、原始 HTML 注入、分析事件或依赖。Markdown 和 SVG 保留原有净化与隔离，文档查看器安全测试通过。脱敏用例只对合成文件主动操作确认。未将读取到的真实用户文件作为测试输入。

`scripts/mcp-poc/local-session.mjs` 以独立 Chrome 上下文运行，禁用扩展、Service Worker 和非本地连接。只放行指定回环页面和资源 GET，请求含合成文件名标记、非 GET、外站和意外路径均拒绝，统计请求在本地返回 204。模拟剪贴板，下载写入单独的临时目录。最终选用的浏览器记录没有文件名标记外传、广告、分析请求、未预期网络或页面错误。开发热更新 WebSocket 被主动拦截。区分记录 Vite 连接提示、TensorFlow Lite CPU 初始化信息以及动画预览 `about:srcdoc` 拒绝脚本执行的浏览器提示，未放宽生产沙箱。

### 11.3 Chrome 验收与证据

使用 `pnpm dev --host 127.0.0.1 --port 43916 --no-fork`，只请求本机。复跑脚本如下，端口可通过环境变量指定。脚本使用仓库已有 Playwright，视频校验使用本机 `ffmpeg` 和 `ffprobe`，HEIC 样本通过 `sips` 从合成 JPEG 转换。`--matrix` 可在结果脚本后追加工具 ID 分批执行。

```sh
export WEBIFY_TEST_PORT=43916
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/compress-image.e2e.mjs --matrix
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/result-validity.e2e.mjs --matrix
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/locale-continuity.e2e.mjs
```

压缩专项 10 个场景及 20 个语言与视口组合全部达到预期。负向场景的 `failed`、`stopped`、`cancelled`、`authorization_required` 是被断言的业务结果，脚本最终 `passed: true`。每个场景原输入字节保持不变。

| 案例 | 实际结果 |
|---|---|
| 01 | JPEG，65，166,372→25,904 字节，320×192。 |
| 02 | 候选不更小，使用原始文件名，2,320 字节。预览、下载、输入逐字节相同。 |
| 03 | 先从弹窗成功下载 65，修改到 73，主动分发主区和弹窗点击，再改回 65。失效窗口新增下载事件为 0。再以 73 重压并实际保存 30,115 字节。全过程只有两次合法下载。 |
| 04 | 替换清旧输出，新 WebP 质量 55，288×176，18,776 字节。 |
| 05 | 延迟本地 Worker 再取消，无旧下载。重做 PNG 得 8,073 字节，256×160，逐像素相同。 |
| 06 | 模拟同名目标已存在，保留原目标，不覆盖。 |
| 07 | 损坏 JPEG 无下载，换有效输入后恢复，质量 83，38,499 字节。 |
| 08 | 临时目录不可写，未触发下载和落盘。 |
| 09 | 浏览器拒绝接收文件，未误报保存成功。 |
| 10 | 同一文件重选后重新编码与基准相同。同名、同字节数、同尺寸但内容不同的第二个输入得到 1,117 字节。离页释放预览 URL，返回后无旧结果。 |

`scripts/image-transform-output.test.mjs` 直接运行页面逻辑，拦截 `URL.createObjectURL` 和 `click()`。反复调用失效的 `downloadImage()` 不会新增 URL 或下载。另覆盖同值、取消后新任务失败、迟到回调、快速双提交、换文件、非法选择和 PNG 无画质参数。浏览器测试核对实际事件、文件签名、尺寸、字节、回退原件和无损像素。

其他 43 个工具每个均完成 5 种语言的业务流程，初始与结果在 1440、768、390、320 px 下检查。按工具保留最后一组完整通过记录，共 215 个工具与语言组合，385 次真实下载读取，另有统计、检查器和模拟复制验证。切换语言后检查原页面节点仍在，存在导出操作时检查相应入口仍可用。与压缩专项分开计数。全站连续切换另测 176 次，880 组初始布局检查无横向溢出、按钮异常裁切或原始翻译 key。单上传入口按容器核对，压缩工作区依次宽 960、720、342、272 px，居中。双栏中的上传区、多图片列表和附属上传按钮不单独要求居中。

| 取证方向 | 校验样例 |
|---|---|
| 内容、格式、像素 | HTML 前后均为 2,151 字节，正文从 `Initial` 变成 `Revised`。字段 JSON 的值变为 `beta`。SVG 移除注释。ICO 头和内容已核对。裁剪变为正方形。人脸遮挡改为实色后中心区域符合预期。 |
| 多文件 | 三个打印入口分别暂停读取、编辑排序、恢复旧回调，旧下载均未产生。重试后解析 PDF，页内图像宽从 `[320,256]` 变为 `[256,320]`。另核对合并 PDF 和图片转 PDF 的真实页序。 |
| 视频 | 剪辑时长 3.167→2.167 秒，符合快速剪辑容差。联系表换列后为 344×783，缩略图切正方形后为 120×120，换帧后下载从 4,763 变为 5,293 字节。抽帧 ZIP 从 10 项变为 3 项，第一项与单帧下载相同。音量独立测量见矩阵。 |
| 隐私和复制 | 文件撤回确认后禁止交付，重新确认、替换规则变更并再次生成，JSON 值依次为 `REMOVED`、`NEW`。文本两处复制在变更瞬间未写入旧内容，重算后写入 `Revised HIDDEN`。截图新增区域后重新导出。 |
| 长版附加回归 | `scripts/smart-print-pdf.e2e.mjs` 35 个场景、41 次 PDF 对比、120 项响应式检查。`scripts/compress-image-to-target-size.e2e.mjs` 39 项通过。两者在临时副本增加回环限制和统计拦截，使用全新工作目录，避免写入仓库既有 `output/pdf/`。 |

本次证据在被 Git 忽略的 `.cache/mcp-phase15/`。原始 JSON 与截图保留在本地，重跑会分配新的目录名。报告内的数字和结论无需依赖缓存即可阅读。

- `sdk-0Fs520/results.json` 为压缩验收。关键截图包括同目录的 `zh-cn-1440-result.png`、`zh-cn-768-result.png`、`zh-cn-390-result.png`、`zh-cn-320-stale.png` 和 `zh-cn-320-preview.png`。
- `tools-zSr37g/results.json` 是六个同事件旧文件的字节对照，`tools-SJRrfy/results.json` 是色板和字数对照。`tools-VGMBrA/results.json` 记录补测发现的缩略图比例竞态。
- `locale-UnQb2M/results.json` 和 `locale-gRzFoW/results.json` 为页面重建的修复前后对照。`verified.json` 逐工具列出最终采用的证据目录，核对了注册表顺序、语言、视口、截图和事件。`tools-39Jmrv`、`tools-tJP3YC`、`tools-zVVndK` 仅采用通过全部五语的工具。`tools-TLtNzW` 为 10 项完整复测，`tools-7d5SF0` 为缩略图、联系表、文本脱敏的最终增强复测。
- 初跑曾遇到测试选择器不匹配、隔离副本 Worker 资源路径限制、并发连接重置和热更新引发的页面刷新及 hydration 错误。修正选择器，在副本内使用已安装的 FFmpeg、PDF.js，稳定开发服务后逐项复跑。旧断言中允许改回参数或编辑时仍交付快照的行为同步更新。保留中间失败记录，未将整批失败结果计为通过。
- `checks/` 保留静态与专项日志、长版 `pdf-report.json`、目标大小 `report.json`、`accept-seo.json`、`accept-geo.json`。`inventory.json` 是 URL 与生成文件核对结果。

### 11.4 翻译与发现入口

Chrome 检查后重新运行 `pnpm test:unit`，238 项通过，含 `app/i18n/catalog.test.ts`。保持开发服务运行，依次执行下列命令。第二个地址只作预期 canonical 值。没有访问生产站点。

```sh
pnpm check:seo http://127.0.0.1:43916 https://webify.tools ../accept-seo.json
pnpm check:geo http://127.0.0.1:43916 https://webify.tools ../accept-geo.json
pnpm check:llms
pnpm test:llms
```

- SEO 303/303 页面语言组合、512/512 重定向、14/14 预期 404 及 60 组本地化 FAQ 通过。检查了标题、描述、H1、canonical、hreflang、OG 和索引状态。未改变页面搜索意图。
- GEO 295/295 个 SSR 页面通过，核对 220 个本地化工具说明、事实、限制、使用方法和结构化数据。
- `/sitemap.xml` 为有效 XML，`/robots.txt` 的 Sitemap 指向正确。295 个唯一 URL 均已在本机核对 200、自指 canonical、语言链接和索引资格，含 220 个工具页面和 40 个分类页面。无占位、别名或禁止索引页面混入。
- `check:geo` 在隔离副本执行生成流程，`check:llms` 通过，`test:llms` 9 项通过。四个发现文件均返回 200。两份 llms 均为 UTF-8 纯文本，分别 10,296 和 984,849 字节。响应、重新生成文件与工作区逐字节一致。完整 URL 集合等于 Sitemap，简版 65 个链接均在已验证集合中。

## 12. Unresolved Issues

本阶段已确认的旧结果交付、显示和语言切换问题均已处理。已跑的普通用户流程未发现新增功能回归。额外的文档元数据专项仍有以下两个独立问题，不能把全部测试标为通过。

| 失败 | 定位、影响和后续处理 |
|---|---|
| 4 项涉及 XLSX | `app/processing/document-metadata/ooxml.ts:81` 检查内容类型时对样本返回 `macros`。常规 XLSX 读取、独立重开、多格式连续处理及内容变更验证用例未完成。需要单独核对 SheetJS 产生的内容类型声明与实际宏部件，保留对危险文件的拒绝策略。 |
| 1 项涉及加密 PDF | `app/processing/document-metadata/engine.test.ts:124` 期望 `encrypted`，`app/processing/document-metadata/pdf.ts:97` 返回 `invalidPdf`。文件仍被拒绝，但错误分类不准确。需要单独核对 PDF 解析异常与错误映射。 |

`checks/before-document.log` 和 `checks/workspace-document.log` 的五个失败测试名逐项一致，`app/processing/document-metadata/` 无修改。普通 PDF 的元数据清理、重选和下载验证已通过。这些问题涉及格式识别及处理器行为，按本阶段限制没有放宽安全校验、修改核心算法或改写预期绕过失败。

**未执行及边界**。未对每种可能的编解码器、超大文件、损坏格式和每个设置排列做全组合测试。没有逐个运行仓库内所有独立浏览器脚本，使用隔离的统一回归脚本覆盖 44 个工具，并补跑本次改动的打印和目标大小长版脚本。未使用真实个人文件或个人浏览器，也未进行线上、广告、真实统计、生产鉴权、跨浏览器或实体移动设备测试。检查的 320、390、768、1440 px 均为真实 Chrome 的模拟视口。脚本检查布局几何、可见操作与关键截图，未对全部文案做逐像素或人工逐句认证。

## 13. Development Specification Updates

- [页面组件规范的 Result Validity & Output Consistency](../TOOL_PAGE_COMPONENT_SPEC.md#result-validity--output-consistency) 位于第 15 和 16 节之间。11 条规则覆盖对应关系、即时失效、历史预览、防抖、全部交付入口、处理函数复核、异步清理、文件身份、原件回退、纯展示操作和回归测试。
- [AGENTS.md](../../AGENTS.md) 增加一条简短引用。保留已有 Changelog 与用量规则。本阶段为既有工具修复，无新工具登记或 TokenRecord。

## 14. Modified Files

以下按本次涉及的路径分组。已有文件中与本任务无关的内容保留。

| 范围 | 文件 |
|---|---|
| 规范、报告与页面实例 | `AGENTS.md`、`docs/TOOL_PAGE_COMPONENT_SPEC.md`、`docs/mcp/PHASE_1_5_RESULT_VALIDITY_REPORT.md`、`nuxt.config.ts` |
| 组件 | `app/components/smart-print/SmartPrintPage.vue`、`app/components/tools/VideoLoudnessTool.vue` |
| `app/composables/` | `useStaleResult.ts`（新增）、`useDocumentFieldExtractor.ts`、`useFaviconGenerator.ts`、`useFileRedaction.ts`、`useSmartPrint.ts`、`useSpriteNormalMap.ts`、`useVideoLoudness.ts`、`useVideoTrimmer.ts` |
| `app/pages/image-tools/` | `compress-image.vue`、`compress-image-to-target-size.vue`、`convert-image.vue`、`crop-image.vue`、`face-blur.vue`、`palette-extractor.vue`、`resize-image.vue`、`sprite-normal-map-generator.vue`、`svg-optimizer.vue` |
| `app/pages/document-tools/` | `document-field-extractor.vue`、`markdown-to-html.vue` |
| 文本及视频 | `app/pages/text-tools/word-counter.vue`、`app/pages/video-tools/video-contact-sheet.vue`、`app/pages/video-tools/video-frame-extractor.vue`、`app/pages/video-tools/video-thumbnail.vue` |
| `app/i18n/` | `en.ts`、`zh-cn.ts`、`zh-tw.ts`、`ja.ts`、`es.ts`、`localize-message.ts`、`smart-print.ts` |
| `scripts/` | `image-transform-output.test.mjs`、`compress-image-to-target-size.e2e.mjs`、`smart-print-pdf.e2e.mjs`、`smart-print-state.test.mjs` |
| `scripts/mcp-poc/` | 调整已有 `compress-image.e2e.mjs`、`local-session.mjs`，新增 `locale-continuity.e2e.mjs`、`result-validity.e2e.mjs` |

`git diff --stat` 的工作区快照为 **47 个已跟踪文件，+468 / −171**。该统计含已有及并行的日志、用量、日历、压缩说明和部分重叠改动，未计入任何未跟踪文件。当前未跟踪的 11 个文件中也包括三份历史报告与 JSON、已有 PoC 脚本和夹具、已有 PDF 等。没有暂存或清理这些文件。未改变工具注册表、标题、描述、H1、路由 URL、canonical、hreflang、Sitemap、llms 发现结构、核心处理器、依赖或生产广告系统。

## 15. Readiness for Agent Contract

**就已验证的结果有效性而言，可以开始 Phase 2 的设计。** Compress Image 的重新处理、原件回退、禁止交付和失败恢复已有可重复的业务依据。其他工具按各自的生成模式验证，不能从按钮是否可点或预览是否存在推定导出成功。文档元数据的 XLSX 与加密 PDF 异常分类应在承诺这些格式的可靠支持前另行处理。

本阶段到此停止。未实现 Agent Contract、Agent Mode、正式 Recipe Schema、远端服务、运行时或 WebMCP。没有新增 `data-agent-*`、安装 MCP SDK、发布包、部署、提交或推送。
