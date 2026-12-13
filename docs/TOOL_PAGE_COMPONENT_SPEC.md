# Webify Tool Page Component Spec

## 1. Purpose

本规范是 Grok、Codex、GPT 及其他 Coding Agent 创建 Tool Page 的默认前置规范，约束页面组合、组件职责、状态与处理边界、响应式、本地隐私、资源所有权及抽象时机。

目标是在工具增长到 20、30、50+ 时保持统一的视觉、交互和组件语言。**Consistency != identical layouts.** 工具可以有不同布局，但必须复用已经验证的基础能力。

本文件基于当前工作区真实代码，包括已经存在的 EXIF Viewer。下文的“当前实现”描述事实；MUST / SHOULD 是新工具的实现约束，不表示所有旧页面已完全符合。源码变更后必须重新检查相应 API。

- **MUST / MUST NOT**：正确性或职责边界的必需约束。
- **SHOULD / SHOULD NOT**：默认选择；偏离时说明具体需求及原因。
- **MAY**：需求明确时可选。
- 组件样式与单上传组件宽度规则统一见第 5 节。

## 2. Core Principles

**Reuse existing primitives first. Compose second. Abstract only after repeated real usage.**

- 先选择已存在的 Page Pattern，再选择组件，最后实现工具业务差异。
- 共享 Layout 负责布局与视觉状态；Page / composable 负责业务与资源；Processor / Reader 负责处理或读取。
- MUST NOT 为统一外观制造 fake Output、fake success 或没有业务意义的箭头。
- 相似页面不等于相同业务；不得为了减少行数合并不稳定的职责。

## 3. Before Building a Tool

实现前 MUST 检查 git status，保护已有修改，并阅读最近的真实参考页面。至少检查 Layout、FilePicker、预览组件、Processor、Worker、格式/下载 helpers、registry、routing 和 tokens。

创建组件前依次判断：

1. 现有组件的 props 能否满足？
2. 现有 slots 能否满足？
3. 组合现有组件能否满足？
4. 这个稳定模式是否已经出现在至少 2–3 个真实工具中？
5. 重复来自视觉布局还是业务逻辑？

仅在明确缺口无法通过合理复用解决时新增组件；跨工具抽象还必须满足第 20 节。不得默认以“This tool is special”为理由重造基础组件。

## 4. Tool Page Patterns

| Pattern | 流程 / 结构 | 当前成熟度 | 实际实现 |
| --- | --- | --- | --- |
| Transform | Input → Transform → Output | Canonical；共享布局已在多个工具使用 | Compress Image、Image Converter、Resize Image、Remove Metadata、HEIC to JPG、PNG Optimizer |
| Media | Stage + Inspector + Result Assets | 已验证的页面级 Reference Pattern；尚无通用 Media Layout | Video Frame Extractor |
| Inspector | Input → Inspect → Information | Emerging Inspector Pattern；已有第一个真实页面 | EXIF Viewer |

### Transform

- 标准 Transform Tool MUST 使用 `TransformToolLayout`，除非真实交互不适合 Input / Output 模式；不能仅因文件格式不同绕开布局。
- 不重复实现两栏、preview surface、箭头及其动画、移动堆叠或 controls 位置。
- Compress Image 是主要参考；其余五个工具还使用 `TransformToolPage` 与 `useImageTransformOutput()`。
- 当前 Transform 页面初始状态在输入 pane 放 FilePicker，输出 pane 保留真实的等待文案；选择后输入 pane 显示原图或适合格式的预览。这个现状不等同于独立的单上传入口，见第 5、24 节。

### Media

- Video Frame Extractor 初始为 FilePicker；选择后是原视频 Stage、Extraction Inspector、文件信息与 Replace，结果显示在下方网格。
- `VideoSourcePreview` 显示所选视频；`ImageLoader` 显示 frame assets；`ImagePreviewer` 提供多图浏览；单帧下载与 ZIP 属于页面业务。
- 当前卡片将 timestamp / download 放在图片下方的 action strip，并非图片内 overlay。
- MUST NOT 强行套入 TransformToolLayout。**Pattern exists; generic layout component does not yet exist.** 不因此新建 `MediaToolLayout`。

### Inspector

- EXIF Viewer 已实现 FilePicker → 原图 + 分组信息 / All metadata，并复用图像预览组件。
- 桌面 Preview | Information；移动端 Preview ↓ Information；无变换箭头和输出图片。
- 轻量 Reader + presentation normalization 足够；MUST NOT 为只读检查强行套 Processor 或创建 Tool Engine。
- 当前没有 `InspectorToolLayout`；直到至少 2–3 个真实 Inspector Tools 出现稳定重复前 MUST NOT 提前抽取。

## 5. Shared Components

### FilePicker

源码：[FilePicker.vue](../app/components/file/FilePicker.vue)。职责：**Local file entrance**。

