# Sensitive Redactor Release Review — Phase 3

Review date: 2026-10-31. Scope: Sensitive Text Redactor and Sensitive File Redactor.

## 1. Executive Summary

本轮以工作区实际代码、真实文件和重新执行的测试为依据，完成审查并直接修复已确认的问题。沿用现有 FlowCraft 页面结构、设计 Token、Dock 和 SEO 架构；未新增处理 API、登录要求、数据库、AI 服务或文件上传。

文本工具的五类检测、Review、手动范围、替换、复制、清空和取消已通过实际验收。文件工具的九种输入均有真实读取、导出、重新解析、重扫和 Keep 决策证据；Office 的能力属于**有限支持**，采用经确认的安全重建，DOC 转换为新 DOCX，不宣称保留整个原始文档。

工具功能与本地生产预览验收通过。**不作整站无条件发布批准**：`pnpm audit --prod` 仍返回 61 项已有依赖告警，部署环境的托管注入行为也需要在发布候选上最终核对。详细 PASS / WARNING / BLOCKER 见第 12 节。

本轮证据目录：[Phase 3 audits](docs/audits/sensitive-redactors-phase3-2026-10-31/)。Phase 1/2 报告保留为历史，不计作本轮通过证据。没有部署或修改远端设置。

## 2. 两个工具当前完成情况

