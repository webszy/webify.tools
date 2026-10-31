# Sensitive Text Redactor / Sensitive File Redactor 测试报告

日期：2026-10-31。基线：`b23cb30`，包含本次尚未提交的修复。

结论：本次检查均通过，发现并修复 1 个文本复制反馈的异步竞态。文件工具未发现需修改的功能问题。测试使用虚构内容；没有部署。

环境：macOS 上的真实 Google Chrome `156.0.8078.74`，Playwright headless。开发服务为 `http://localhost:3001`，canonical 显式设为 `https://webify.tools`；生产构建使用 Wrangler `--local` 在 `http://127.0.0.1:3002` 预览。视口模拟不等同于实体移动设备测试。

## 1. 静态 review 与修复

检查了页面、共享脱敏组件、两个 composable、检测器、Worker、格式适配器、注册表、五语言文案与离线实现，并阅读组件、SEO、LLMS 规范。文件入口的最大 960px 居中布局符合规范。

**已修复：复制完成时可能错误更新已改变的输出。** 点击复制后，在剪贴板 Promise 完成前修改 Keep/Redact，输出会同步改变而 detection generation 不变。旧复制的成功反馈会把新输出标为“已复制”；旧复制的失败也可能覆盖新的审阅状态。

- `app/composables/useTextRedaction.ts`：复制成功/失败同时核对 generation 和实际输出值；审阅决定改变时清除复制反馈与计时器；后续复制成功时清除旧计时器。
- `scripts/sensitive-redactor-interactions.e2e.mjs`：新增分页、真实剪贴板、手动规则、HTML 注入、编码保持、多语言错误布局和异步复制回归；显式关闭测试 context 和浏览器。
- 本目录新增报告、日志、截图、虚构下载样例，以及 `verify-discovery.mjs`。
- 无依赖、lockfile、工具注册或翻译改动。通过生成流程确认 `public/llms.txt` / `public/llms-full.txt` 已同步，生成结果无 diff。

复现证据：[修复前结果](interaction-chrome-report.before-fix.json)、[失败断言](interactions-before-fix.log)、[修复前截图](interaction-failure-before-fix.png)。复测证据：[dev 交互报告](interaction-chrome-report.json)、[dev 日志](interactions-e2e.log)、[生产构建交互报告](production-interactions/interaction-chrome-report.json)。dev 最终版本覆盖 7 组场景，包含真实剪贴板正向检查；生产构建覆盖 6 组场景，包含复制成功/失败竞态。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `pnpm lint` | 通过 | [lint.log](lint.log) |
| `pnpm typecheck` | 通过 | [typecheck.log](typecheck.log) |
| `pnpm build` | 修复后通过 | [build.log](build.log) |
| `pnpm test:sensitive-redaction` | 44/44 | [redaction-tests.log](redaction-tests.log) |
| `pnpm test:unit` | 207/207，含 i18n catalog 和 Sitemap 测试 | [unit-tests.log](unit-tests.log) |
| `git diff --check` | 通过 | 最终工作区检查 |

## 2. 安全与隐私

检查了扩展名与真实格式、编码、10 MiB 输入限制、JSON 深度与位置元数据限制、CSV 公式前缀、ZIP/OLE 解压及结构上限、XML 实体拒绝、Office 重建白名单、导出后复验、超时与 Worker 终止，以及固定错误标识。未新增或变更依赖，不涉及新服务端处理接口。

浏览器验证结果：

- 文本输入和规则调整没有发起 API 请求；测试中的文件名、内容标记没有出现在网络请求、浏览器存储、cookie 或 URL 中。
- 两工具路由没有 GA 脚本、tool-open pixel 或第三方请求；从普通页面进入时创建新文档，丢弃之前页面中的第三方脚本。
- 实际输入 `<img ... onerror=...>` 与含 HTML 的自定义替换保持为文本，没有执行事件或创建图片节点；`$&` 等替换内容按字面输出。
- Office 加密、损坏、伪造格式与无效编码被拒绝，下载保持禁用；没有把原始文件当作结果下载。
- 取消、替换、重置释放 Worker / Blob URL；重复下载复用一个 URL；迟到任务不覆盖新状态。
- 离线缓存只保存静态应用资源和无用户内容的公共页面，未缓存测试输入或输出。

证据：[Chrome 主报告](chrome-report.json)、[发布场景报告](release-chrome-report.json)、[交互报告](interaction-chrome-report.json)、[离线报告](offline-from-file/offline-report.json)。这些结论来自本次本地检查，未验证线上托管层的运行配置。

## 3. Chrome 功能与响应式

主脚本 45 组场景、发布场景脚本 8 组场景均通过。主脚本完成五语言 × 五视口的 125 组布局/状态检查，保留 18 张截图；宽度为 1440、1366、768、390、320px。初始、成功和适用的失败状态无横向溢出，长文件名可容纳，关键按钮在滚动后可点击且未被 Dock / 页头遮挡。

文本：实时检测邮箱、电话、IPv4、Luhn 卡号及凭据；类型选择；Keep/Redact、全部选择；部分掩码与自定义替换；Unicode 手动选区；全部关闭检测器后仍可手动脱敏；输入变化清除旧选区；真实剪贴板；清空；长文本 Worker 与旧任务取消；101 项分页保留第二页决定；无效替换错误和恢复。

文件：真实选择、拖放、替换、同文件重选；扫描、位置与掩码审阅、保留决定、兼容性确认、应用、预览和主动下载；移除、重置、立即取消后重扫；空文件、超限文件、损坏 JSON/CSV/Office、错误编码、加密 DOC/DOCX/XLS/XLSX；错误后恢复。UTF-16LE BOM 与 CRLF 的实际下载逐字核对通过。