| Props | 当前 API / 默认值 |
| --- | --- |
| `accept` | MIME、`image/*` 等 wildcard 或 `.jpg` 等扩展名，逗号分隔；默认 `''` |
| `multiple` / `disabled` | 均默认 `false` |
| `maxFiles` / `maxFileSize` | 可选；后者为每个文件的字节上限 |
| `localOnly` | 默认 `true`，显示“Stays on your device” |
| `paste` | 默认 `false`；开启后仅在 picker 内处理文件粘贴 |
| `primaryText` | 可选 idle 文案；drag / accepted 文案由组件管理 |

- Events：`select(files: File[])`；`invalid({ code: 'type' | 'size' | 'count', message, files })`。
- 支持选择、drag/drop、整体批次的类型/数量/大小校验；禁用状态阻止入口；重置原生 input 后再 emit，允许同文件重选。
- 类型校验依据 MIME / 扩展名，不验证实际 bytes；Processor / Reader 仍 MUST 验证需要的格式和解码能力。
- 不负责 decoding、ArrayBuffer 处理、Object URL、preview、Worker、Processor 或 upload。`localOnly` 是提示，不能替代隐私审查。
- FilePicker 通常属于 idle / no-file 状态；选择后 SHOULD 展示 actual content，不能将 accepted picker 当主预览。
- **当页面只有一个上传组件时，其容器最大宽度 MUST 为 960px，水平居中。** 小屏幕使用父容器可用宽度并保留页面现有边距；MUST NOT 使用固定 `960px` 宽度或导致横向溢出的最小宽度。在页面入口容器配置，不改 FilePicker core。该规则不意味着与某一个参考工具绑定。

推荐写法：

```vue
<template>
  <div class="tool-entry">
    <FilePicker />
  </div>
</template>

<style scoped>
.tool-entry {
  width: 100%;
  max-width: 960px;
  margin-inline: auto;
}
</style>
```

实际使用时按工具需求配置 `accept`、`multiple`、文案及事件。验证时确认容器宽度不超过 960px、水平居中，并且手机屏幕没有横向溢出。

现有 Transform 双 pane 初始入口仍受输入栏宽度约束；这是现状差异，不应误称现有上传框实际宽度已是 960px，也不授权本轮重构旧页面。

### ImageLoader

源码：[ImageLoader.vue](../app/components/image/ImageLoader.vue)。职责：**src → load → decode → reveal**。

- Props：`src: string` 必需；`alt = ''`；`fit: 'contain' | 'cover' = 'contain'`；`aspectRatio?: string | number`；`loading: 'eager' | 'lazy' = 'eager'`。
- 适用于 input / output、result image、inspector preview。当前没有对外声明业务 emits / slots。
- 内部状态 `idle / loading / ready / error`；尝试原生 `decode()`，浏览器拒绝 decode 但图像可用时保留原生加载结果；generation 保护 src 切换。
- 140ms 后才显示 ambient loading，800ms 后提示 Preparing image；ready 立即生效，视觉 reveal 的清理计时不会延迟 readiness。支持 reduced motion 与错误状态。
- 不负责 File selection、createObjectURL、revokeObjectURL、processing 或 fullscreen navigation。
- **MUST NOT revoke URLs it does not own.** 高度来自容器或 aspectRatio；不能要求它替页面解决 layout。

### ImagePreviewer

源码：[ImagePreviewer.vue](../app/components/image/ImagePreviewer.vue)；数据类型：[PreviewImage](../app/components/image/types.ts)。

- Props：`items: PreviewImage[]` 必需；`closeOnBackdrop = true`；`loop = false`。
- Models：`v-model:open` 默认 `false`；`v-model:index` 默认 `0`，内部限制到有效索引；items 清空时关闭。
- `PreviewImage`：`id?: string | number`、`src: string`、可选 `alt / label / meta`，均为 display-only。
- Events：`close()`；`change(item, index)`。Slot：`actions({ item, index })`。
- 单图不显示 previous / next；多图支持按钮与 Left / Right，非 loop 边界禁用。输入框等编辑目标保留自己的方向键行为。
- 使用 Nuxt UI `UModal` / Reka 的 fullscreen dialog、portal、focus trap、Esc 与 scroll lock；进入聚焦 Close，退出动画结束后恢复仍存在的触发元素。
- 点击空白 stage 的关闭由 `closeOnBackdrop` 控制；点击图片与业务 actions 不应误关闭。页面 SHOULD 在打开时聚焦实际 trigger，以兼容 WebKit。
- 使用共享 preview backdrop；reduced motion 改为短 fade，移动控件为 44px。
- 不负责下载业务、Blob / URL 生命周期、image transformation 或 metadata editing。下载 MAY 通过 `actions` 注入；Inspector 原图预览无需强加 Download。

### TransformToolLayout

