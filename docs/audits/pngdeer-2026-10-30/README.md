# pngdeer Chrome 功能审查 — 2026-10-30

开发地址：`http://localhost:3001/en/image-tools/compress-image-with-pngdeer`。
使用真实 Google Chrome 156.0.8078.74，通过 `playwright-core` 显式指定
`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`，以 headless 模式执行。

## 1. 静态检查与修复

- 现有页面已从根目录移动到分类目录，但注册表仍指向旧地址，实际请求旧地址为 404、新地址为 200。
  已同步 `app/data/tools.ts` 的 pngdeer 地址。工作区中已有的两个视频音量页面迁移也存在同样问题，
  导致全站 SEO/llms 检查中断；仅同步其注册表地址及 `scripts/video-loudness.e2e.mjs` 中的硬编码测试路径。
  本次没有重新验证视频压缩/音量功能。
- `app/processing/pngdeer/jpeg.ts`、`pngdeer.worker.ts`：修复 JPEG 真正变小时丢失 EXIF 方向的问题。
  复用现有 exifr，只在压缩输出中写入必要的方向标签，不复制 GPS、缩略图等其他 EXIF。
  `app/pages/image-tools/compress-image-with-pngdeer.vue` 同时按原生解码后的显示方向呈现尺寸。
- `app/processing/pngdeer/validation.ts`：检查 JPEG SOF 精度、组件数与段长，选择时明确拒绝引擎不支持的 CMYK/非 8 位 JPEG。
  APNG 新增画布内帧矩形、序号、帧数据、控制块顺序、dispose/blend 操作检查。
  `validation.test.ts` 和 `jpeg.test.ts` 覆盖对应边界与全部八种 EXIF 方向。
- 页面局部样式修复 320px 下按钮文案被拆开的情况；预览下载改用已有图标按钮样式，避免文字挤到关闭按钮。
  复用 `TransformToolPage`、`TransformToolLayout`、`FilePicker`、`ImageLoader` 和 `ImagePreviewer`；未修改共享组件。
  页面最大宽度为 960px、居中；入口保留规范明确允许的既有 Transform 双 pane 布局。

验证：`pnpm lint`、`pnpm typecheck`、`pnpm build` 均通过。
`pnpm test:unit` 为 207/207；pngdeer 校验、JPEG 方向、catalog 及真实 WASM 测试为 16/16。
见本地执行日志 `lint.log`、`typecheck.log`、`build.log`、`unit-suite.log`、`unit.log`。
`*.log` 按仓库忽略规则不进入版本控制；结构化审计结果、下载样本及截图随代码保存。

## 2. 安全与资源

没有新增依赖或变更锁文件。输入依据真实字节和解析结果检查，不以扩展名作为格式保证。
最大 10 MiB、400 万总像素、单边 8192px；APNG 累计帧预算及帧矩形在像素解码前检查。
文件名以 Vue 文本渲染；压缩在本地专用 Worker 完成，无文件 API、持久化或内容日志。
取消、替换、离页均通过 Chrome 断言 Worker 终止和 Object URL 释放；晚到结果不会重新显示。

自动化记录了请求方法和请求体，未发现测试文件名外传。只出现预期站点资源、工具打开计数和访问量读取。
Google Analytics 的脚本请求在测试中被拦截并返回空脚本；站点 analytics 代码另行静态检查，只发送页面路径、标题等页面信息。
因此本报告不声称验证了第三方脚本执行后的全部网络行为。

## 3. Chrome 功能与布局

`chrome-results.json` 和 `chrome.log`：35 项功能场景、100 组布局/状态组合通过，页面异常为 0，非预期失败请求为 0。

- PNG 压缩、下载 CRC/尺寸/MIME 与预览字节一致；未变小时保留原始字节和文件名。
- 基线、渐进式及灰度 JPEG 实际变小且可解码；旋转 JPEG 方向与显示尺寸正确。
- APNG 下载仍为动画：逐帧原生解码校验三帧时长、透明区域、样本颜色及循环次数。
- 原生文件选择、粘贴、多文件拖放拒绝、替换、同文件重选、损坏/伪装文件、无效 JPEG 段，
  超字节/像素/边长/APNG 帧预算，以及 GIF/WebP/HEIC 拒绝。
