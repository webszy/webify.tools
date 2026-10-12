# Webify.tools — GEO & Trust Audit（Phase 2B）

审计日期：2026 年 10 月 12 日（Asia/Shanghai）。线上基线为 https://webify.tools；修复验证使用本地 Cloudflare Worker 构建预览。**本轮没有部署生产环境。**

开始时工作区已有首页、工具卡片和翻译修改，执行期间也有其他页面与 Technical SEO 的修改。本报告只归属本轮明确实施的结构化数据、工具事实和 Trust 修正；没有撤销其他工作。现有的 Canonical URL helper、i18n、工具 registry、内容卡片与页面 Pattern 均继续使用。

## A. GEO & Trust 审计

| 检查项 | 原始状态 | 修改情况 | 验证结果 |
| --- | --- | --- | --- |
| WebSite JSON-LD | 仓库及线上首页均没有 JSON-LD | 首页输出一个 WebSite；name 取 siteConfig 的 Webify，描述取现有翻译，稳定 @id 为站点根 URL 的 #website，语言覆盖现有五种语言；不添加 SearchAction | 五种语言的实际首页 HTML 通过；客户端回到首页只保留 WebSite |
| WebApplication JSON-LD | 正式工具页没有对应软件实体 | 11 个 ready 工具复用 registry 的状态、分类、URL 和 i18n 名称、描述；URL 复用现有 canonical helper，语言与页面相同。未确认的价格、评分、评论、平台、发布日期等不输出 | 55 个正式工具/语言组合全部通过；六个 coming 工具不生成 WebApplication，仍为 noindex |
| BreadcrumbList | 页面已有导航层级，但没有 JSON-LD | 在真实面包屑所在组件或页面注册数据。Transform 页面沿用“分类 → 工具”；其他工具沿用“首页 → 分类 → 工具”；分类和内容页沿用已有两级导航 | 自动检查逐项比较实际 HTML 中的导航名称、顺序与语言 URL；每页最多一个 BreadcrumbList，没有新增虚构分类 |
| AI 搜索爬虫访问 | 仓库与线上 robots 为 User-agent: * / Allow: /；正式工具为 index, follow | 已正确，不修改 robots 或训练爬虫策略，不放宽安全规则 | 线上以 OAI-SearchBot User-Agent 请求图片工具返回 200。本地 140 个 GEO 请求也返回 200。真实机器人 IP 和 Cloudflare 控制台规则仍待确认 |
| 工具内容可读性 | 名称与短描述已 SSR 输出；输入、输出、操作、限制的说明不完整，部分只在选文件后出现 | 增加一个共享 Facts 组件，复用现有工具翻译，说明输入、输出、操作、处理方式和限制；在 11 个正式工具界面后显示。coming 文案明确标记计划状态 | 55 份说明在选择文件之前即可从普通 HTML 读取；没有新增工具、公开路由或 SEO 落地页 |
| About | 产品定位、Walter、X、Email 和其他项目链接已有配置支持 | 原内容和设计保留，只增加 WebPage 和对应 BreadcrumbList；siteConfig 仅补充明确的品牌名称 | 页面正常；Email、X、两个项目链接继续使用原配置；未添加公司、团队或新身份信息 |
| Privacy | 本地处理、存储和可选服务已有较完整说明；“未公布支持邮箱”与 Email 入口矛盾；“目前不发送分析”遗漏线上 Cloudflare beacon；WebP 元数据说明过宽 | 五种语言修正邮箱事实、明确 WebP 仅检查 EXIF，披露浏览器实际加载的 Cloudflare 统计 beacon 和响应头中的 NEL；区分应用 GA 与托管层统计 | 五种语言 HTML 与翻译测试通过；17 个原有章节和 ContentPageCard 保留。线上第三方 payload、设置和保留期限没有宣称验证完成 |
| Terms | 原条款总体与产品一致；“许多工具本地处理”和 coming 状态表述可以更准确；缺少离线条件 | 五种语言限定到“当前可用的文件工具”，明确 coming 页面尚不能处理文件，增加加载页面/未缓存依赖需要联网和离线使用不保证的说明 | 五种语言通过；原有 15 个章节保留，没有新增法律适用地、付款或商业服务承诺 |

llms.txt：仓库未发现，线上返回 404；按要求没有创建。

## B. 事实一致性检查