源码：[TransformToolLayout.vue](../app/components/tools/TransformToolLayout.vue)。

| API | 当前名称 |
| --- | --- |
| 必需 props | `inputLabel: string`、`outputLabel: string` |
| 可选 props | `status: 'idle' \| 'ready' \| 'processing' \| 'success' = 'idle'`；`animateReady: boolean = true` |
| Slots | `input`、`input-meta`、`output`、`output-meta`、`controls`；均无 slot props |
| 视觉变量 | `--transform-preview-height`、`--transform-preview-background`、`--transform-preview-border` |

- 负责 pane 标签、surface wrappers、输入/输出对称布局、变换指示器、响应式方向与 controls 区位置。
- 不理解 JPEG、PNG、WebP、HEIC、质量、尺寸、metadata、File、Blob、Processor、Worker 或 Download。
- 没有业务 model / event；Page 只传 visual status，不操纵底层 animation details。

GOOD：业务 controls 通过 slot 注入。

```vue
<TransformToolLayout input-label="Original" output-label="Converted" :status="visualStatus">
  <template #controls><form @submit.prevent="convertImage">…</form></template>
</TransformToolLayout>
```

BAD（这些 props 不属于当前 API，也不应加入 Layout）：

```vue
<TransformToolLayout quality="82" format="webp" lossless />
```

### Page chrome 与 Overlay primitives

- [TransformToolPage.vue](../app/components/tools/TransformToolPage.vue) 已存在：必需 props `title / description / categoryName / categoryPath`，一个 default slot；包含 Breadcrumb、H1、短描述及现有 `tool-page-*` 局部样式约定。它不是 Processor 或 pane grid。
- 当前没有独立通用 `ToolHeader`、`Overlay`、`Backdrop` Vue 组件。MUST NOT 把这些概念名写成现有组件。
- Overlay 复用 [overlays.css](../app/assets/css/overlays.css) 的 `.webify-overlay-backdrop`、`.webify-overlay-command`、`.webify-overlay-preview` 与进入/退出样式。
- z tokens 当前为 backdrop 45、Dock 50、Launcher 60、Image preview 70，preview content 为 71；复用 tokens，不随意堆高 z-index。
- [Dockbar.vue](../app/components/home/Dockbar.vue) 使用 Teleport + Transition backdrop 与 `UPopover modal=false`；支持搜索、分类、方向键、Enter、Esc、⌘/Ctrl+K 和焦点恢复。它是非模态 launcher，不能假设拥有 ImagePreviewer 的 focus trap / scroll lock。
- 新 overlay SHOULD 复用 Nuxt UI / Reka 的语义及共享样式；保留 reduced-motion / reduced-transparency 降级，不重造全屏环境。

### ToolStory（One Tool, One Story）

Every tool starts with a real problem, and every problem has a story.

每个工具都从一个真实问题出发。可以在操作区之后、使用说明之前加入一段开发者说明，讲清使用者遇到的困难，以及开发这个工具的缘由。正文通常为 2–4 段，使用平实的口吻；操作步骤、参数和格式限制放在使用说明中。有真实使用场景时再编写，无需为每个工具补齐故事或虚构个人经历。

在现有工具的五种语言 catalog 中配置 `tools[id].story`。共享类型 `ToolStory` 定义在 `app/utils/tool-story.ts`。`paragraphs` 是纯文本段落数组，`title` 可覆盖当前语言的默认标题，`author` 和 `publishedAt`（`YYYY-MM-DD`）只在有可核实信息时填写。

从 `~/components/tools/ToolStory.vue` 导入组件，在页面中使用 `<ToolStory :story="tool.story" />`。组件通过 SSR 输出固定品牌标识、H2 和各段正文；省略故事或传入空白段落时不产生可见元素和间距。维护故事时同步各语言并重新生成 llms 文件，核对实际 SSR 内容及阅读顺序。

## 6. Preview Surface Rules

**Preview Surface displays content. Metadata lives outside the Preview Surface.**

- 普通 Transform / Inspector surface 内只放图片、必要占位或真实 loading / error。
- MUST NOT 将 filename、大小、尺寸、Replace、Download、saved % 或 format badge 叠在普通图片预览上。
- Media Asset Card MAY 有必要的 timestamp / download overlay，但要保证可访问与内容可见；当前 frame 卡片使用独立底部 action strip。
- ImagePreviewer 的 fullscreen toolbar / info 是专用 overlay 模式，不是普通页面 preview surface。

## 7. Metadata / Action Rows

默认结构参考 Compress Image：

```text
filename                         Replace / Download
FORMAT · WIDTH × HEIGHT · SIZE
optional restrained result metric
```

