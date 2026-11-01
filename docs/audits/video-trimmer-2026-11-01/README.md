# Video Trimmer v0.1 开发与验收记录

日期：2026-11-01。工具路径为 `/video-trimmer`，沿用现有语言路由，英文为 `/en/video-trimmer`。注册为 Video Tools / Ready / localOnly / indexable。本次仅修改本地代码，未部署。

## 1. 静态 review 与实现

遵循 `docs/TOOL_PAGE_COMPONENT_SPEC.md` 的 Media Pattern，复用页面标题、FilePicker、VideoSourcePreview、Nuxt UI Button、ToolsFacts 和既有主题变量。入口最大 960px，水平居中；未新增 Media Layout，也未修改其他工具的处理逻辑或全局导航。

- 时间状态统一为整数毫秒。自由范围、固定范围、保留片段、预计时长与快速预览共用范围计算。
- 支持独立拖动两个控制柄、拖动整个窗口、触摸与键盘调整。两端控制柄错开排列，并提供整行移动控件，方便在窄选区及手机上操作。
- 固定时长提供 5/10/15/30/60 秒与毫秒自定义输入。起止时间双向调整；窗口在边界处保持长度，过长预设禁用；切回自由范围保留选区。
- Remove 自动切换 Precise，禁用 Fast；删除开头或结尾只处理剩余一段；拒绝删除整段视频。修改参数后提示旧结果失效，禁止下载与当前设置不符的结果。
- 复用现有官方单线程 FFmpeg Worker 与同源 WASM。只在选择视频后加载；同一页面会话复用引擎，取消、重置与卸载会终止任务，迟到回调不能覆盖新任务。
- 输入与输出均经 FFprobe 检查，并实际检查浏览器解码。输出还会完整解码校验，不以文件扩展名或生成了非空文件作为成功依据。
- 处理阶段使用不确定进度；裁剪前后时长不同，FFmpeg 原生百分比不能作为准确完成比例。

本次 review 中修复的问题：

1. 带 B 帧的 MP4 在输出端定位时会丢失负解码时间戳的起始关键帧。Fast 改为输入端定位，先有界探测安全关键帧，并记录实际输出时长与来源范围。
2. 固定版本的 WASM Core 会保留部分选项状态。避免使用会污染后续 FFprobe 调用的 `show_packets`，并显式控制输出时间戳，防止 WebM 导出产生前导空白。
3. 低帧率视频使用 A/V 联合 concat 时会因画面时长取整补出静音。改为分别拼接音频和视频，Precise 对低帧率来源重复帧至至少 30 fps；保留音频原有的有意延迟。
4. 无效自定义时长在修改起点或操作模式后仍保持错误状态，不能误恢复导出。
5. Precise 正确处理旋转 MP4 的实际输出宽高；Fast 保留原方向信息。输出校验会拒绝前导时间戳间隙。

静态检查通过：

| 命令 | 结果 | 证据 |
| --- | --- | --- |
| `pnpm lint` | 通过 | `lint.log` |
| `pnpm typecheck` | 通过 | `typecheck.log` |
| `pnpm build` | 通过，Cloudflare 构建完成 | `build.log` |
| `pnpm test:video-trimmer` | 8/8 | `unit.log` |
| `pnpm test:unit` | 207/207，含语言 catalog 与 sitemap 单元测试 | `catalog-unit.log` |
| `pnpm test:video-mute` | 22/22 | `mute-unit.log` |
| `pnpm test:video-loudness` | 14/14 | `loudness-unit.log` |
| `pnpm test:video` | 11/11 | `frame-unit.log` |
| `pnpm test:components` | 22/22 | `component-unit.log` |
| `pnpm test:geo` | 4/4 | `geo-unit.log` |

## 2. 安全 review

- 文件头检查区分 MP4/WebM，不信任扩展名或 MIME。FFprobe 检查实际容器、编码、轨道、尺寸、帧率与时长；浏览器进一步检查真实解码。
- 处理参数来自枚举、范围约束后的整数毫秒与已验证轨道索引。原始输入字符串与文件名不会进入 FFmpeg 参数。
- 虚拟文件使用固定名称，并在成功、失败和取消路径清理。媒体协议白名单仅为 `file,pipe`，不允许输入引用远程媒体。
- 下载名称清理路径、控制字符与危险字符，限制长度并使用实际容器扩展名。文件名与元数据使用 Vue 文本绑定，不渲染 HTML。
- 没有新增 API、远程处理、日志、持久化或 analytics 调用；输入文件及结果仅在浏览器内存中。
- 复用依赖，没有新增依赖或修改锁文件。继续使用 `@ffmpeg/ffmpeg@0.12.15`、`@ffmpeg/core@0.12.10`、`@ffmpeg/util@0.12.2`，自托管资源和现有许可证说明不变。