| 声明 | 判定 | 依据与边界 |
| --- | --- | --- |
| Local Processing | **Confirmed**（当前 11 个正式工具） | 图片通过本地 File/Blob、canvas 和 Worker 处理；视频通过本地 Object URL、HTMLVideoElement 和 canvas 编码；PDF 通过 arrayBuffer、pdf-lib 和本地 Worker。浏览器完成 PNG 优化、PDF 合并及 WebM 取帧。这个结论不覆盖未来工具 |
| No File Uploads | **Partially Confirmed** | 文件工具没有上传请求、远程转换 API、FormData、sendBeacon 或文件数据分析事件。处理器的 postMessage 是本地 Worker 通信。PNG/PDF 的下载结果已验证，Worker 请求日志在代表性流程中只出现页面和资源 GET。当前浏览器接口未完整检查所有请求体与第三方 payload，因此线上全网络验证仍待人工完成 |
| No Tracking | **Incorrect**（无任何统计/跟踪的绝对声明） | 线上 public runtime 的 GA ID 为空，Clerk 和付款均关闭；但浏览器实际观测到 static.cloudflareinsights.com 的 beacon 资源。Cloudflare 响应头还包含 NEL/Report-To；站点有语言 Cookie 和最近工具 localStorage。没有把页面资源请求等同文件上传 |
| Offline Support | **Incorrect**（全站/所有工具保证离线可用的声明） | 有 site.webmanifest 和图标，但没有 Service Worker 注册、缓存策略或离线导航实现。处理库、Worker、WASM 会按需加载；首次打开页面及尚未缓存的资源需要网络。已加载页面是否能继续处理，要按浏览器/缓存状态实测，不能用“本地处理”推导全站离线保证 |
| Open Source | **Unable to Verify**（整个网站） | 仓库没有 LICENSE/COPYING，package.json 的 private 为 true；该字段也不能单独证明仓库私有。origin 对应的 GitHub API 在匿名请求下返回 404，因此无法验证公开源码及授权。第三方开源依赖与整个网站的开源授权是不同事实；保留条款对二者的区分 |

主要代码依据：

- 图片：[ImageCompressionProcessor](../app/processing/image-compression/processor.ts)、[image.ts](../app/processing/image-compression/image.ts)、[ImageTransformProcessor](../app/processing/image-transform/processor.ts)、[本地 PNG WASM 加载](../app/processing/image-compression/png/optimizer.ts)。PNG 优化不等于元数据移除；无体积收益时原图可保持不变。
- 视频：[openVideo](../app/processing/video-frame-extractor/video.ts)、[VideoFrameExtractorProcessor](../app/processing/video-frame-extractor/processor.ts)、[MAX_FRAMES = 100](../app/processing/video-frame-extractor/timestamps.ts)。仅支持当前浏览器能解码的容器/编解码器，不承诺精确定位到单帧。
- PDF：[本地读取及拒绝加密 PDF](../app/processing/pdf/info.ts)、[合并 Worker 入口](../app/processing/merge-pdf/processor.ts)、[合并实现](../app/processing/merge-pdf/merge.ts)、[拆分实现](../app/processing/split-pdf/split.ts)、[不允许重叠的范围](../app/processing/split-pdf/ranges.ts)。没有把页面复制工具描述成元数据清理或文档级功能保真工具。
- 元数据：[EXIF reader](../app/processing/exif-viewer/reader.ts) 的 WebP 路径仅提取 EXIF；[Remove Metadata](../app/processing/image-transform/metadata.ts) 可保留色彩配置和显示方向，未承诺清除所有隐藏内容。
- 统计与存储：[GA 条件加载及字段](../app/plugins/analytics.client.ts)、[语言 Cookie](../app/utils/locale-cookie.ts)、[最多六条工具路径的 localStorage](../app/composables/useRecentTools.ts)、[可选 Clerk/付款配置](../nuxt.config.ts)、[Cloudflare observability 与约 1% traces 配置](../wrangler.jsonc)。没有新增分析、广告或错误监控 SDK。
- 联系与法律事实：[siteConfig](../app/config/siteConfig.ts)、[legalIdentity 与固定政策日期](../app/config/legal.ts)。日期原本就是 2026-10-12，和本次修订日相同，因此保留；不改成构建时间或虚构软件发布日期。

## C. 本轮实际修改文件