- Filename SHOULD 单行、ellipsis、`min-width: 0`；通过现有 `title` 策略提供全名。
- Action MUST 不缩小：`flex: 0 0 auto` 或 `flex-shrink: 0`；键盘 focus 可见。
- 元数据使用次级文字与 tabular numbers；长值使用 `overflow-wrap: anywhere`，不能撑宽页面。
- 结果 MAY 显示真实 `XX% smaller · Saved XX`；不使用巨大文件大小 KPI。
- 当前共享 Transform 页多数仅在 output-meta 显示格式/尺寸/大小，Download 位于 controls。不能声称已经统一提供 output filename / Download row。
- Inspector 信息值 MUST 文本渲染；过滤 binary、functions、内部键及过长 payload。EXIF 无时区日期不能补造 UTC，GPS 不推断城市。

## 8. Tool Header

- Page SHOULD 使用 Breadcrumb → H1 → Short description；保持 compact functional header。
- Header、SEO 与 Breadcrumb 属于 Page level，MUST NOT 放进 TransformToolLayout 或 Processor。
- Transform 页可复用 TransformToolPage；Compress Image、Video Frame Extractor、EXIF Viewer 当前在页面内组合 header。没有要求为 Media / Inspector 扩大这个 wrapper 的职责。
- 标题字号目前不同：Transform / EXIF 通常 42px / 窄屏 34px；Media 是 50px / 窄屏 36px。它们不是必须完全一致的单一 header API。

### Registry、routing、SEO

- 复用 [tools.ts](../app/data/tools.ts)、[tool-categories.ts](../app/data/tool-categories.ts) 和 [home-categories.ts](../app/data/home-categories.ts)；不重设计 schema。`category`（URL / 路由 / SEO taxonomy）、`homeCategory`（首页分组 taxonomy）与 `section`（首页 Featured 位）是三个不同字段。首页分组 MUST 读取 `tool.homeCategory`，MUST NOT 从 URL 推断。
- [CategoryPage.vue](../app/components/tools/CategoryPage.vue) 来自 URL taxonomy registry；Dock 与[首页](../app/pages/index.vue)按 `homeCategory` 分组与筛选（All / Image / Document / Video / Privacy / Others，顺序来自配置）。MUST 验证首页 All / 分类筛选、分类页和 command search，不能只验证分类页。
- 公共页面在 [nuxt.config.ts](../nuxt.config.ts) 经 pages:extend 增加 locale 路由；[locale middleware](../app/middleware/locale.global.ts) 将 legacy 路由 301 到默认 locale，拒绝不支持的 locale。
- 内部链接使用 [useLocaleRoute().localePath](../app/composables/useLocaleRoute.ts)，不硬编码导航 `/en`。当前 completed tools 的 SEO canonical 使用默认 `/en/...`、`config.public.siteUrl`、`useSeoMeta` 和 `useHead({ titleTemplate: '%s' })`；不重复追加站点标题。
- 已完成可索引工具按实际政策设置 `indexable`；[sitemap](../server/routes/sitemap.xml.ts)由 registry 生成。保持一个 canonical tool page；Metadata 下的 Remove Metadata 页面当前只是到 Privacy 路由的 redirect。

## 9. Controls

- Layout 提供 controls 位置 / slot；Tool 决定内容、校验、启用状态与提交。
- 已有例子：Compress 的 Quality / PNG lossless note；Resize 的 Width / Height / Lock ratio；Converter 的 Output Format；PNG Optimizer 的 lossless mode 说明。
- MUST NOT 给 Layout 增加 quality、format、resizeWidth、lossless 等业务-specific props。
- SHOULD 复用 semantic form、fieldset、legend、label 与现有局部样式；防止非法提交，取消后允许恢复操作。

## 10. State & Motion

- 简单工具可用 `idle / selected / processing / success / error`，但不强制统一 enum。
- **Layout state != Business state**：selected / 已解码通常映射 `ready`；Cancel / Error 在仍有可用输入时可回到 ready。
- Transform 箭头当前：idle 中性静态；ready 色彩强调且 `animateReady=true` 时一次 600ms sweep；processing 持续 1.4s sweep；success 380ms 轻微 scale pulse。
- 桌面向右，≤767px 向下；reduced motion 禁用箭头动画，保持状态色。`animateReady=false` 可避免恢复已有输入时重播。
- MUST NOT 为普通 utility 引入 state machine library 或把视觉计时器作为处理完成条件。

## 11. Processing Architecture

实际公共 contract：[types.ts](../app/processing/types.ts)。

```ts
interface ProcessingProgress { value: number; stage?: string; message?: string }
interface ProcessorContext {
  signal?: AbortSignal
  onProgress?: (progress: ProcessingProgress) => void
}
interface Processor<TInput, TOutput> {
  process(input: TInput, context?: ProcessorContext): Promise<TOutput>
}
```

