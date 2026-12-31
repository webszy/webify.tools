# 音频剪辑本地验收

2026-12-30 在本地 main 工作区验证。Node 24.19.0、pnpm 12.31.0、Google Chrome 159.0.8154.113。未推送、部署或修改生产数据。

## 范围

- [工作区](../../app/pages/audio-trimmer.vue)和[处理器](../../app/processing/audio-trimmer/audio.worker.ts)支持一个本地 MP3、PCM WAV 或 AAC M4A。桌面端输入和输出各限 200 MiB，移动与粗指针触屏设备各限 100 MiB。长录音可截取短片段，超预算的 WAV 需缩短选区。
- 后台 Worker 通过 WORKERFS 按需读取，试听使用文件 URL。波形降采样后最多返回 4096 个峰值，编辑和导出无需等待波形。无音效的标准 44 字节头 PCM16 WAV 可直接拼接 Blob 切片。其他路径的编码结果仍占用内存，临近上限的完整转码可能受内存或 180 秒处理预算限制。
- [Recipe](audio-trimmer.recipe.json) 采用模式 D、Schema 10、DOM v1、Recipe 1.0.0。MCP 固定增益 100%、关闭淡入淡出、只交付 WAV。宿主在本机执行，远端查询只需要公开工具 ID 和语言。状态为 `locally_verified`，生产列表和直查仍排除此项。

## 复测命令

在启动或复用端口 3001 的开发服务后执行浏览器与发现入口检查。回环 Worker 使用构建配置中的正式 canonical，服务与数据库均为本机临时实例。

```sh
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:video-trimmer
pnpm test:geo
pnpm generate:mcp-cards --check
pnpm test:mcp
pnpm build
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/audio-trimmer.e2e.mjs http://localhost:3001
WEBIFY_TEST_CANONICAL=https://webify.tools pnpm test:mcp:multi --candidate audio-trimmer
# 候选验收通过后登记为 locally_verified 并重新构建
pnpm build
WEBIFY_TEST_CANONICAL=https://webify.tools pnpm test:mcp:worker
WEBIFY_TEST_CANONICAL=https://webify.tools pnpm test:mcp:multi audio-trimmer video-trimmer
pnpm check:seo
pnpm check:geo
pnpm check:llms
pnpm test:llms
```

## 证据与边界

| 检查 | 本地结果 |
| --- | --- |
| 静态与回归 | 最终命令退出码均为 0。单元 250、视频裁剪 11、MCP 139、结构化数据 4、llms 9 项通过。 |
| 宿主 | 候选记录 `.cache/e2e/multi-tool-beFsgk/results.json`。回环记录 `.cache/mcp-phase7/worker.json`、`.cache/e2e/multi-tool-v6CkPa/results.json`。两种选区操作分别独立解码并比对 96000 个采样。覆盖隔离、取消、改回参数、无效替换、普通页对照和共享视频时间轴。Agent 未发现上传、标记外传、统计或缓存写入。 |
| Chrome | `.cache/e2e/audio-trimmer-1vwJiW/report.json` 和同目录截图。五种语言各测 1440、768、390、320 px 的初始、错误和结果布局，检查语言切换、同文件重选、预览、缩放、重新导出、实际下载、首页筛选、分类与搜索。测试拦截普通页的可选统计脚本。 |
| 大文件 | 合成稀疏 WAV 精确达到两档上限，从第 1089 秒和第 543 秒开始各截取 2 秒，解码采样与原件一致，分别多 1 字节均拒绝。两档均未记录到 50 毫秒以上主线程长任务，最大帧间隔分别约 33.4 和 16.8 毫秒。另测 209714880 和 104856960 字节、320 kbps 的合成 MP3，均在文件末尾附近截出 3 秒并复核频率，见 `.cache/audio-review/mp3.log`。 |
| 发现入口 | SEO 313 项、重定向 526 项、Sitemap 305 条、GEO 310 项。实际请求两个 llms 文本，均为 200、UTF-8 且与生成件逐字节一致。见 `.cache/audio-review/seo.log`、`live.json`。 |

首次静态契约测试失败（退出码 1），改用独立的单选控件 ID。首次回环候选测试使用了错误的 canonical（退出码 1），显式传入构建站点后通过。首次多语言测试发现切换语言丢失结果（退出码 1），给页面设置稳定 key。首页入口测试过早点击 SSR 控件（退出码 1），改为等待客户端挂载。日志和退出码保留在 `.cache/audio-review/`。

移动端为桌面 Chrome 触屏模拟。未实测真机、系统级峰值内存、所有格式的整段大文件重编码或独立第三方 Agent。未运行远程 CI 和生产验收。

## 2026-12-31 正式页面复验

经授权发布页面后，在 [b53014a](https://github.com/webszy/webify.tools/commit/b53014a5bbc533ca9202e73cc9f7a1a8cee2235d) 的 [常规 CI](https://github.com/webszy/webify.tools/actions/runs/52975642599) 通过版本上复验。线上构建为 `4b6861d8-c93e-44d9-826a-e415b0f23f93`，Worker 为 `2f785b85-e7d3-4dc0-82c0-c323e4cd561f`。此时五语生产目录仍为 33 项。

- 在正式域名的 Agent 页面用本机 Chrome 执行 Schema 10 的操作步骤，复用 [音频验证器](../../scripts/mcp-poc/audio-recipe.mjs)和[暂存交付检查](../../scripts/mcp-poc/staged-download.mjs)。保留和删除 1 至 3 秒分别导出 2 秒 WAV，解码后各 96000 个采样与预期一致。改回参数、错误替换均无旧结果，取消时 Worker 关闭。未观察到文件上传或 Agent 统计请求。记录见 `.cache/audio-release/b53014a/smoke-215718.log`。
- 正式普通页面上的 200 MiB 桌面和 100 MiB 触屏模拟 WAV 均通过末段裁剪、独立解码、超出一字节拒绝和取消检查。首次测试误用仅限回环的 Chrome 代理选项，导航失败（退出码 1）。改用生产测试的 Chrome 配置，保留请求限制并拦截统计后通过（退出码 0）。记录见 `.cache/e2e/audio-trimmer-rFl81Z/report.json`。
- 据此将该工具标为 `production_verified`。公开后需再核对五语目录、直查、徽章和正式返回的 Recipe，页面复验不替代这一步。
- 首轮线上检查在浏览器用例通过后，将已上线的 33 项 LLMS 与工作区准备发布的 34 项 LLMS 对比，版本不一致（退出码 1）。改为对照实际发布包，校验其与提交的摘要一致后，两份线上 LLMS、305 个站点地图 URL 组成的清单中新增的 10 个地址、五语分类、工具和 12 月 31 日更新日志通过（退出码 0）。见 `.cache/audio-release/b53014a/live-discovery.log`。
