# Webify MCP 公开工具扩展至 33 项

北京时间 **2026-12-27 21:48:41**，[Webify MCP](https://webify.tools/zh-cn/mcp#supported-tools) 已在正式环境增加 32 项工具，保留原有的压缩图片。英文、简中、繁中、日文、西班牙文各有 33 项。按站点分类，图片 14 项、文档 8 项、视频 6 项、文本 2 项，元数据、隐私和开发者工具各 1 项。

[公开接口](https://webify.tools/api/mcp) 仍提供两个只读方法。`webify_list_tools` 返回目录，`webify_get_execution_recipe` 返回单项操作步骤。工具页面继续在本地浏览器处理文件。后续工具仍需独立取得公开资格。

## 版本和范围

| 项目 | 记录 |
| --- | --- |
| Git | `release/mcp-33-20261227` · [66ec2d0](https://github.com/webszy/webify.tools/commit/66ec2d00eadc67284c623dbc60ffa1943aa411b1) · 基线 `633b118`，未推送 main |
| 远程 CI | [Webify CI 52116733788](https://github.com/webszy/webify.tools/actions/runs/52116733788) · Core 通过，Extended 失败 |
| 本机构建 | [build-info.json](https://webify.tools/build-info.json) 和 [Nuxt](https://webify.tools/_nuxt/builds/latest.json) 的 ID 均为 `b54d1beb-247c-4e45-b7ac-b005177d883f`，production，dirty=false，构建于 `2026-12-27T13:38:14.038Z` |
| 产物 | 冻结锁文件，pnpm 11.24.0。Wrangler 4.114.0 dry run 的 gzip 大小为 2415.39 KiB。1,119 个文件的 SHA-256 清单摘要为 `4b700101d1062700e29029112fd25e02c365e97c2095d54305e915fb365ace65` |
| Worker | webify-tools #66 · `0a99e527-a39f-4987-bf76-12de41a85068` · 100% |
| Deployment | `948ec740-1ac1-413a-8be7-dd3d0751cf41` · Cloudflare 时间 `2026-12-27T13:48:41.729016Z` |
| 前一版本 | #65 · `cf913437-492d-46a3-b8a4-f043ca37ccf4` · Deployment `13d7233e-868b-4411-b94c-d0ff3838443e` · 提交 `2391ee1` · 构建 `7228a524-b64d-40d0-9e94-c4e16e2baf4d` |

Codex 按用户指示从独立发布分支的干净检出构建。公开资格见 [Registry](../../app/agent/registry.ts)，五语列表、卡片、工具徽章和 LLMS 共用该范围。发布包含原有的本地适配、GET 接入说明和视频静音预览修复。工作区的日历、顶部导航、包管理器升级和待登记记录未随本次修改发布。

上传时显式保留 `NUXT_MCP_ENABLED:true`。切流前核对原有流量分配、11 个绑定、运行时、Git 提交、构建 ID 和上传文件摘要。D1 远程迁移列表只读检查无待执行项。未迁移生产数据库，未调整业务接口、域名或访问控制。

## 本地验收

- `pnpm lint`、`pnpm typecheck`、`node scripts/ci.mjs test`、`pnpm build`、Wrangler dry run 通过。独立测试 1,144 项、合成隐私格式检查 9 种。MCP 专项 138 项包含在独立测试集中。
- `pnpm test:mcp:worker`、`pnpm test:mcp:chain`、`pnpm test:mcp:multi` 通过。新增 32 项覆盖 98 次真实 Chrome 测试，其中 Agent Mode 66 次，普通页 32 次。验证下载 86 次，上传 0 次。已有压缩图片另验生成、下载和保留原件。
- 开发站点的 MCP 介绍页和徽章测试覆盖五种语言、1440 / 768 / 390 / 320px、78 次 SSR 与水合页面检查、6 次徽章导航。复用未改页面的同环境记录。全站 `node scripts/ci.mjs extended` 在 macOS 本地通过，含 215 个结果有效性场景、44 个工具的语言切换、880 组布局、离线与多浏览器用例。
- `pnpm check:seo` 通过 303 个页面语言组合和 512 个重定向。`pnpm check:geo` 通过 300 个渲染用例。`pnpm check:llms`、`pnpm test:llms` 和真实开发站点请求核对 295 个规范 URL、65 个索引链接及两份 LLMS。

## 首次失败与复查

- 视频静音替换文件时，预览尚未脱离旧地址就撤销了 Blob URL，首次多工具测试退出 1。现先暂停、移除来源并重新加载，再回收地址。新增同文件重选回归测试通过。
- 测试期间出现过本地 Worker 连接中断、取消操作时序和开发测试库缺表。修正测试请求调度，复用校验过的公共静态资源，按实际 Worker 请求同步取消。只在隔离的本地 D1 初始化测试表。保留每轮失败结果。

## Firefox 单独记录

[前一候选](https://github.com/webszy/webify.tools/actions/runs/52105898539) 的 Core 通过，Extended 在 Firefox 的嵌入 SVG 动画像素检查处退出 1。此工具不在 33 项中。同一测试图在 #65 和候选版本导出的 SVG 去除随机名字后逐字节相同。Firefox 151 开启系统级减少动态效果时可在本地复现，页面级媒体模拟无法让嵌入的 SVG 播放。

本次按用户确认的范围接受上述远程失败并发布。前一候选和实际发布提交间仅 [测试脚本](../../scripts/svg-animation.e2e.mjs) 的 Firefox 启动配置有变化。测试使用独立浏览器配置显式指定正常播放，再分别验证播放与减少动态效果。没有修改用户浏览器设置、SVG 导出代码或 CI 工作流。

本地负例 `ui.prefersReducedMotion=1` 时，11 次采样均为同一颜色，复现原始断言失败，退出码 1。设为 0 后，最终构建在 Firefox 151 的独立 SVG、HTML、嵌入图片及减少动态效果检查均通过，嵌入图片取得 8 种像素值。本次切流时新的远程 Core 已通过，Extended 正在排队。

## 切流后的远程复测

[发布提交的扩展测试](https://github.com/webszy/webify.tools/actions/runs/52116733788/job/161155694591) 于北京时间 22:22:32 结束。**Firefox 151 三组检查已通过**。此前失败的嵌入图片播放检查包含在内。

**远程 Extended 仍为失败**。在 880 组布局和 Firefox 通过后，WebKit 的同一个 SVG 动画像素检查未观察到颜色变化，`scripts/svg-animation.e2e.mjs:266` 退出 1。之后的 Firefox 和 WebKit 二维码用例未在远程执行。该 SVG 动画工具不在本次目录中，目录中的 SVG 优化是另一项工具。

本地完整矩阵的 WebKit 26.5 取得 11 种像素值，另外在 `CI=true` 下对同一生产构建单独复测，3 组检查全部通过。两个浏览器的二维码测试在本地各解码 8 张图。远程 WebKit 的具体原因尚未确认，需在对应运行环境检查动态效果偏好和实际采样值。未删除断言、变更 CI 工作流或重新发布。

## 生产验收

北京时间 22:23:38 再次核对，线上仍为 #66，部署 ID、构建版本和五种语言各自的 33 个工具 ID 均与发布清单一致。

- 五语介绍页各 33 项，分 7 类。名称、描述、分类计数、链接和只读接口一致。逐项核验 33 个英文工具的普通页与 Agent Mode，共 66 个 SSR 状态。普通页展示 MCP Ready，Agent Mode 隐藏徽章并检查 noindex、no-store 与 no-referrer。
- Chrome 159.0.8154.113 实测 16 次页面访问，检查 1440px、390px 下的清单、跳转和两种工具模式。未发现页面、控制台或水合错误。浏览器验收拦截统计和站外流量。
- SDK 协议 `2025-11-25` 验证五语清单和全部 165 份 Recipe（33 项 × 5 种语言）。协议 `2026-07-28` 另验发现、简中目录和 2 份 Recipe。五语 GET 说明、主脚本、两个离线 Worker、Sitemap、LLMS、统计只读访问和业务 API 关闭状态均已核验。生产验收只查询公开内容，未在生产执行用户文件任务。

如发现版本、公开范围或隔离错误，先核对生产仍指向本次部署，再按授权执行 `pnpm exec wrangler versions deploy cf913437-492d-46a3-b8a4-f043ca37ccf4@100% --yes`，随后复核部署 ID、构建和原有单工具目录。此次未触发回滚。