- `value` 是 0–1 fraction，不是 0–100；stage / message 可选，`clampProgress` 限制范围。阶段检查点数值不能当作实际测量百分比。
- Page / composable：UI state、File、options、调用、result、显示 URL 与下载资源。
- Processor：可验证的处理工作、输入/格式校验、进度、取消、结果数据与自己创建的临时资源；不得包含 Vue、SEO、registry 或页面布局。
- 实际实现包括 [ImageCompressionProcessor](../app/processing/image-compression/processor.ts)、[ImageTransformProcessor](../app/processing/image-transform/processor.ts)、[VideoFrameExtractorProcessor](../app/processing/video-frame-extractor/processor.ts)。前后两者声明 `implements Processor`；ImageTransformProcessor 通过同形 `process` 使用 contract，不应虚构它已有 implements 声明。
- 五个 Transform 页复用 [useImageTransformOutput](../app/composables/useImageTransformOutput.ts)，这是真实 image-transform composable，不是 Universal Tool Engine。
- Inspector MAY 直接使用 Reader；EXIF 的 [reader.ts](../app/processing/exif-viewer/reader.ts) 与 [presentation.ts](../app/processing/exif-viewer/presentation.ts)分别负责读取及展示归一化，没有 MetadataEngine。
- [ProcessingError](../app/processing/errors.ts) codes：`cancelled / invalid-input / unsupported-format / processing-failed / worker-error / unknown`；`throwIfProcessingAborted` 在入口与 await 后等合作检查点抛 cancelled。
- File / Blob 与大二进制 SHOULD 使用 shallowRef 或非深层 reactive 数据；优先 Object URL，避免 base64 和无意义全文件复制。

## 12. Workers

- 重计算 SHOULD 复用 [WorkerClient](../app/processing/worker-client.ts) 与 [Worker Protocol](../app/processing/worker-protocol.ts)，保持 `Tool UI → Processor → WorkerClient → dedicated Worker` 边界。
- `WorkerClient<TPayload, TResult>(worker)` 接管传入 Worker；`run(payload, { signal?, onProgress?, transfer? })`；`dispose()` 终止 Worker 并结清 pending jobs。
- Request：`process { jobId, payload }` / `cancel { jobId }`；Response：`progress { jobId, progress }` / `result { jobId, result }` / `error { jobId, error }`。
- 业务-specific `payload.kind` 可以扩展，不能因此重造 transport protocol。错误用 `serializeProcessingError` / `deserializeProcessingError`，仅 plain data 跨线程；stack 默认不传。
- Abort 会立即 reject 对应 job、移除监听并忽略迟到回复；cancel message 是 best effort。同步 CPU / WASM 不会因消息立即中断，worker 必须合作让出执行，或由其 owner 安全 terminate。
- 当前 compression / HEIC Processor 在 abort 时 dispose worker；HEIC worker 只处理 process，其取消依赖 termination，不能声称所有 worker 都实现 cancel 分支。
- 显式 transfer 会转移所有权；取消不能恢复已 detach 的 buffer / bitmap。未成功转移仍由原 owner 清理。
- Browser Worker MUST 只在 client-side action / mount 时创建；构造 Processor 及导入模块必须 SSR-safe。
- 没有通用 Worker Pool / Scheduler / Priority Queue；MUST NOT 为预计未来负载提前引入。

## 13. WASM

- [image-compress.worker.ts](../app/processing/image-compression/image-compress.worker.ts)仅 PNG 路径动态加载 optimizer；JPEG / WebP 不加载 PNG glue / WASM。
- [PNG optimizer](../app/processing/image-compression/png/optimizer.ts) lazy import codec、缓存初始化 promise，失败可重试，使用 single-thread oxipng；从 WASM memory 复制输出后创建 Blob。
- [heic.worker.ts](../app/processing/image-transform/heic.worker.ts)在 process 时 lazy import `heic-decode`，不在页面模块加载解码器。
- SHOULD 保持按相关格式/路径加载与合适的 Worker 使用；不得仅因出现一两块 WASM 新建 Universal WASM Runtime、WasmRegistry 或 WasmManager。

## 14. Resource Ownership

**MUST: Who creates it, owns it.**