| 输入 | 下载验证 |
| --- | --- |
| TXT / MD / LOG | 原格式；编码、BOM、换行与内容复核 |
| JSON | 可重解析；未修改结构、数值表示与精度保持 |
| CSV | 可重解析；单元格引用及公式前缀防护 |
| DOC | 用户确认后输出真实 DOCX；重新解析正文 |
| DOCX | 重建为仅允许的 3 个包内文件；重解析正文、表格与基本格式；无原始附加隐私载体 |
| XLS / XLSX | 输出可重新读取；包含隐藏工作表；保留支持的基本数据类型与位置，移除公式/批注/链接等附加内容 |

格式专项对每种输入分别测试全部脱敏与保留一个命中，共 18 份输出。重新扫描的剩余命中分别为 0 和 1。[格式报告](format-audit.json)、[格式日志](format-audit.log)。

大文件验证：12,000 行 CSV、8 张工作表的 XLSX（包含隐藏和非常隐藏表）、2,000 段 DOCX 均完成扫描、导出、重新打开；本次主线程采样最大间隔为 50–59ms，性能数值仅代表当前机器及样例。[详细数值](release-chrome-report.json)。

离线功能使用生产构建验证，从文件页和文本页分别准备缓存后断网重载；两次均成功处理全部 9 种文件格式，并验证文本页切换及长文本 Worker。[文件入口](offline-from-file/offline-report.json)、[文本入口](offline-from-text/offline-report.json)。本地预览依据 [Cloudflare 本地开发文档](https://developers.cloudflare.com/workers/local-development/) 和项目安装版本的 `wrangler dev --help`，显式使用 `--local`。

关键截图：[桌面文本](en-text-1440.png)、[桌面文件](en-file-1440.png)、[320px 中文文本错误](zh-cn-text-error-320.png)、[390px Office 下载](office-download-390.png)、[Office 确认](office-review-confirmation-1366.png)。其余语言 320px 全页截图保存在本目录。

## 4. 五语言翻译

按 `supportedLocales` 检查 en、zh-cn、zh-tw、ja、es 的名称、SEO、说明、检测规则、表单、状态、错误、预览、下载、限制、FAQ 和无障碍标签。catalog 测试通过；浏览器逐语言验证功能、实际错误、语言切换和窄屏布局，没有发现缺失 key、空翻译、非预期英文回退或占位符问题。本次修复未增加用户文案。

新增回归额外检查每种语言的文本错误，在 1440/768/390/320px 无横向溢出，Retry 可点击。[交互证据](interaction-chrome-report.json)。

## 5. SEO / GEO / Sitemap / llms

保留 dev 服务，按顺序执行以下命令，全部通过：

```sh
pnpm check:seo http://localhost:3001 https://webify.tools docs/audits/sensitive-redactors-review-2026-10-31/seo-report.json
pnpm check:geo http://localhost:3001 https://webify.tools docs/audits/sensitive-redactors-review-2026-10-31/geo-report.json
pnpm check:llms
pnpm test:llms
```

- SEO：190/190 页面/语言组合、337/337 重定向、14/14 非法路由；185 个 Sitemap URL 对照实际 canonical、robots、hreflang 通过。两个工具保持独立搜索意图及各语言 Title / Description / H1、OG。
- GEO：185/185 SSR 页面/语言组合，125 个已就绪工具事实区块；正文使用说明、限制与 JSON-LD 一致。
- `check:geo` 通过生成流程同步 llms；`check:llms` 确认字节级最新；`test:llms` 8/8。
- 实际请求 `/sitemap.xml` 返回 200，有效 XML，185 个唯一 URL 与注册表和 llms-full 完整 canonical 清单一致；包含两个工具的全部 10 个语言 URL。
- `/robots.txt` Sitemap 地址正确；实际请求 `/llms.txt` 与 `/llms-full.txt` 均为 200、UTF-8 文本，与源文件和本次 `.output/public` 内容逐字节一致。
- llms 简要索引的 43 个目标均在已验证清单或已请求资源中；逐语言首页和 Privacy 分类页面均链接到两个工具。

证据：[SEO](seo-report.json)、[GEO](geo-report.json)、[发现入口和文件返回](discovery-report.json)、[SEO 日志](seo.log)、[GEO 日志](geo.log)、[llms 检查](check-llms.log)、[llms 测试](llms-tests.log)。

## 复测入口与功能边界

浏览器脚本使用仓库 TypeScript loader，最后一个参数是证据目录：

```sh
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactors.e2e.mjs http://localhost:3001 <evidence-dir>
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-release.e2e.mjs http://localhost:3001 <evidence-dir>
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-interactions.e2e.mjs http://localhost:3001 <evidence-dir>
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-format-audit.mjs <evidence-dir>
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs http://127.0.0.1:3002 <evidence-dir> file
node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/sensitive-redactor-offline.e2e.mjs http://127.0.0.1:3002 <evidence-dir> text
node --experimental-transform-types --import ./scripts/alias-register.mjs docs/audits/sensitive-redactors-review-2026-10-31/verify-discovery.mjs http://localhost:3001
```

现有功能边界已与页面说明核对：检测为启发式，仅 IPv4，不含 OCR；JSON 属性名不脱敏；Office 为有限格式重建，复杂排版及不支持对象会被移除，DOC 转 DOCX。测试不构成识别所有隐私内容的保证。本次没有未完成的必需本地检查；线上环境和其他浏览器不在本次已验证范围内。