Chrome 测试检查了请求 URL 与请求体不含合成文件名、内容标记或媒体元数据，未发现文件相关网络请求或非 GET 请求。现有 Google Tag Manager 脚本在测试中被替换为空响应，未验证其线上服务行为；源码审查确认本工具没有向 analytics 传入文件数据。Blob 解码在释放时及静态工具统计 GET 在离开路由时出现的 `ERR_ABORTED` 已逐项核对为预期取消，未发现其他失败请求。见 `verification.json` 及各 Chrome JSON 原始记录。

## 3. dev 环境 Google Chrome 自动化

环境：Nuxt dev `http://localhost:3001`，真实 Google Chrome 可执行程序，通过 Playwright 启动。原生 FFmpeg 仅用于生成合成输入、独立检查下载文件；产品处理全部在 Chrome 的 FFmpeg.wasm 中完成。

复现命令：

```sh
pnpm dev
node scripts/video-trimmer.e2e.mjs http://localhost:3001 docs/audits/video-trimmer-2026-11-01 --focused
node scripts/video-trimmer.e2e.mjs http://localhost:3001 docs/audits/video-trimmer-2026-11-01 --locales-only
node scripts/video-trimmer.e2e.mjs http://localhost:3001 docs/audits/video-trimmer-2026-11-01 --stability-only
```

| 核心组合 | 独立下载验证 |
| --- | --- |
| Free + Keep | 3.5 秒输出，画面、音频、播放与时间戳通过 |
| Free + Remove | 删除中间部分，6 秒单文件输出通过 |
| Fixed + Keep | 5 秒锁定窗口输出通过 |
| Fixed + Remove | 删除 5 秒窗口，7 秒单文件输出通过 |

`chrome-focused.json` 记录 23 次下载验证，`chrome-stability.json` 再记录 1 次真实运行中取消后的恢复导出。`downloads/` 保留 24 个合成输出样本；逐一检查视频可播放、实际时长、轨道和单调解码时间戳，并按适用情况检查画面颜色、音调、音频连续性和原有音频延迟。测试包含：

- H.264/AAC MP4、VP8/Opus WebM、VP9/Opus WebM、MP3 音轨、Vorbis 音轨、无音轨视频及旋转 MP4。
- MP4/WebM Fast 与 Precise，删除开头/中间/结尾，整段删除禁用。
- 0.5 秒、333 毫秒自定义窗口、1 fps 来源的 0.3 秒裁剪，以及低帧率删除切点无新增静音。
- 固定窗口靠近结束边界、输入起点与终点联动、过长预设、自由/固定切换和非法时间输入。
- 点击选取、原生拖放、替换、同文件重选、空文件、伪造 MP4、损坏视频、不支持的编码、失败恢复。
- Keep 预览自动停止、Remove 预览跳过删除范围、结果播放器播放真实输出。
- 鼠标、Chrome 原生触摸事件、键盘 100 ms 与 Shift + 方向键 1 秒调整。
- 引擎加载失败与重试、处理中禁止冲突设置、真实 720p WASM 正在执行时取消、取消后恢复。
- 重复处理复用引擎，重置后测试追踪的 Worker 与 Object URL 数量归零。

`chrome-locales.json` 覆盖 5 种语言 × 4 种宽度（1440/768/390/320）× 5 种状态（入口/就绪/处理/完成/失败）共 100 个布局检查：无横向溢出，控件可操作，长文件名截断，文案换行正常。验证了语言切换保留工具路由，以及首页、分类页和命令搜索的发现入口。处理中布局通过测试夹具暂停真实 Worker 消息以稳定采集，释放后执行真实处理；真实执行中的取消由独立稳定性用例覆盖。

关键截图示例：`en-entry-1440.png`、`en-ready-390.png`、`en-completed-320.png`、`ja-completed-320.png`、`zh-tw-error-320.png`。控制台错误与页面异常均为零。

## 4. 多语言检查