- 页面创建的 original / output / result Object URL，由页面或明确的 owning composable 在 replace、new result、reset、unmount 时 revoke。
- SHOULD 先关闭关联 preview，再释放 URL。MUST NOT 在每次渲染或 settings change 重建稳定的 original URL。
- ImageLoader、ImagePreviewer、Layout MUST NOT revoke 外部传入 URL。
- [VideoSourcePreview](../app/components/video/VideoSourcePreview.vue)是明确例外：组件自身创建 display-only URL，因此自身在 File change / unmount 时释放；不释放 Processor 或结果的资源。
- `openCompressionImage()` / `openVideo()` helper 创建临时解码 URL 并返回 `dispose()`；调用者 MUST 在 finally 中调用，或像 EXIF Reader 一样读取尺寸后立即安全释放。metadata helper 已负责自己的 dispose，不重复接管其临时 URL。
- 当前没有通用 `downloadBlob` helper。图片 composable / 页面通过临时 `<a download>` 触发，下载 URL 60s 后释放并在 reset / unmount 清理；Media 单帧链接使用现有 frame URL，ZIP 使用 [createZipArchive](../app/utils/zip.ts)后创建独立 URL。
- 复用实际 helpers：[formatImageBytes / calculateSizeSavings / readCompressionImageMetadata / openCompressionImage](../app/processing/image-compression/image.ts)、[尺寸输入 helpers](../app/processing/image-transform/dimensions.ts)、[formatTimestamp / frameFilename](../app/processing/video-frame-extractor/timestamps.ts)、[openVideo / readVideoMetadata / seekVideo](../app/processing/video-frame-extractor/video.ts)。没有通用 `formatBytes` 导出，不猜命名。
- Bitmap 必须 close、临时 canvas 必须释放尺寸、owning WorkerClient 必须 dispose；timer / listener 随 owner 清理。

## 15. Async / Stale Result Safety

异步工具 MUST 防止 A starts → input changes → B starts → A finishes late 时 A 覆盖 B。这是 correctness requirement，不是可选性能优化。

- 重用 AbortSignal 与 generation / request id；变更输入、reset 和 unmount 时失效旧任务。
- 在 commit 前、await 后及 progress callbacks 检查是否仍属当前任务。
- 非中断式第三方 Reader 可以忽略其迟到结果，不能假称 AbortSignal 能停止库内部所有工作。
- 成功、错误、finally 都必须防止旧任务清理新任务状态；旧任务已创建的自有资源仍要清理。
- 参考 EXIF Viewer、Compress Image、useImageTransformOutput；测试 A → B → same A、取消及卸载。

## Result Validity & Output Consistency

A generated result must correspond to the current input and effective parameters. Any change that affects the output must invalidate the previous result until a new result is successfully generated.

1. 生成结果必须对应当前输入和实际生效的参数。提交时记录必要的输入身份、任务代次与规范化参数，交付时对照当前状态。不要仅凭存在结果来判断成功。
2. 输入、顺序、选区、审核决定或有效参数变化时，立即使受影响的旧结果失效。改回原参数也须重新生成。临时编辑没有改变有效参数时保留结果。
3. 可保留旧预览，但须明确标注其状态和已应用的参数，提示重新执行，禁止作为当前结果交付。预览和最终文件分离时，按当前参数实时生成的导出可以继续使用。
4. 自动处理或防抖工具须在变更当下失效，覆盖定时器等待、异步处理和失败期间。实时统计、检查和复制内容必须对应最新输入。
5. 主按钮、弹窗、快捷操作、单项及批量下载、复制与导出共享同一有效性判断。审核类工具必须尊重用户当前的选择和授权。
6. 在实际处理函数中再次检查，异步导出完成后、创建下载 URL 或写入剪贴板前也须检查。失效时终止交付并按需提示，不能仅依赖按钮禁用。
7. 取消、失败、重置、卸载和输入校验失败不得恢复历史结果。按第 15 节拦截迟到回调，释放旧任务拥有的 URL、计时器和处理资源。
8. 用实际文件对象或选择代次识别输入，覆盖同文件重选及同名、同大小、同尺寸的不同内容。多文件处理还须覆盖增删、替换与重排。
9. 原件回退是本轮有效结果，单独标明保留原件。预览、文件名、格式、大小、节省比例与实际交付的字节保持一致。
10. 切换语言、预览缩放、展开帮助等纯展示操作应保留当前结果。仅跟踪影响输出的值，例如无损 PNG 不使用 JPEG 质量。
11. 新工具必须有结果失效测试。验证生成、变更、拒绝旧交付、重新生成、实际下载字节或复制内容，并覆盖适用的改回、取消、失败、迟到任务、防抖间隔和纯 UI 操作。

## 16. Local-first Privacy

默认流程：**User file → browser → local processing → browser**。

- 用户文件 MUST NOT 上传；file bytes、filename、EXIF、GPS、metadata values MUST NOT 进入 API、analytics 或第三方服务。
- GPS 只显示可靠值；MUST NOT 调用 map / geocoding / reverse-geocoding。
- 原图与解析信息默认仅在当前页面内存中；不存 localStorage / IndexedDB，不隐式跨工具共享。
- 允许符合当前政策的 tool opened / used 级事件，但必须静态且不含文件数据。当前 [analytics plugin](../app/plugins/analytics.client.ts)是可选 GA page_view，只带 origin + pathname、path、静态 document title，不是已实现的 file-used telemetry。
- [useRecentTools](../app/composables/useRecentTools.ts)仅持久化 registry tool URLs；不能扩展为文件或结果存储。
- 本地文件处理不等于整站零网络请求：静态资源与配置后的 analytics 可请求网络。验证重点是文件与其内容不外传，不能误宣称完整离线或 zero tracking。