| 文件 | 本轮修改原因 |
| --- | --- |
| app/utils/structured-data.ts（新增） | 从 registry、siteConfig、i18n、现有 URL helper 生成结构化数据；安全序列化 JSON-LD，避免翻译文本闭合 script |
| app/composables/useStructuredData.ts（新增） | 通过现有 useHead 输出响应式页面实体和面包屑，使用稳定 key 避免重复 |
| app/composables/usePageSeo.ts | 只增加结构化数据调用；本轮没有改 Canonical、Hreflang、Open Graph 或 Robots 逻辑 |
| app/config/siteConfig.ts | 增加已确认的品牌名称 Webify；现有联系方式、开发者与项目配置保留 |
| app/data/tools.ts | 给已核实本地处理的视频取帧工具补齐 localOnly；不改注册系统或上线状态 |
| app/components/tools/Facts.vue（新增） | 五种语言共用的语义化说明区，ready 工具才显示；最大宽度 960px，移动端单列 |
| app/components/tools/TransformToolPage.vue、app/components/tools/CategoryPage.vue、app/components/LegalPage.vue | 从各自真实导航的名称、路径与顺序生成 BreadcrumbList；保留现有导航与卡片样式 |
| app/pages/about.vue | 为已有首页 → About 导航注册面包屑；正文、外链和设计保留 |
| app/pages/image-tools/compress-image.vue | 加入 Facts 和与原两级导航一致的面包屑；复用同一个 localePath |
| app/pages/image-tools/convert-image.vue、resize-image.vue、heic-to-jpg.vue、png-optimizer.vue | 各接入对应工具 Facts，继续使用现有 Transform Pattern |
| app/pages/privacy-tools/remove-metadata.vue | 接入对应工具 Facts，明确保留方向/色彩配置等边界 |
| app/pages/privacy-tools/screenshot-redactor.vue | 加入 Facts 和与原三级导航一致的面包屑，提醒模糊/像素化的限制 |
| app/pages/metadata-tools/exif-viewer.vue | 加入 Facts 和真实三级面包屑，明确只读检查及 WebP 限制 |
| app/pages/video-tools/video-frame-extractor.vue | 加入 Facts 和真实三级面包屑，明确编码兼容性、JPEG/ZIP 输出、100 帧上限 |
| app/pages/document-tools/merge-pdf.vue、split-pdf.vue | 加入 Facts 和真实三级面包屑，明确 PDF 输入、输出、加密限制、范围规则 |
| app/i18n/en.ts、zh-cn.ts、zh-tw.ts、ja.ts、es.ts | 同步工具事实、共享标签、coming 状态及已确认的 Privacy/Terms 修正；ToolCopy 最小扩展可选 facts |
| app/utils/structured-data.test.ts（新增） | 验证所有语言/上线状态、无虚构字段、面包屑顺序和 script 逃逸防护 |
| scripts/check-geo.mjs（新增） | 验证普通 SSR HTML，而非只检查 Vue 源码；覆盖 140 个组合，逐项比较导航与 JSON-LD |
| scripts/exif-viewer.test.mjs | 现有页面状态测试的隔离环境增加新的 SEO composable stub；不改处理测试行为 |
| package.json | 新增 test:geo 和 check:geo 两个命令；没有新增依赖 |
| 本报告与 docs/audits/phase-2b/ | 保存审计结论、实际 HTML 检查结果、验证摘要与页面截图 |

已核对本轮开始时的快照：app/processing 中的文件、server/routes/robots.txt.ts、nuxt.config.ts、wrangler.jsonc 均未被本轮修改。没有开发离线功能、重新搭建 SEO、修改 Dock、发送反馈邮件或部署生产环境。

## D. 验证结果

| 验证 | 结果 |
| --- | --- |
| Typecheck / Lint / Build | 均通过；构建使用现有 Nuxt → Cloudflare module 产物 |
| 自动化测试 | 292 项通过：unit 179、GEO 4、video 11、images 15、components 21、metadata 16、redactor 20、PDF 26 |
| JSON-LD 与 GEO 实际 HTML | 140/140 页面语言组合通过，55/55 ready 工具事实区通过；JSON.parse 合法，实体无重复，字段与本地化正文一致，coming 不声明可用软件 |
| 现有 Technical SEO 回归 | 145/145 页面语言组合、238/238 重定向、110 个 sitemap URL、14/14 无效路由 404 通过；此命令同时覆盖工作区现有的其他页面 |
| 五语言 | en、zh-cn、zh-tw、ja、es 的键和占位符一致；新增事实均有对应本地化，不把英文文案作为译文 |
| 图片浏览器流程 | 本地 PNG 从 229,111 字节优化到 214,404 字节，导出保持 512 × 512；下载文件已检查 |
| PDF 浏览器流程 | 两份合成 PDF（2 页 + 1 页）合并并下载，重新读取导出文件确认为 3 页 |
| 视频浏览器流程 | 合成 2 秒、320 × 240 的 WebM 生成 10 张 JPEG 帧；第一张下载文件名为 frame-001-00m00s000.jpg。未另外检查单帧下载后的文件字节 |
| 页面回归 | 浏览器检查首页、About、Privacy、Terms、图片/PDF/视频工具及中文 Image Converter；内容页仍各有一个 ContentPageCard，Privacy 17 节、Terms 15 节，联系方式保留 |
| 客户端导航 | 工具 → About → Privacy → Terms → 首页的 JSON-LD 随页面更新；没有留下其他工具实体或重复面包屑 |
| 移动端 | 观测到图片工具页面 clientWidth = scrollWidth = 375px，事实区单列可读，无横向溢出 |

