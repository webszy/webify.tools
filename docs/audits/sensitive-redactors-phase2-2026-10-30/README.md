# Sensitive Redactors — Phase 2 MVP v0.1

验证日期：2026-10-31。实现真实本地检测、人工复核、替换、解析、输出校验和下载；沿用 Phase 1 的页面结构及视觉样式。未部署、未提交 Git，也未访问远端数据库。

- [Sensitive Text Redactor](http://localhost:3001/en/privacy-tools/sensitive-text-redactor)
- [Sensitive File Redactor](http://localhost:3001/en/privacy-tools/sensitive-file-redactor)
- [简体中文文本工具](http://localhost:3001/zh-cn/privacy-tools/sensitive-text-redactor)
- [简体中文文件工具](http://localhost:3001/zh-cn/privacy-tools/sensitive-file-redactor)

分类路由为 canonical。无语言前缀的分类路由沿用项目重定向规则；不新增 `/sensitive-*-redactor` 根目录别名。

## A. 修改文件与页面结构

完整的源文件／测试文件清单见 [changed-files.json](changed-files.json)。主要实现如下：

| 位置 | 内容 |
| --- | --- |
| `app/processing/redaction/types.ts`、`engine.ts`、`replacement.ts`、`validation.ts` | Vue 无关的类型、检测／替换／重扫、区间冲突和集中资源限制 |
| `app/processing/redaction/detectors/{email,phone,ip,credit-card,api-key}.ts` | 五类共用检测规则 |
| `app/processing/redaction/{jobs,task,file-task,redaction.worker,offline}.ts` | Worker 消息、超时、取消、单文件所有权及离线资源预热 |
| `app/processing/redaction/file-adapters/{types,index,encoding,text,json,csv,archive,xml,docx,doc,spreadsheet}.ts` | 九种格式的适配、编码、容器安全检查和输出校验 |
| `app/composables/useTextRedaction.ts`、`useFileRedaction.ts` | 输入防抖、Review 决策、真实结果、下载与资源释放 |
| `app/pages/privacy-tools/sensitive-text-redactor.vue`、`sensitive-file-redactor.vue` | 原页面接入真实处理、取消、复核、手动范围和导出确认 |
| `app/components/privacy/Redaction{Options,Review,Notice,Offline,Content}.vue`、`redaction.ts` | 共享设置、真实 Review、隐私与离线提示、说明和类型 |
| `app/i18n/sensitive-redactor.ts`、`redaction-runtime.ts` | 五语言的工具内容、独立 SEO、真实处理状态、错误与兼容性提示 |
| `app/data/tools.ts` | 两个已验证工具改为 ready/indexable |
| `app/plugins/analytics.client.ts`、`app/layouts/default.vue` | 在敏感工具路由关闭 GA 与 tool-open pixel |
| `public/sensitive-redactor-sw.js` | 用户主动准备离线，仅缓存静态代码及空公共页面 |
| `package.json`、`pnpm-lock.yaml`、`public/licenses/sensitive-redactor.txt` | 锁定本地处理依赖、测试命令与许可证 |
| `public/llms.txt`、`public/llms-full.txt`、`docs/LLMS_GENERATION.md` | 通过已有流程生成的真实能力、限制和发现入口 |
| `app/processing/redaction/*.test.ts`、`fixtures/` | 引擎、九种格式、损坏／加密／恶意输入、真实二进制和哈希清单 |
| `scripts/sensitive-redactor-ui.test.mjs`、`sensitive-redactors.e2e.mjs`、`sensitive-redactor-offline.e2e.mjs` | 真实组件、Chrome 功能、隐私、多语言、响应式和离线验证 |
| `scripts/analytics.test.mjs`、`tool-stats.test.mjs`、`llms.test.mjs`、`app/utils/structured-data.test.ts` | 路由隐私、注册状态、可发现性和 Markdown 语义验证 |

Phase 1 已有的 Dock 导航判断、Card 预览入口、locale 挂载和历史审计保留；Phase 2 没有重做 Dock 或更改全局主题。`changed-files.json` 单独标出这些继承文件，避免把工作区累计 diff 误认作本阶段重新设计。

```text
Text page → useTextRedaction → shared engine / long-text Worker
  Input / output + RedactionOptions + RedactionReview + manual selection

File page → useFileRedaction → one dedicated Worker
  FilePicker → adapter.parse → engine.detect → Review
  → explicit compatibility confirmation → engine.apply
  → adapter.write → reparse / compare → download actual bytes
```

## B. Redaction Engine 架构与交互

`detectSensitiveData(text, options, context)` 和 `applyRedactions(text, matches, options)` 分离。匹配包含稳定的 `id/type/start/end/maskedPreview/confidence/decision/sourceId/location`。Offset 使用 UTF-16 码元，与 JS slice 和 textarea selection 对齐；字符统计按 Unicode code point 显示。

重叠候选取区间并集，相邻候选保持独立。类型优先级为手动范围、凭据、邮箱、卡号、电话、IPv4。替换按原始区间顺序拼接，字符串按字面值处理，不使用 `$&` 等替换语义。重复内容的每次出现分别复核，Keep 不会误保留另一个已选择的相同值。

默认 `[REDACTED]`；Partial Mask 按类型保留卡号末四位、电话末两位、IPv4 前两段，邮箱、凭据和手动范围采用更保守的遮盖；Custom Replacement 为 1–128 个 code point，禁止不安全控制字符。JSON／CSV 通过自身编码器生成有效结构。

文本输入 300ms 防抖，短文本主线程，超过 40,000 码元使用 Worker。输入、规则、替换方式、Keep/Redact 和手动选择都更新真实结果。无匹配时显示原文及漏检提醒；没有检测类型且没有手动范围时拒绝生成结果。Copy 仅写入真实输出，Clear All 清除结果、错误、范围与设置。

文件 Review 使用真实段落、行列、JSON Path、Sheet/Cell，默认隐藏凭据值；路径／工作表名称里的可识别敏感数据也进行预览掩码。50 项分页，真实显示总数、Redacted、Kept，支持单项和全部选择。导出前执行替换、重扫、重开输出并比较实际数据；失败时不会生成可下载的成功结果。

## C. 实际检测范围

| 类型 | 实现范围与限制 |
| --- | --- |
| Email | 常见 ASCII 邮箱、加号等常用 local-part、Punycode 域名；检查边界、连续点和域名后缀。不是完整 RFC 邮件解析器 |
| Phone | 国际区号、常见北美号码、大陆手机号，支持常见空格／括号／连字符；不确定号码降低置信度，可能误报普通编号 |
| IP | IPv4，四段均为 0–255，排除非法前导零和更长数字组合；**不支持 IPv6**，界面和 SEO 已明确 |
| Card | 13–19 位，支持空格／连字符，合理起始范围及 Luhn；排除重复数字。Luhn 不证明卡真实存在或有效 |
| API keys / tokens | Authorization、Bearer/Basic、JWT、若干明确供应商前缀，以及 password/secret/token 等上下文字段；不对外验证，不承诺所有供应商 |

没有姓名、地址、图片 OCR 或任意随机字符串的全面识别。自动检测可能遗漏敏感数据，必须人工检查。Partial Mask 和 Keep 会有意保留部分内容。

## D. 九种格式的实际读取／导出能力

以下每项都运行了真实文件扫描、输出、重新解析及内容验证。输出统一使用 `filename.redacted.ext`，原文件保持不变。

| 输入 | 读取与定位 | 实际输出 | 验证及兼容性 |
| --- | --- | --- | --- |
| TXT | UTF-8、UTF-8 BOM、UTF-16 LE/BE；行／列 | 同扩展名 TXT | 保持支持的编码、BOM、换行与未修改文本；不支持的编码拒绝处理 |
| MD | Markdown 源码；行／列 | MD | 源码级替换，不执行 HTML／JS；同上编码验证 |
| LOG | 多行日志；行／列 | LOG | 同上；真实多行／长文本与限制验证 |
| JSON | 严格 JSON AST，嵌套数组／对象、敏感字段；JSON Path | JSON | 只编辑变化的 scalar 区间，安全编码字符串；保留重复 key、原始大数拼写、空白和未改部分。非字符串脱敏需明确确认转字符串 |
| CSV | PapaParse 单元格；Row/Column | CSV | 引号、逗号、单元格内换行、行列数量和编码复核；危险公式前缀转为字面文本，可能增加前导单引号 |
| DOCX | 跨 Run 文本、段落、表格、页眉页脚、脚注尾注；Part/Paragraph | 新 DOCX | 三个 allowlisted OOXML Part 重建，保留基本表格和粗体／斜体／下划线。页眉等转为正文段落；图像、评论、历史、链接、属性、嵌入对象等不带入；必须确认格式损失 |
| XLSX | 所有工作表含隐藏表；Sheet/Cell、表名 | 数据重建 XLSX | 保持位置和支持的 scalar 类型；公式变缓存值，无缓存的变空；移除样式、图表、评论、链接、定义名、外部引用和源元数据；必须确认 |
| XLS | 真正 Excel 97–2003 BIFF8/OLE；Sheet/Cell | 真正 BIFF8 `.xls` | 与 XLSX 相同的数据重建策略；验证 OLE/BIFF8 头及重开后的类型、位置、隐藏状态和无原始附加对象 |
| DOC | 真正 Word OLE 二进制，验证 WordDocument/FIB/片段表，提取支持的正文 | **新 DOCX** | 必须确认转换；仅保留已提取和复核的正文，复杂排版、页眉／脚注／图像／对象等可能丢失；绝不把 DOCX 或文本命名为 `.doc` |

DOC 输入由 macOS `textutil` 实际生成；XLS 是 SheetJS 写出的真实 BIFF8，均非改扩展名。另有独立 Word 生产者的仓库样本。DOCX 包内原始敏感值和 XLS/XLSX 的附加对象残留均有检查；DOCX 还使用独立 Mammoth 重新读取。

样本来源、许可证及生成方法见 [fixtures README](../../../app/processing/redaction/fixtures/README.md)，14 个固定文件的字节长度和 SHA-256 均与 [manifest](../../../app/processing/redaction/fixtures/manifest.json) 一致。实际输出保留于 [downloads](downloads/) 和 [offline-downloads](offline-downloads/)。

## E. 依赖和许可证

| 依赖 | 格式／用途 | 许可证 |
| --- | --- | --- |
| 浏览器 File / TextDecoder / TextEncoder | TXT、MD、LOG、编码；无新增库 | 浏览器标准能力 |
| `jsonc-parser@3.3.1` | JSON AST、scalar 原始位置 | MIT |
| `papaparse@5.7.0` | CSV parse/unparse | MIT |
| `fflate@0.8.3` | DOCX、XLSX ZIP 检查／有界解压；DOCX 新包 | MIT |
| `@xmldom/xmldom@0.9.12` | DOCX、XLSX XML 安全解析 | MIT |
| `xlsx@0.20.3` | XLS/XLSX 真实读写；锁定官方发布 tarball | Apache-2.0 |
| 已有 `cfb@1.2.2` 与项目 Word reader | DOC、XLS OLE；加密 Office 检查 | Apache-2.0（CFB）／仓库代码 |
| `@types/papaparse@5.5.2` | 开发时类型 | MIT |
| 已有 `mammoth@1.13.0` | 仅用于测试时独立重开 DOCX | BSD-2-Clause |

处理资源本地打包，Office 大依赖动态加载。Text 页面和普通首页不在初始处理代码中包含 Office 解析模块。公开 notices 见 [sensitive-redactor.txt](../../../public/licenses/sensitive-redactor.txt)。四个加密 Office 拒绝测试样本来自 MIT 的 msoffcrypto-tool 测试集，不解密其内容。

## F. 实际执行的验证

遵循仓库的静态 review → 安全 → Chrome → 多语言 → SEO/GEO/发现入口顺序；修复后复跑受影响环节。汇总见 [validation-results.json](validation-results.json)。

| 命令／检查 | 结果 |
| --- | --- |
| `pnpm test:sensitive-redaction` | **29/29**：引擎、适配器、恶意／加密输入、真实输出、Review 组件 |
| `pnpm lint` | 通过 |
| `pnpm typecheck` | 通过，包含 Nuxt SSR/Client 类型边界 |
| `pnpm build` | 通过，生成 Cloudflare Nitro 生产产物；只有工具链插件耗时提示 |
| `pnpm test:unit` | **207/207**，包括五语言 catalog key／插值与 Sitemap |
| `pnpm test:file-text` | **75/75**，复用旧 Word reader 的相关回归 |
| `pnpm test:document-viewer-security` | **100/100**，已有文档安全相关回归 |
| `pnpm test:components` | **22/22** |
| `pnpm test:analytics` | **5/5**，包括初始敏感路由和 SPA 进入时禁用 GA |
| `pnpm test:geo` | **4/4** |
| `pnpm test:tool-stats` | **7/7** |
| Google Chrome dev E2E | **45 场景、125 组状态／视口检查、14 次实际下载**；无页面／控制台／HTTP／外部请求错误 |
| Google Chrome 生产离线 E2E | 缓存 **154** 项本地资源，离线重新加载、跨两页导航、九种格式 **9 次导出**、长文本 Worker 均通过；失败请求为 0 |
| `pnpm check:seo` | **190/190** 页面语言、**337/337** 重定向、**14/14** 无效路由；185 个 Sitemap URL |
| `pnpm check:geo` | **185/185** SSR 页面语言，**125** 个 ready 工具 facts |
| `pnpm check:llms`、`pnpm test:llms` | 生成源一致，**8/8** 单测通过；构建副本逐字节一致 |
| `git diff --check`、fixture 哈希检查 | 通过 |
| `pnpm audit --prod` | **未通过：61 项基线已有告警**；详见 G/H |

浏览器命令：

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactors.e2e.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs
```

开发测试复用 `http://localhost:3001`；离线测试使用 `wrangler dev --local` 的 `http://127.0.0.1:3002` 生产预览。显式使用真实 Google Chrome 156.0.8078.74。未停止用户已有的 dev 服务。

功能覆盖真实输出、规则／替换变化、全部未选、Keep、手动 Unicode 选择、剪贴板、Clear、无匹配、长文本竞态、拖放、替换、同文件重选、取消／失败恢复、九种真实导出、加密 DOC/DOCX/XLS/XLSX、伪扩展名、损坏／空／超大文件和不支持编码。

五种语言逐一验证 `en/zh-cn/zh-tw/ja/es`；宽度 **1440、1366、768、390、320px**，检查初始／处理中／复核／成功／失败的适用文案、换行、长文件名、双栏等宽等高、上传入口 960px 居中、横向溢出和 CTA 的真实点击命中。控件滚动到可视区域后，未被 Header 或 Dock 覆盖。大文本专项使用原生 value/input 事件避开 Chrome CDP 对超长 textarea.fill 的已确认超时；普通输入仍使用真实 fill。

关键证据：[Chrome JSON](chrome-report.json)、[离线 JSON](offline-report.json)、[文本桌面](en-text-1440.png)、[笔记本文件](en-file-1366.png)、[手机文件](en-file-390.png)、[日语窄屏](ja-file-320.png)。原始命令日志复制到本目录，依项目规则不纳入 Git。

SEO/发现入口命令：

```sh
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-phase2-2026-10-30/seo-report.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-phase2-2026-10-30/geo-report.json
pnpm check:llms
pnpm test:llms
```

两个工具在真实导出验证后注册为 ready/indexable。独立 Title/Description/H1、canonical、hreflang、OG、FAQ、正文限制和 JSON-LD 已对照 SSR HTML。Sitemap 新增 10 个语言 URL；与 llms-full 的 185 个 canonical URL 一致。`robots.txt` 指向正确 Sitemap。实际请求 `/sitemap.xml`、`/llms.txt`、`/llms-full.txt` 均为 200；XML 有效、URL 无重复，llms 为 UTF-8 且与生成源逐字节一致。[发现入口证据](discovery-report.json)。

## G. 安全检查、修复与已知限制

隐私：用户输入、文件名／内容和导出仅在内存；不使用 API、URL 参数、日志、localStorage、sessionStorage、Cookie、数据库或错误上报保存它们。初始敏感页面不加载 GA；从其他页面 SPA 进入前设置 GA disable；这两个工具不生成统计 pixel。只有用户主动 Copy/Download 才写入剪贴板或下载文件。

内容一律通过 Vue 文本／textarea 渲染，没有 v-html 或文件代码执行。Markdown 作为源码，不请求文件里的 URL。XML 拒绝 DTD/实体；Office 原始附件不复制到新输出。CSV 公式前缀输出为字面文本，Spreadsheet 不运行公式、宏或外部引用。

资源限制集中在 `validation.ts`：输入 10 MiB、文本 200 万 UTF-16 码元、结构化单段 50 万码元、1 万匹配、5 万片段、10 万单元格、每格 32,767 字符、64 个 Sheet、Sheet 范围面积 200 万；单任务 30 秒。ZIP 预检中央／本地记录、路径、重复／别名、CRC 与实际解压量；最多 2,048 项、单项 12 MiB、总计 64 MiB、压缩比 200。达到限制给出固定错误码。更复杂的文件可能被保守拒绝。

取消、重选、重置、超时和卸载释放 Worker；生成令牌阻止旧任务回写。下载 URL 仅在用户下载时创建，重置／卸载或 60 秒后撤销。离线缓存只保存应用资源与当前语言的空页面，不保存用户文档；首次加载／准备时仍需网络。

本轮修复了标准 `[REDACTED]` 在 secret 字段中被重扫误报、未选规则时产生误导性无匹配结果、路径／Sheet 名可能暴露凭据、离线 Nuxt build metadata 和 Vite 懒加载 CSS 缺失等问题，均已重新验证。

仍需注意：

- 自动规则并非完整 DLP；可能漏报或误报。Keep、Partial Mask 和未启用的检测类型都会保留数据。
- 不支持 IPv6、图片 OCR、所有国际电话和所有密钥供应商；JSON key 本身不属于 scalar 值扫描范围，Review 仅遮盖位置中识别出的敏感值。
- DOC 仅支持已验证的 Word OLE／正文提取路径，复杂／不支持／加密文件会拒绝；不提供完整二进制 DOC 写回。
- Office 是经过确认的数据重建，无法保持原文件全部特性。复杂布局、图片、嵌入对象、修订、批注等被移除或无法提取；输出不是原文档的无损编辑。没有使用“完全安全”或“所有隐私均已清除”的承诺。
- 导出预览仅为处理后片段的前 20,000 码元，实际下载使用完整已验证结果。应重新打开最终文件人工核查。
- Worker 超时和输入限制降低资源风险，但不能证明第三方解析器不存在未知漏洞，或覆盖所有畸形 Office 文件。
- 当前离线验证是本机 Chrome 生产构建，未声称已验证所有浏览器或真实手机硬件；手机验证使用 Chrome viewport。

依赖审计见 [dependency-audit.json](dependency-audit.json)：`pnpm audit --prod` 返回 **3 critical、28 high、23 moderate、7 low，共 61 项**。逐条 affected version 对照 HEAD 的 lockfile 均已存在；本阶段新增处理库无 advisory 命中。这是整个项目审计未通过，不能据此宣称项目无漏洞。

## H. 未完成项目与原因

- **整体依赖审计未通过**：61 项是已有 Nuxt／工具链等依赖路径的版本告警。本任务未升级无关工具与全局依赖；需要单独安排依赖修复及全站回归。
- **不提供原格式 DOC 写回、完整 Office 保真和所有隐藏对象识别**：缺少已验证的完整浏览器端写回保证，采用明确确认的新 DOCX／数据重建安全方案。九种输入均有经过实际测试的可用输出，上表准确区分原格式和转换能力。
- **未做跨浏览器／真实移动设备认证及生产发布**：本轮交付限本地实现和已记录的真实 Chrome／viewport／离线验证；没有运行的环境不标记通过。

所有测试数据均为虚构值；没有在测试仓库放置真实用户内容或真实凭据。测试通过表明这些已验证路径成立，不代表自动识别可以替代分享前的人工复核。