## 17. Responsive Rules

| 当前实现 | Desktop / Tablet | Mobile |
| --- | --- | --- |
| TransformToolLayout | ≥768px Input → Output；768–959px gap 20px、preview 360px；≥960px preview 400px | ≤767px Input ↓ arrow ↓ Output ↓ Controls；preview `clamp(240px, 78vw, 360px)` |
| EXIF Viewer | ≥768px 约 42% Preview / 余宽 Information；preview 随 viewport 高度约束 | ≤767px Preview ↓ Information；≤639px label / value 上下排列 |
| Video Frame Extractor | ≥960px Stage + 344px Inspector；results 3 columns；640–959px Stage ↓ Inspector，controls 内两栏，results 2 columns | ≤639px 单栏 Stage ↓ file info / Replace ↓ Inspector ↓ results；下载控件 44px |

- [default layout](../app/layouts/default.vue)为 main 保留 `140px + safe-area-inset-bottom` 的 Dock 底部空间，Tool canvas 为 near-white；仍 MUST 实测短屏动作不会被浮动 Dock 覆盖。
- 普通信息 panel SHOULD 自然随页面滚动；不能为两栏强制内部固定高度滚动。Launcher 的内部结果滚动属于专用 overlay。
- MUST 使用 `min-width: 0`、可换行长值、窄屏 stacking，并验证 long filename / value、无横向溢出及 safe area。
- Breakpoints 来自真实组件，不能把所有模式都强制到同一个断点。

## 18. Visual Language

- Tokens 来自 [tools.css](../app/assets/css/tools.css)、[main.css](../app/assets/css/main.css)及共享 overlays；SHOULD 复用 `--color-on-surface / secondary / outline-variant / primary-container` 等已有变量。
- Near-white canvas、淡中性边框、soft shadows、克制圆角、cool neutrals、blue / indigo / violet accent、内容优先、macOS-inspired、restrained motion。
- 普通图片 surface 当前为 `#f7f8fa`，Transform radius 20px / 窄屏 18px；暗色 media stage 是独立模式，不能复制到普通图片检查器。
- Liquid Glass 主要用于 Dock / Launcher / overlay controls。当前 FilePicker 有轻微渐变与 blur，手机会降级；这不允许所有内容 panel 都使用 glass。
- 避免紫色渐变泛滥、dashboard aesthetic、巨大 SaaS cards、重蓝灰背景与 neon glow。

## 19. Empty / Loading / Error States

- Empty MUST 真实，如“Compressed image will appear here”；没有结果不能显示 ready / success。
- Inspector 没有可读 metadata 是正常 empty，保留基本信息；解析失败与图片解码失败分开处理。
- Error SHOULD 短、inline、可恢复，如“Unable to read this image.”；复用 ProcessingError 的可靠用户文案，不为每次失败弹 Modal。
- 快速操作不能人为延迟。Compress / EXIF 仅延迟显示状态（180ms / 200ms），不延迟结果。
- 有实际完成量才显示 percentage / determinate progress；Video 使用已提取 frame 数 / 总数。只有阶段检查点的 encode / WASM 使用 stage / message，不伪造 0–100%。
- Loading 不等于 fake processing；preview 加载状态与业务处理状态分别管理。

## 20. Abstraction Rules

新抽象前 MUST 回答：

- [ ] 已出现于至少 2–3 个真实工具，而非未来设想？
- [ ] 重复是否稳定？
- [ ] 属于 UI duplication 还是 business duplication？
- [ ] 当前 props、slots、composition 是否已经足够？
- [ ] 职责能否用一句话解释？

**Do not create abstractions just because two files look similar.** 不满足则继续最小组合。具体能力确实缺失时可最小扩展现有组件，但不能借扩展引入无关职责或推测性 engine。

## 21. New Tool Decision Tree

```text
需要 media stage + 复杂 inspector / results？ → Media Pattern
否则，将 input 变换为 output？              → Transform Pattern
否则，读取并展示 information？              → Inspector Pattern
否则                                       → 最小组合现有 primitives
```

Media 的 stage / 多 asset 需求优先判断，避免把所有产生图片的工具误归 Transform。**First choose Pattern. Then choose Components. Then implement business logic.**

## 22. Standard Implementation Flow

1. 读本规范，检查 git status。
2. 检查最近的真实 reference Tool，确定 Pattern。
3. 复用已有 Layout；没有通用 Layout 的模式最小组合，不提前抽取。
4. 复用 FilePicker，配置格式 / 数量与单上传组件入口宽度。
5. 添加 selected content preview，metadata 放在 surface 外。
6. 添加 tool-specific controls 与校验。
7. 接入 Processor / Reader，显示实际 result / information。
8. 适用时复用 ImagePreviewer，通过 actions slot 注入业务动作。
9. 处理 cancellation、stale result、资源 cleanup、timer / listener。
10. 验证 responsive、Dock、keyboard、labels、focus、live regions、reduced motion。
11. 检查 registry、首页、分类、搜索、locale 与 SEO。
12. 跑 typecheck、lint、build 和相关测试。
13. 完成 browser smoke，审查 diff 与隐私边界。