JSON-LD 验证基于真实 Worker 响应、字段断言与浏览器 DOM。本轮没有运行外部 Schema.org Validator，也没有宣称 Google 富结果或 AI 搜索收录。

复现命令（预览 URL 与 canonical origin 分开）：

```sh
pnpm typecheck
pnpm lint
NUXT_PUBLIC_SITE_URL=https://webify.tools pnpm build
pnpm test:geo
pnpm test:unit
pnpm test:video
pnpm test:images
pnpm test:components
pnpm test:metadata
pnpm test:redactor
pnpm test:pdf
# 对已经启动的本地 Worker 预览执行：
pnpm check:geo http://127.0.0.1:3012 https://webify.tools
pnpm check:seo http://127.0.0.1:3012 https://webify.tools
```

Worker 预览遵循 [Wrangler 技能](/Users/walter/.codex/skills/wrangler/SKILL.md) 和 [Cloudflare 本地开发文档](https://developers.cloudflare.com/workers/local-development/)。本次预览使用 --local、127.0.0.1 和 /tmp 构建快照；没有使用远端绑定。

证据：[实际 HTML 检查明细](audits/phase-2b/rendered-geo.json)、[验证摘要](audits/phase-2b/verification.json)、[中文工具截图](audits/phase-2b/chinese-tool.jpg)、[移动端截图](audits/phase-2b/compress-mobile.jpg)。

## E. 待人工确认

1. **真实搜索爬虫与 Cloudflare 控制台。** User-Agent 模拟返回 200 只证明抽查的访问没有被拦截，不证明真实 OAI-SearchBot IP 或其他地区能访问。检查 Bot Management、AI Crawl Control、WAF、速率限制和挑战日志；保持搜索抓取与训练抓取的现有策略，不统一关闭安全规则。
2. **Cloudflare 统计与 NEL。** 已确认浏览器加载 beacon、线上响应提供 NEL/Report-To。具体是否属于 Web Analytics/RUM 配置、实际请求字段、保留时间和适用地区的同意要求，需由运营者在控制台和第三方资料中确认。没有依据“GA ID 为空”宣称托管层无统计。
3. **线上全部网络请求体。** 当前接口无法可靠捕获所有请求体，未标记为已完成。用浏览器 DevTools Network 开启 Preserve log、清空请求列表，分别用无敏感信息的测试图片、视频、PDF 执行选择 → 处理 → 导出；检查所有 Fetch/XHR、Beacon/Ping、表单、WebSocket 和第三方请求的 Payload/Initiator。确认没有原文件字节、文件名、GPS/EXIF 或处理输出外传；把 Worker/WASM/处理库的普通资源 GET 与上传分开判断。若发现未知第三方字段，记录端点和触发步骤后再处理，不发送真实用户文件。
4. **离线与缓存。** 用新浏览器配置先正常加载工具并完成一次处理，再分别测试断网后的已打开标签页、刷新和重新打开页面。覆盖 PNG 优化器、HEIC 解码、PDF、视频等按需依赖；记录成功与失败，不从浏览器偶然缓存推导全工具离线支持。本轮未自动完成这些断网检查。
5. **运营与法律事实。** 联系邮箱的实际收信能力、运营者法律主体/地址、日志与可选账户/账单数据的保留期限、“不出售个人信息”、儿童、国际传输、免责与责任限制的适用性，需要运营者及法律专业人士确认。本轮未虚构这些值、法律辖区或合规认证。
6. **开源与价格。** 若要公开宣称整个网站开源，需要确认可访问的源码与明确许可；使用开源依赖不构成该证明。长期收费政策未核实，故结构化数据未输出 offers 或免费价格。
7. **部署配置的范围外差异。** 仓库的 Wrangler 默认站点 URL/D1 仍是开发占位，部署检查仍要求 Clerk 构建密钥，而本次线上 runtime 显示 Clerk 关闭。上线时需核对真实构建环境和控制台配置；本轮没有修改或假定修复这些部署事实。线上内容仍是审计基线，须由后续明确授权的发布流程上线本轮修改后再复查。