以 `app/config/locales.ts` 为准覆盖 `en`、`zh-cn`、`zh-tw`、`ja`、`es`。名称、SEO、H1、说明、表单、控件、校验、阶段、取消、结果、下载、限制、无障碍标签和七条 FAQ 均为独立翻译。catalog 测试检查 key 和插值一致性，Chrome 验证实际页面及各状态，没有原始 key、未替换插值或意外英文回退。

## 5. SEO / GEO / Sitemap / llms

主要意图为在线裁剪视频。英文 Title、Description、H1 与任务要求一致；五种语言独立维护 SEO。既有 `usePageSeo` 产出 canonical、hreflang、OG/Twitter 和 JSON-LD，没有新建 SEO 基础设施。

以下命令按顺序通过：

```sh
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/video-trimmer-2026-11-01/seo.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/video-trimmer-2026-11-01/geo.json
pnpm check:llms
pnpm test:llms
node scripts/video-trimmer-discovery.mjs
```

- SEO：195/195 页面与语言组合、344/344 重定向、14/14 无效路由通过；Sitemap 的 190 个 URL 对照真实 canonical、robots 与 hreflang 通过。
- GEO：190/190 SSR 页面组合和 130 个可用工具事实块通过。
- llms：8/8 测试通过；文件由既有生成器更新，未手工编辑生成内容。完整清单与 Sitemap 的 190 个路径一致。
- 实际请求 `/sitemap.xml`、`/robots.txt`、`/llms.txt`、`/llms-full.txt` 均返回 200；XML 有效，robots 的 Sitemap 地址正确，llms 为 UTF-8 文本且与源文件逐字节一致。
- 最终构建后 `.output/public/llms.txt` 与 `.output/public/llms-full.txt` 均和 `public/` 源文件逐字节一致。
- 本地 canonical 按项目配置使用 `http://localhost:3000`；生成的正式 llms URL 使用既有生产配置 `https://webify.tools`。审计显式传入这两个不同地址，没有修改部署配置。

## 文件变更

新增：

- `app/pages/video-trimmer.vue`
- `app/components/video/VideoTrimTimeline.vue`
- `app/composables/useVideoTrimmer.ts`
- `app/processing/video-trimmer/{range,types,commands,processor,trimmer.test}.ts`
- `app/i18n/video-trimmer.ts`
- `scripts/video-trimmer.e2e.mjs`
- `scripts/video-trimmer-diagnostics.mjs`
- `scripts/video-trimmer-discovery.mjs`
- 本目录中的验收记录、截图和合成下载样本。

修改：

- `app/components/video/VideoSourcePreview.vue`：最小扩展可选的静音与标签参数，暴露播放器引用；保留原有默认值和 URL 所有权。
- `app/data/tools.ts`：注册工具，发现入口与 Sitemap 自动同步。
- `app/i18n/{en,zh-cn,zh-tw,ja,es}.ts`：接入各语言文案。
- `package.json`：增加裁剪单元测试和 Chrome 验收命令，无依赖变化。
- `scripts/check-seo.mjs`：使用此工具独立的 H1 文案。
- `scripts/lib/llms.mjs`：复用既有文案输出功能说明与 FAQ。
- `public/llms.txt`、`public/llms-full.txt`：通过生成流程更新。

## 实际能力与剩余限制

- 已实测输入：H.264 MP4、VP8/VP9 WebM；AAC、MP3、Opus、Vorbis 音轨和无音轨来源。
- Fast：复制第一路视频及主音轨，保留输入容器、编码与画质，关键帧和数据包边界可能带入额外内容；不保证帧级或毫秒精度，仅适用于 Keep。
- Precise：使用已检查可用的 `libx264` / `aac` 导出 MP4，WebM 输入也输出 MP4。较慢，会重新编码；低帧率来源重复帧至至少 30 fps。仅保留第一路视频及默认或第一条音轨；不保留额外轨道、字幕和章节。
- 预览跳转受 HTML5 Video seek 精度限制，最终输出仍受视频帧、音频采样与编码边界限制。50/100 MiB 是防止过量分配的产品安全上限，不是成功处理承诺。
- 未解决的已知功能缺陷：无。本机 Chrome 和触摸模拟已验证；没有在实体 iOS/Android、Safari 或 Firefox 上实测，也未承诺任意编码和接近安全上限的大文件均能成功。