## 23. Coding Agent Restrictions

除非任务明确需要，MUST NOT：

- 重设计现有 Layout，复制 FilePicker / ImageLoader / ImagePreviewer。
- 创建 Universal Tool Engine、新 Worker Protocol、Universal WASM Runtime 或 speculative shared Layout。
- 修改任务明确锁定的共享组件；当前不存在仓库统一的“locked components”清单，不能自行虚构锁定政策。
- 加入无关格式、speculative features 或不必要 dependencies。
- 伪造结果、进度或当前不存在的 API / 组件。

若组件不满足需求，先记录具体缺口，再选择最小扩展。文档 / architecture contract 任务默认只改文档，不顺手修改业务代码。

## 24. Canonical References

| Reference | 实际路径 / 用途 |
| --- | --- |
| Transform：Compress Image | [compress-image.vue](../app/pages/image-tools/compress-image.vue)：Canonical Layout、输入/输出 metadata rows、显式处理、真实 savings、预览及 cleanup |
| Transform：Image Converter | [convert-image.vue](../app/pages/image-tools/convert-image.vue)：格式 controls / 同一输出 composable |
| Transform：Resize Image | [resize-image.vue](../app/pages/image-tools/resize-image.vue)：尺寸输入 / ratio controls |
| Transform：Remove Metadata | [privacy-tools/remove-metadata.vue](../app/pages/privacy-tools/remove-metadata.vue)：canonical Privacy tool；[Metadata redirect](../app/pages/metadata-tools/remove-metadata.vue)不是第二套工具 |
| Transform：HEIC to JPG | [heic-to-jpg.vue](../app/pages/image-tools/heic-to-jpg.vue)：解码后 PNG display preview 与 JPG output 分开 |
| Transform：PNG Optimizer | [png-optimizer.vue](../app/pages/image-tools/png-optimizer.vue)：lossless note / PNG 处理路径 |
| Media：Video Frame Extractor | [video-frame-extractor.vue](../app/pages/video-tools/video-frame-extractor.vue)：真实 stage / inspector / grid Reference；尚无共享 Media Layout |
| Inspector：EXIF Viewer | [exif-viewer.vue](../app/pages/metadata-tools/exif-viewer.vue)：首个真实 Reference，Pattern 仍 Emerging；没有共享 Inspector Layout |

这些参考证明对应能力实际存在，不意味着每行都应复制。当前已知差异（本规范不授权修复）：

- P2：Transform 页在 idle 仍展示双 pane，唯一 FilePicker 在输入栏；尚未采用独立单上传组件的 960px 居中入口。
- P2：除 Compress 外，上述共享 Transform 页通常没有完整 output filename / action row，Download 在 controls；输出行规范尚未完整采用。

## 25. Pre-merge Checklist

### New Tool Checklist

- [ ] 已读本规范，检查当前 git 修改。
- [ ] 已确定 Pattern 并检查最近的真实 reference。
- [ ] 复用已有 Layout / FilePicker / preview components；无适合 Layout 时最小组合。
- [ ] 单上传组件容器最大 960px、居中、小屏自适应。
- [ ] Selected state 显示实际内容；metadata / actions 在普通 preview surface 外。
- [ ] 没有重复基础设施、业务-specific Layout props 或过早抽象。
- [ ] 本地处理确认：无 file bytes、filename、EXIF、GPS / metadata 外传。
- [ ] Object URL、Worker、bitmap / canvas、timer / listener 清理明确。
- [ ] Cancel、replace、reset、unmount 和 late results 已验证。
- [ ] 无结果、损坏文件与失败状态真实可恢复；无 fake progress。
- [ ] Desktop / Tablet / Mobile、长文件名、长值和 Dock 已验证。
- [ ] Keyboard、focus、alt / labels、live regions、reduced motion 已检查。
- [ ] Registry、首页 All / 分类、category page、command search、locale / canonical 正常。
- [ ] typecheck、lint、build 与相关测试通过。
- [ ] Browser smoke 包含选择、替换、same-file reselect、预览 / Esc、结果 / 信息与失败恢复。
- [ ] 已审查 diff，无无关格式、依赖或 speculative features。

### For Coding Agents

未来 Tool Prompt 可用以下简短前置语句：

> Before implementation, read and follow: docs/TOOL_PAGE_COMPONENT_SPEC.md.
> Use existing Webify patterns and components before introducing new abstractions.
> Then inspect the nearest canonical reference tool.