| 工具 | 已验收行为 | 状态 |
| --- | --- | --- |
| [Sensitive Text Redactor](http://localhost:3001/en/privacy-tools/sensitive-text-redactor) | 左右双栏；300ms 防抖；真实实时输出；五类规则；三种替换；Keep/Redact；手动 Unicode 范围；Copy/Clear；长文本 Worker；无匹配与错误提示 | Ready，按已声明的启发式检测范围 |
| [Sensitive File Redactor](http://localhost:3001/en/privacy-tools/sensitive-file-redactor) | 单文件选择/拖放/替换；内容检查；真实 Scan/Review/Apply/Validate/Download；Keep 计数；兼容性确认；失败/重试；取消/重选清理资源 | Ready，含明确标示的 Partial Office 支持 |

检测逻辑仅存在于 `app/processing/redaction/`。页面通过各自 composable 调用同一引擎；文件适配器只处理格式、文本片段、位置、写回和验证。没有复制两套检测算法，没有 Mock 成功分支，也没有直接下载原文件冒充脱敏结果。

完整改动清单：[changed-files.json](docs/audits/sensitive-redactors-phase3-2026-10-31/changed-files.json)。本轮开始时的 [71 文件哈希快照](docs/audits/sensitive-redactors-phase3-2026-10-31/initial-file-manifest.json) 用于区分此前尚未提交的 UI/功能实现。Dock、全局主题和无关工具代码未在本轮重做。

## 3. Redaction Engine 测试结果

接口为 `detectSensitiveData`、`applyRedactions`、`validateRedactedText`，独立于 Vue。位置按 UTF-16 码元，与原始 JS 字符串和 textarea selection 一致；显示字符统计使用 Unicode code point。替换使用原始区间拼接，不因先前替换改变后续 Offset。

| 类型 | 实际验收 |
| --- | --- |
| Email | 常见 ASCII local-part、Punycode、多级合法域名、上下文标点、非法范围；修复域名重复上限导致的截断 |
| Phone | 国际区号、北美、大陆手机号及常见分隔符；普通长数字和重复数字的排除；不确定候选降低置信度 |
| IPv4 | 合法四段范围、非法 octet、前导零、长数字/版本边界、句末标点；不支持 IPv6 |
| Credit card | 13–19 位、空格/连字符、Luhn、非法校验位与重复数字；不能据此确认真实卡有效性 |
| API keys/tokens | Bearer/Basic/Authorization、JWT、明确供应商前缀、上下文 secret/password/token；长前缀、JWT 长段和标点；无外部验证 |

覆盖重复值、类型重叠、区间并集、Keep、关闭规则、中英文/emoji、CRLF/空格、手动范围及合并、自定义字面替换、三种类型相关掩码、错误和性能。手动范围优先，之后为 token/email/card/phone/IPv4；相邻范围不合并。重叠形成一个审阅决定，避免嵌套或重复替换。

纯文本适配器与文本任务进行相同输入/选项/Keep 决策的深度比较：TXT、MD、LOG × 三种替换方式的匹配与输出完全一致。JSON/CSV/Office 的字段上下文和片段分隔会带来已声明的结构差异。

`pnpm test:sensitive-redaction`：**44/44 通过**，包括引擎、文件、恶意输入、真实输出、Worker 竞态、Header 和 Review 组件。新增回归先记录了四项失败，再修复通过；额外容器验证失败也保留了复现记录。测试均未删除或放宽安全断言。

证据：[hardening.test.ts](app/processing/redaction/hardening.test.ts)、[lifecycle.test.ts](app/processing/redaction/lifecycle.test.ts)、[unit.log](docs/audits/sensitive-redactors-phase3-2026-10-31/unit.log)、[before-fixes.log](docs/audits/sensitive-redactors-phase3-2026-10-31/before-fixes.log)。Worker 传输单测使用受控替身验证资源所有权；实际取消/重扫另由真实 Chrome 和真实 Worker 验证，不用替身结果证明文件能力。

## 4. 九种文件格式支持矩阵

Ready 表示表内声明的 MVP 处理范围已验证；Partial 表示可用的重建/转换流程已验证，但不支持原文档的完整语义或无损保真；Unsupported 表示拒绝处理。不能将 Partial 理解为“整个复杂 Office 文档已完整审查”。

| Format | Read | Detect | Redact | Export | Reopen Validation | Residual Risk | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TXT | UTF-8/BOM、合理的 UTF-16 LE/BE | 行列、全部文本 | 原始 Offset | 同扩展名，保留支持的编码/BOM/换行 | 解码一致、重扫、Keep 精确保留 | 启发式漏检；其他编码拒绝 | Ready |
| MD | 同上，Markdown 源码 | 行列、源码文本 | 不执行代码 | 同扩展名源码 | 字节编码/文本、重扫及惰性脚本检查 | 不理解所有 Markdown 语义或图像内文字 | Ready |
| LOG | 多行及长日志 | 行列、全部文本 | 保留普通文本与换行 | 同扩展名 | 解码/换行与重扫 | 非标准日志格式可能需要手动范围 | Ready |
| JSON | 严格 AST；嵌套/数组/重复字段 | scalar 值和敏感字段值；JSON Path | 安全字符串编码；非字符串变更需确认 | 保留未改源码、重复 key 和大数原始拼写 | 再解析，值/路径/类型比较，重扫 | **属性名不脱敏**；已增加明确提示 | Ready，值扫描范围 |
| CSV | 可靠单元格解析；引号/逗号/内嵌换行/编码 | Row/Column；敏感表头上下文 | 按单元格，正确转义 | 同扩展名；公式前缀转字面文本 | 行列数/每格预期值/重扫 | CSV 重新序列化；公式防护可能增加单引号 | Ready |
| DOCX | 正文/跨 Run/表格/页眉页脚/脚注尾注 | Part/Paragraph | 支持的文本，Review 后重建 | 新 DOCX，基本表格/粗斜下划线；须确认 | ZIP/CRC/XML、三个固定 Part、文本比较；Mammoth 独立重开；残留检查 | 页眉等变正文；布局/图片/历史/批注/关系/属性/附件等不保留，图片内文字不提取 | Partial |
| XLSX | 所有 Sheet，含 Hidden/Very Hidden、shared strings | Sheet/Cell、表名、支持 scalar | 原位置数据重建 | XLSX，须确认；公式变缓存值 | ZIP Part 白名单、重开后的类型/位置/隐藏状态/附加对象、重扫 | 样式/图表/批注/链接/定义名/外部引用/元数据移除，无缓存公式变空 | Partial |
| XLS | 真正 BIFF8/OLE；边界预检 | 多 Sheet/Cell、隐藏表、scalar | 同上数据重建 | **真正 BIFF8 `.xls`**，须确认 | OLE/BIFF8、Stream 白名单、结构/类型/隐藏状态/残留/重扫 | 不保留复杂工作簿功能；并非 CSV 或改名 XLSX | Partial |
| DOC | 真正 Word OLE/FIB/片段表；已验证正文路径 | 提取的正文及段落位置 | 正文 Review 后重建 | **新 DOCX**；实际扩展名/MIME；必须确认 | 新包三个 Part、文字比较、Mammoth/适配器重开、重扫 | 不提供原始 DOC 写回；复杂排版、非正文和不支持对象可能未提取 | Partial |

加密/密码保护 Office、损坏容器、不支持编码、超限文件、未支持结构：**Unsupported，错误状态，禁用下载**。IPv6、OCR、完整 Office 编辑、宏执行、批量和服务端处理均不提供。

本轮对每一种格式分别导出 redact-all 与 keep-one 两份结果：**18 份真实输出**。全部重开后，redact-all 匹配为 0；keep-one 恰好保留用户决定的一项。输入和输出的 SHA-256、字节长度、检测数、实际输出格式、兼容性提示和内部结构见 [format-audit.json](docs/audits/sensitive-redactors-phase3-2026-10-31/format-audit.json)，文件位于 [format-outputs](docs/audits/sensitive-redactors-phase3-2026-10-31/format-outputs/)。

DOC 为 macOS `textutil` 生成的真实二进制 Word；XLS 为真实 BIFF8/OLE。14 份固定 fixture 的哈希已复核，另使用仓库独立生产者的 DOCX 样本。没有修改扩展名伪造 Office。

依赖：JSON 使用 `jsonc-parser 3.3.1`（MIT）；CSV 使用 `papaparse 5.7.0`（MIT）；ZIP 使用 `fflate 0.8.3`（MIT）；XML 使用 `@xmldom/xmldom 0.9.12`（MIT）；XLS/XLSX 使用官方 `xlsx 0.20.3`（Apache-2.0）；DOC/CFB 检查复用 `cfb 1.2.2`（Apache-2.0）和已有 Word reader。Mammoth（BSD-2-Clause）仅用于独立重开测试。许可证见 [notices](public/licenses/sensitive-redactor.txt)。本轮未增加新处理依赖。

## 5. 已发现及修复的问题

| 问题 | 原行为/风险 | 修复与证据 |
| --- | --- | --- |
| 凭据正则截断 | 长 sk-/xox 等只覆盖前缀，留下后缀 | 完整消费带明确前缀的值，再执行集中大小限制；JWT 单次消费后验证，避免重复前缀引起超线性搜索；覆盖尾部标点 |
| 邮箱域名截断 | 超过原标签重复次数的合法邮箱留下域名尾部 | 消费完整域名，验证 label、总长度和边界 |
| Authorization Offset | 凭据恰好等于 Header 单词时，indexOf 指向 Header 名 | 从捕获组长度确定原始 Offset；真实浏览器验证 |
| 非法 XML 字符 | U+FFFE/U+FFFF 或未配对 surrogate 可能进入新 XML | options 与 XML writer 提前拒绝；合法 emoji 保持可用 |
| JSON 验证不完整 | scalar 文本相同但 key/type 改变仍能通过 | 比较每个值、原始路径与预期类型；故障注入回归拒绝错误输出 |
| Worker 清理竞态 | 旧扫描的 catch 可能 dispose 新 Worker | 清理捕获的 client，只有仍为当前 client 才清空引用；单测与真实立即取消/重扫 |
| 旧文件下载残留 | 无效替换选择后，旧结果和下载仍存在 | selection error 清除结果、匹配、Worker 与 URL，保留原选择用于恢复；真实 Chrome 验证 |
| Apply 失败后过时 Review | Worker 已销毁，修改样式后仍可对旧 review 再 Apply | 失败清除 review/确认，必须重新扫描；真实恢复流程通过 |
| 错误分类 | Review 更新错误一律显示 invalidRange，文件选择错误一律显示 tooLarge | 统一使用固定 public error code，不把解析内容或栈交给 UI |
| Office 输出只用黑名单 | 未命名的新 XML Part 或 OLE Stream 可逃过验证 | DOCX 三 Part，XLSX 明确 Part 白名单，XLS 明确 Stream 白名单；额外载体故障注入被拒绝 |
| 旧 Office 资源预检不足 | CFB 按不可信链条和长度分配/遍历；只有 Worker 超时保护 | 在第三方解析前检查 FAT/DIFAT/MiniFAT/目录、循环/越界、流大小和复制开销；真实/恶意/加密样本通过相应接受或拒绝验证 |
| 隐私声明与脚本继承 | 生产托管可能注入 beacon；从普通页 SPA 进入保留旧第三方脚本 | 缩小 GA 声明；进入敏感工具使用新文档；两页设置 no-transform/no-referrer/nosniff；实测旧脚本 sentinel 消失 |
| JSON 位置元数据放大 | 小文件中的长 key/大量子项可能构造过多重复路径 | 构造时限制每个路径及总位置工作量，适配器入口另检查共享位置元数据；恶意小文件回归拒绝 |
| 限制/预览不清楚 | 多项实际限制只在代码中，20,000 码元预览未标示摘录 | 两页共享可展开限制，值来自集中配置；五语言同步；注明下载为完整验证文件 |
| JSON key 范围不明确 | key 可能包含敏感数据，但只扫描 scalar | 扫描后明确提示 key 保持原样；不宣称整个 JSON 所有文字均已清理 |
| 离线依赖缺失 | 从文本页准备后，离线进入文件页无法加载 adapter | 两页准备统一预热共享引擎和全部适配器；分别从两页启动的完整九格式离线测试通过 |
| 缓存随构建累积 | 固定 cache 名留下多次发布的静态资源 | 按 build ID 隔离并在激活时删除旧构建；离线回归验证 obsolete cache 被移除 |
| 本轮组件集成回归 | 新增限制组件的 dev 自动导入发生 hydration mismatch | 显式导入组件后重跑 Chrome，无 mismatch；未修改主题或 Dock |

## 6. 未修复的问题及原因

1. **整站生产依赖审计仍未通过**：61 项，3 critical、28 high、23 moderate、7 low。61 个受影响版本均已在本轮之前的 HEAD lockfile；脱敏处理库（含复用 CFB）未命中。不能以“已有”为由当作安全通过。
2. 3 项 critical 路径来自 Nuxt devtools 的 simple-git/argv-parser/launch-editor/shell-quote；这两个工具的输入未送入这些工具。构建产物搜索和处理路径审查未发现这些模块被工具数据调用，但字符串搜索不构成完整可达性证明。
3. Vue SSR 告警需要不可信**属性名**进入对象 v-bind；这两页的输入是客户端 text/textarea，不渲染为 SSR 属性名。Nuxt 大小写 routeRules 告警通过这两页使用大小写/编码感知的 server middleware 降低新 Header 保护的依赖；不声称修复整个 Nuxt。其余告警含共享 UI、Markdown、Vite/工具链等，详见 [dependency-audit.json](docs/audits/sensitive-redactors-phase3-2026-10-31/dependency-audit.json)。
4. 未升级全局 Nuxt/Vue/编辑器等依赖：会影响所有工具，需要独立全站依赖修复与回归。用户本轮要求不修改无关代码，因此记录为整站发布门槛，不静默扩大范围。
5. Office 完整保真、原生 DOC 写回、所有隐藏对象的原地脱敏、OCR/IPv6/所有供应商凭据未实现。保留现有代码，采用明确的 Partial 能力与拒绝路径，没有制造 Ready 假象。
6. 没有执行真实移动硬件、其他浏览器、原生 Microsoft Office 手动认证、完整堆快照泄漏认证或生产部署；这些环境不标记通过。

## 7. 安全审查结果

源文件被视为不可信输入。没有 v-html、Markdown HTML 执行、Office 宏执行、文件内链接导航或远程资源加载。预览为 Vue 文本/textarea，文件名及匹配位置也转义；匹配预览隐藏凭据，识别到的 JSON Path/Sheet 名敏感值同样遮盖。

文件选择器仅做入口扩展名/大小过滤；适配器再检查编码、JSON/CSV 结构、OOXML content type、ZIP/XML、Word FIB/片段表、BIFF8/OLE。伪扩展名、损坏、加密和资源异常会失败，不产生下载成功。

ZIP 预检中央与本地记录、路径/别名/重复项、CRC、压缩/解压大小和实际流输出；限制 4 KiB 分块输入避免一次膨胀分配。XML 拒绝 DTD/实体/样式表指令等，并限制深度和标记数。CFB 新预检在第三方读取之前拒绝恶意链条和放大。以上不能证明解析器不存在未知漏洞。

Office 导出为全新结构，只带入支持且已复核的数据，未知载体不复制。DOCX 删除历史/批注/链接/属性/宏/附件等，XLS/XLSX 不保留源图表、批注、超链接、定义名、外部引用或宏。对真实输出进行结构白名单、重开数据比较和重扫。对 BIFF8 的检查同时包含 OLE、工作表/类型/位置和附加对象检查，并非仅“搜索不到明文”。

CSV 单元格重新编码，含换行、引号、逗号的值保持有效；公式前缀（含空白前缀）加字面文本保护，不执行公式。自动检测、Keep 和 Partial Mask 的边界都在 UI 中说明。未使用 100% Secure、Guaranteed Redaction 或 All Sensitive Data Removed 等绝对承诺。

参考一手资料：[Vue advisory](https://github.com/vuejs/core/security/advisories/GHSA-g2v6-rqmx-r4w6)、[Nuxt advisory](https://github.com/nuxt/nuxt/security/advisories/GHSA-vjh5-4x84-xrqp)。这些用于判断触发条件；并非整站依赖审计已通过的依据。

## 8. 隐私与网络行为验证结果

输入、文件名/内容、匹配与结果只在当前内存中；不写 URL、localStorage、sessionStorage、Cookie、API、console、外部日志或错误追踪。错误只传固定标识。独立 Worker 中第三方解析器的诊断不会转发到浏览器 console。

初始进入敏感页不加载 GA；GA 路径判断包含大小写变体。从普通页进入敏感页会使用新文档，避免继承已加载的第三方脚本/监听器；两个私密页之间仍可客户端导航。应用没有新增登录流程，工具不依赖账户。

两页响应使用 `Cache-Control: private, no-store, no-transform`、`Referrer-Policy: no-referrer`、`X-Content-Type-Options: nosniff`。Cloudflare 官方说明 no-transform 可阻止其代理自动注入 Web Analytics beacon：[Cloudflare FAQ](https://developers.cloudflare.com/web-analytics/faq/)。这是代码侧保护；外部托管设置和未来边缘规则仍需在实际发布候选核对，不能用本地测试证明生产账户配置。

Chrome 在可控网络环境拦截请求，记录所有工具请求、合成私密标记、外部地址、页面错误和 console。执行文本、文件、Office、下载、取消、替换和配置流程时，敏感工具的外部请求、私密标记请求、console 泄漏、持久化私密值和意外代码执行均为 0。用于模拟“普通页已加载第三方脚本”的脚本只作为隔离 sentinel，不提供任何检测或文件结果。

离线准备仅在主动点击后缓存静态应用资源与当前语言的空工具页面；不缓存输入或输出。分别从 text/file 页准备、断网重载、跨页使用、九格式真实下载及长文本 Worker 均验证。测试检查缓存 URL 和缓存公共 HTML，不包含合成输入。按构建隔离的旧缓存会清理。

证据：[chrome-report.json](docs/audits/sensitive-redactors-phase3-2026-10-31/chrome-report.json)、[release-chrome-report.json](docs/audits/sensitive-redactors-phase3-2026-10-31/release-chrome-report.json)、[file 起点离线](docs/audits/sensitive-redactors-phase3-2026-10-31/offline-report.json)、[text 起点离线](docs/audits/sensitive-redactors-phase3-2026-10-31/offline-from-text/offline-report.json)。

## 9. 性能与文件大小限制

限制统一来自 `validation.ts`，两页可展开说明也直接使用这些值。没有精确进度百分比。

| 限制 | 值 |
| --- | --- |
| 单输入文件 | 10 MiB |
| 文本/解析内容 | 2,000,000 UTF-16 码元 |
| 结构化单段 / 匹配 / 片段 | 500,000 / 10,000 / 50,000 |
| 工作表 / 单元格 / 单格文字 / Sheet 边界面积 | 64 / 100,000 / 32,767 / 2,000,000 格 |
| 单条凭据 / 自定义替换 | 32,768 码元 / 1–128 code point |
| 审阅位置 / 位置元数据工作量 | 每项 4,096 / 合计 2,000,000 码元，在构造路径时检查 |
| ZIP 项 / 单项 / 总解压 / 比率 | 2,048 / 12 MiB / 64 MiB / 200 |
| CFB 目录项 / 内部处理预算 | 2,048 / 64 MiB，另外检查流大小/链条 |
| XML/JSON 深度 / Word 块深度 / XML 标记 | 128 / 32 / 200,000 |
| Worker 超时 / 主线程文字阈值 | 30 秒 / 40,000 码元 |
| 文件预览 | 前 20,000 码元，实际下载为完整输出 |

较长文本和所有文件处理在专用 Worker 中进行。Office 库动态导入，本地打包；没有 CDN 运行时处理依赖。取消/重选/重置/卸载终止任务并释放引用，旧结果不能回写。文件 Review 保留一个 Worker，重复导出复用一个 Blob URL；重置时二者归零。下载 URL 最迟 60 秒撤销。

发布专项实测包含 12,000 行 CSV、8 Sheet/16,000 格 XLSX（Hidden 与 Very Hidden）、2,000 段跨 Run DOCX，均真实导出、重开并重扫；耗时和主线程 50ms interval 最大间隔见 release report 的 `performance`。这些是本机 Chrome 的样本测量，不是所有硬件的性能保证。

对百万字符和反复 eyJ 前缀进行引擎性能回归；大文本更新、立即取消/重扫、连续不同文件、参数修改、失败恢复及多次导出均通过。生命周期计数和所有权检查未发现持续增长；本轮没有把它等同于完整堆分析证明。

## 10. SEO 与 UI 验收

两页独立 Title/Description/H1；canonical 为分类工具 URL；复用 usePageSeo、registry 和五语言 i18n。保留 FAQ、How to Use、Related Tools、事实区、OG/hreflang。UI 和正文明确自动规则可能漏检、JSON 值扫描范围、Office 重建、DOC 转换和图片/对象限制。

Registry 保持两个工具 ready/indexable，代表上述已验证的可用工作流，**不代表 Office 全特性 Ready**。九格式的 Partial 能力在文件页首屏和扫描后的兼容性警告中说明，未将加密或不支持结构标成成功。

真实 Chrome 覆盖 en、zh-cn、zh-tw、ja、es；1440、1366、768、390、320px。完整套件 **45 场景、125 组布局/状态检查、14 次真实下载**。另有 8 个发布专项，检查展开限制、Office 确认、移动下载、失败恢复和真实性能。输入双栏、960px 居中上传、长文件名、自动换行、禁用、错误、reduced-motion 和点击命中均检查；主要 CTA 滚动进入视口后不被 Dock/Header 遮挡。

新增/变更文案同步五语言，catalog key/插值验证通过，没有用英文回退掩盖缺失翻译。最终 Chrome 没有 hydration、console、页面错误。

截图：[文本桌面](docs/audits/sensitive-redactors-phase3-2026-10-31/en-text-1440.png)、[文件笔记本](docs/audits/sensitive-redactors-phase3-2026-10-31/en-file-1366.png)、[Office 确认](docs/audits/sensitive-redactors-phase3-2026-10-31/office-review-confirmation-1366.png)、[移动下载](docs/audits/sensitive-redactors-phase3-2026-10-31/office-download-390.png)、[日语窄屏](docs/audits/sensitive-redactors-phase3-2026-10-31/ja-file-320.png)。

最终 SEO/GEO/发现入口报告在证据目录：190 页面语言组合、337 重定向、14 无效路由；185 Sitemap canonical URL；185 SSR GEO 页面、125 工具事实区。Sitemap/robots/llms 实际请求和生成一致性检查使用 dev 地址 `http://localhost:3001`、canonical origin `http://localhost:3000`；llms 内容的生产 origin 为 `https://webify.tools`。不混淆这三个地址。

## 11. 实际运行的测试命令及结果

| 命令 | 结果 |
| --- | --- |
| `pnpm test:sensitive-redaction` | 44/44 通过 |
| `pnpm test:unit` | 207/207 通过，含 catalog/Sitemap |
| `pnpm test:file-text` | 75/75 通过，已有 Word reader 回归 |
| `pnpm test:document-viewer-security` | 100/100 通过 |
| `pnpm test:analytics` | 5/5 通过 |
| `pnpm test:components` | 22/22 通过 |
| `pnpm test:geo` | 4/4 通过 |
| `pnpm lint` | 通过 |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过，Cloudflare Nitro 产物；工具链插件耗时提示不影响构建 |
| `scripts/sensitive-redactors.e2e.mjs` | Chrome 45 场景、125 布局状态、14 下载通过 |
| `scripts/sensitive-redactor-release.e2e.mjs` | Chrome 8 发布专项通过，真实大文件输出重开 |
| `scripts/sensitive-redactor-offline.e2e.mjs` | 从 file/text 两页独立准备，各 9 格式真实导出、重开、重扫通过 |
| `scripts/sensitive-redactor-format-audit.mjs` | 九格式 × redact-all/keep-one，共 18 输出，容器/结构/重扫通过 |
| `pnpm check:seo` | 190/190 页面、337/337 重定向、14/14 无效路由通过 |
| `pnpm check:geo` | 185/185 SSR 页面、125 facts 通过 |
| `pnpm check:llms`、`pnpm test:llms` | 生成一致、8/8 通过 |
| `git diff --check`、fixture SHA-256 | 通过 |
| `pnpm audit --prod --json` | **失败：61 项已有告警，未标记通过** |

浏览器脚本均使用实际 Google Chrome 156.0.8078.74。可复现命令：

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactors.e2e.mjs http://localhost:3001 docs/audits/sensitive-redactors-phase3-2026-10-31
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-release.e2e.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-format-audit.mjs
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs http://127.0.0.1:3002 docs/audits/sensitive-redactors-phase3-2026-10-31
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs http://127.0.0.1:3002 docs/audits/sensitive-redactors-phase3-2026-10-31/offline-from-text text
pnpm check:seo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-phase3-2026-10-31/seo-report.json
pnpm check:geo http://localhost:3001 http://localhost:3000 docs/audits/sensitive-redactors-phase3-2026-10-31/geo-report.json
pnpm check:llms
pnpm test:llms
```

曾遇到 dev 服务退出、组件 hydration 和文本起点离线缺少 adapter，未把失败运行标记通过：恢复 dev、修复代码后重跑相应检查。新启动的 dev 服务保留供查看；本任务的生产预览仅用于本地测试，没有部署。

本机命令日志已复制证据目录，按项目规则不纳入 Git；结构化报告、真实输出和截图保留。最终汇总：[validation-results.json](docs/audits/sensitive-redactors-phase3-2026-10-31/validation-results.json)。

## 12. Release Readiness 结论

**PASS — 可以发布的已验收功能：**

- 文本五类检测、真实实时结果、人工 Review/手动范围/Keep、类型相关替换、Copy/Clear 和取消。
- TXT/MD/LOG、JSON 值扫描和 CSV 的真实本地处理与有效导出。
- 经明确确认的 DOC→DOCX、DOCX 重建、XLS/XLSX 数据重建流程；只按第 4 节的 Partial 能力发布。
- 本地输入隔离、固定错误标识、XSS/文件边界保护、Worker/URL 生命周期、响应式和多语言、实际生产构建离线能力。
- 现有架构内的真实 SEO/FAQ/facts/Related Tools、Sitemap 与 llms 同步。

**WARNING — 可用但必须保留的限制：**

- 自动检测并非完整 DLP；无法保证所有隐私被识别。Keep/Partial Mask 有意保留数据，必须人工核查最终文件。
- JSON key 不脱敏；Office 非无损编辑；不支持 OCR/IPv6/全部供应商凭据/所有遗留 Office 变体；不支持区域被删除或拒绝，不能宣称完整文档清理。
- 本机 Chrome/viewport/样本性能不能代替全部浏览器、真实手机、原生 Office 和未知恶意文件认证。

**BLOCKER — 整站公开发布仍需解决的门槛：**

- 生产依赖审计未通过。须完成 61 项已有告警的独立修复与全站回归，或由发布负责人逐项完成有依据的风险处置；本报告不替代该处置，不给整站安全绿灯。
- 在真实发布候选上核对隐私响应头和托管统计/额外 SDK 配置，确认没有继承或注入能够观察敏感编辑区的第三方脚本。代码和本地生产预览已验证，外部托管配置尚未由本轮部署验证。

未发现修复后仍可复现的工具级严重功能/输出残留阻碍。上述 BLOCKER 不应被工具的 registry ready、功能测试通过或生成报告本身掩盖。没有自动发布，也没有宣称整站已无条件通过安全上线验收。
