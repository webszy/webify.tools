# Compress Image v1

本轮完成页面和处理代码。按用户最新要求，测试及构建验证留待用户确认之后，不能把下面的实现说明当作运行验证结果。

## Existing infrastructure reused

- [FilePicker](../../components/file/FilePicker.vue)：单文件选择、拖放、聚焦时粘贴和同文件重复选择。
- [ImageLoader](../../components/image/ImageLoader.vue)：压缩输出的加载、解码及显示动画。
- [ImagePreviewer](../../components/image/ImagePreviewer.vue)：单图全屏、Esc、关闭、焦点和 actions slot。
- [共享 Overlay](../../assets/css/overlays.css)：由 ImagePreviewer 继续使用。
- [Processor / ProcessorContext / ProcessingProgress](../types.ts)、[ProcessingError / AbortSignal 检查](../errors.ts)。
- [WorkerClient](../worker-client.ts)、[WorkerRequest / WorkerResponse](../worker-protocol.ts) 及其 transfer、取消和迟到响应处理。
- 当前 locale routing、Tool registry、CategoryPage、SEO 和 Webify tokens；下载沿用现有工具的原生 anchor 模式，仓库没有独立 download helper。

## Files changed

- [compress-image.vue](../../pages/image-tools/compress-image.vue)：工具页、状态、操作、预览和 URL 生命周期。
- [types.ts](./types.ts)：工具输入、Blob 结果和共享 Worker 协议的 payload 类型。
- [image.ts](./image.ts)：真实格式检测、PNG chunk / APNG 检测、尺寸读取、质量映射、节省计算及下载文件名。
- [processor.ts](./processor.ts)：ImageCompressionProcessor、Worker 生命周期和 JPEG/WebP Canvas fallback。
- [image-compress.worker.ts](./image-compress.worker.ts)：OffscreenCanvas 压缩及 PNG Worker 路径。
- [png/optimizer.ts](./png/optimizer.ts)：PNG 单线程 WASM 初始化及复用。
- [tools.ts](../../data/tools.ts)：正式注册、描述、关键词、localOnly 和 sitemap 标记。
- [nuxt.config.ts](../../../nuxt.config.ts)：Worker 输出为 ES module，使 Worker 内动态 import 可以拆包。
- [package.json](../../../package.json)、[pnpm-lock.yaml](../../../pnpm-lock.yaml)：锁定 `@jsquash/oxipng@2.3.0` 及其依赖。
- 本 README：交付说明。

## Supported formats

JPEG、JPG、WebP 和静态 PNG。结合 MIME 与实际字节识别，不依赖文件扩展名。
检测到 APNG 的 `acTL` 会明确拒绝；动画 WebP 同样拒绝，避免静默保留第一帧。

## JPEG / WebP pipeline

`File → WorkerClient → Worker → createImageBitmap → OffscreenCanvas → Blob`。
UI 质量范围 40–100，默认 82，映射至 0.40–1.00；保留输入格式和原尺寸。
在实际 Worker 内探测目标 encoder。不支持 Worker / OffscreenCanvas 时使用主线程 Canvas；不支持 WebP 编码时显示明确错误。

## PNG pipeline

`Original File bytes → transferable ArrayBuffer → Worker → lazy WASM optimizer → PNG Blob`。
使用 `@jsquash/oxipng@2.3.0` 自带的单线程 Rust/WASM codec，直接优化原 PNG 字节。
采用默认 level 2，`optimize_alpha = false`，保留透明像素下的 RGB；没有 PNG Canvas 重编码或 strip-all 选项。
结果再次检查 PNG signature、静态模式及尺寸。像素比较和浏览器解码测试尚未执行。

包代码采用 Apache-2.0；内置 Oxipng codec 采用 MIT。WASM 通过 Vite `?url` 打包为应用资源，不需要服务端二进制或跨源隔离 header。

## WASM loading

仅 PNG 分支动态 import `png/optimizer.ts`，随后初始化单线程 WASM。
初始化 Promise 在当前 Worker 内缓存，重新压缩可复用；失败会清空初始化缓存。
明确绕过 package 的自动多线程 wrapper，始终只有一个专用 Worker。
没有创建通用 WASM runtime、Worker pool 或 Image Engine。

## UI

桌面采用等宽的 `Input FilePicker → Transform Arrow → Output ImageLoader`，下方为轻量控制条、大小及节省指标、下载。
选择后左侧显示文件名、尺寸和原大小；JPEG/WebP 显示质量滑块，PNG 仅显示无损模式。
选图和拖动滑块不会自动压缩。调整设置后保留旧结果的真实质量标签，并提示重新压缩。
结果没有变小时显示 Already optimized，默认下载原图。
640–959px 收窄双列，639px 以下纵向排列并将箭头改为向下；遵循 reduced motion。

## ImagePreviewer

点击输出按钮传入一个 PreviewImage，因此现有组件不显示上一张/下一张。
页面下载按钮与 `#actions` 调用同一个 downloadImage handler。

## Cancellation

使用共享 AbortSignal、WorkerClient 和 Worker 协议。
取消时终止当前 Worker，能够中断同步 PNG WASM；保留原文件，回到可压缩状态。
generation 检查防止取消、替换或离开页面后迟到的结果更新 UI。
每次重新压缩都从原 File 开始。

## Resource cleanup

- 尺寸读取 / Canvas fallback 的临时 input URL 在完成、错误或取消后释放。
- output URL 在重新压缩、替换和卸载时 revoke，释放前先关闭 Previewer。
- 原生下载使用独立 URL，60 秒后释放；替换和卸载也会释放。
- Worker 的 ImageBitmap 在 finally 中 close，Canvas 尺寸清零；取消时 Worker termination 释放其上下文。
- WorkerClient.dispose 清理 Worker 及 transport / Abort listeners；图片读取与 fallback 清理自己的 listeners 和 timers。
- 替换图片或卸载终止 Worker，同时释放其中的 WASM 内存和 module cache。

## Local-only guarantee

处理代码没有用户文件 fetch、POST、FormData、API 或云上传路径。
唯一的外部资源加载是应用自身的 WASM / module assets；输入文件及结果均留在浏览器。
这是源码审阅结论；网络面板测试留待确认。

## Tests

按用户要求，本轮没有新增或运行单元测试、WASM 测试和浏览器 smoke test。

## Verification

仅完成源码与 git diff 审阅，清理了依赖安装产生的无关 lockfile 引用变化。
`typecheck`、`lint`、`build` 均未运行，等待用户确认后再做。

## Scope intentionally omitted

batch、PNG lossy、resize、crop、rotate、conversion、AVIF、HEIC、GIF/APNG 压缩、target file size、metadata preservation controls、ZIP 及服务端处理。