- 模拟引擎初始化失败并恢复重试；处理中取消、替换；离页资源释放。
- 原图和结果预览、Escape、焦点恢复；五种语言的弹窗内实际下载与主流程输出一致。
- `en`、`zh-cn`、`zh-tw`、`ja`、`es`；1440/768/390/320px；
  初始、无效文件、CMYK 提示、处理中、成功五种状态；长文件名、控件边界、页面溢出和 960px 容器约束。
- 五种语言切换保持工具路径；首页 All/Image 分类、分类页及 command search 均到达新 canonical 路由。
- 工具采用自动画质，没有可调整的质量或输出格式参数。

以下仅代表合成测试样本，不是通用压缩率承诺：

| 样本 | 输入字节 | 下载字节 |
| --- | ---: | ---: |
| PNG RGBA | 81,727 | 6,396 |
| JPEG RGB | 51,741 | 23,137 |
| 渐进式 JPEG | 49,633 | 23,137 |
| 灰度 JPEG | 12,781 | 5,061 |
| EXIF 旋转 JPEG | 51,777 | 23,173 |
| 3 帧 APNG | 37,264 | 2,334 |

详细数值见 `compression-samples.json`；下载文件保留在同目录。
截图：`01-en-entry-1440.png`、`02-en-png-success-1440.png`、
`03-{locale}-success-{320|768}.png`、`04-{locale}-preview-320.png`。

## 4. 翻译

以 `app/config/locales.ts` 的五种支持语言为准，catalog key/占位符测试通过。
`app/i18n/pngdeer.ts` 修复英文冠词、西班牙文阴阳性/介词、中文及日文多余空格；
新增的 JPEG 限制与错误提示同步到五种语言。Chrome 验证了实际状态文案、长文案换行、按钮及预览。

## 5. SEO、GEO 与发现文件

- `pnpm check:seo`：180/180 页面/语言组合、323/323 重定向、175 条 Sitemap URL、14/14 无效路由通过。
- `pnpm check:geo`：175/175 渲染页面、115 个 ready 工具事实块通过；使用正式生成流程同步 llms 文件。
- `pnpm check:llms`、`pnpm test:llms`：新鲜度校验及 8/8 测试通过。
- `delivery.json`：实际请求 `/sitemap.xml`、`/robots.txt`、`/llms.txt`、`/llms-full.txt` 均为 200。
  XML 有效，175 条 URL 无重复，pngdeer 五种语言地址与 canonical 一致。
  两个 llms 文件为 UTF-8 文本，响应内容与生成文件逐字节一致。robots 的 Sitemap 地址正确。
- `public/llms.txt` 和 `public/llms-full.txt` 仅由生成器更新；diff 为迁移后的 URL、翻译及 CMYK 限制。

## 复现命令

先启动 `pnpm dev`，保持 3001 端口运行，然后执行：

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test:unit
node --experimental-transform-types --import ./scripts/alias-register.mjs --test app/processing/pngdeer/*.test.ts app/i18n/catalog.test.ts scripts/pngdeer-wasm.test.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/pngdeer.e2e.mjs http://localhost:3001 docs/audits/pngdeer-2026-10-30
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/pngdeer-2026-10-30/seo.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/pngdeer-2026-10-30/geo.json
pnpm check:llms
pnpm test:llms
```

Chrome 脚本依赖仓库已有 Playwright/fast-png、已安装的 Chrome、ffmpeg 和 macOS Swift/ImageIO；
`scripts/fixtures/pngdeer-jpegs.swift` 本地生成真实 JPEG 变体，无须下载样本。
构建与 Chrome 回归应先后执行，避免构建刷新 Nuxt 生成文件时打断 dev 页面。

## 环境限制与未覆盖项

本地 `/api/tool-stats` 因访问计数数据库不可用返回 503，控制台记录了对应资源错误；
这是未通过的环境依赖项，没有伪造计数或拦截该接口。图片压缩全部在本地运行，不受影响。
剩余待办是在配置好本地统计数据库后复查该接口。

本次验证目标为 dev Chrome；生产 Worker 预览、真实移动设备及低内存设备测试未执行。
`pnpm build` 只证明生产打包通过。未部署、推送或提交。
