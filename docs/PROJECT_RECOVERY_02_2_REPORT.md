# Webify Recovery 02.2 · Document Metadata Remover 可靠性修复

验收日期为 2026-12-26（Asia/Shanghai）。结论适用于本地工作区及其构建产物。测试输入仅使用非敏感合成文档，站点验收请求均发往本机。

## 1. Executive Summary · 结论

**REC-003 和 REC-004 在本地验收通过。** 普通 SheetJS XLSX 可读取、清理、校验、下载并重新打开。宏相关成员、实际生效的宏类型或宏关系仍会阻止输出。加密 PDF 返回 `encrypted`，损坏 PDF 返回 `invalidPdf`。没有尝试解密。

原有 28 项测试从 23 项通过恢复至全部通过。新增 7 项 XLSX 和 5 项 PDF 回归，合计 40/40。原 Chrome 脚本在开发版、构建版各从头完成 18 项流程和 120 个布局状态。原脚本保存 18 份下载件，补充矩阵另存 180 份，独立解析器对 198 份文件的复核全部通过。未改共用解析器、依赖、页面布局、下载流程或线上配置。

## 2. Repository Baseline · 仓库基线

| 项目 | 开始状态 |
|---|---|
| 仓库与分支 | `webify.tools` 的 `main` |
| HEAD | `c819906975d727497bbc542d550bcebd9a800900` |
| 远端跟踪引用 | 与本地已有 `origin/main` 相同，左右独有提交均为 0。本轮未联网刷新引用 |
| 工作区 | 无已跟踪文件改动，无暂存项。`git ls-files -u` 为空。已有未跟踪的 `.openidea/`、`docs/PROJECT_RECOVERY_01_REPORT.md`，均保留 |
| 工具链 | Node.js 24.18.0、pnpm 11.24.0、Nuxt 4.5.2、Wrangler 4.114.0、Google Chrome 159.0.8154.113 |
| 测试边界 | Nuxt dev 位于 `http://127.0.0.1:43138`，构建产物由 `wrangler dev --local` 在 `http://127.0.0.1:8787` 提供。本地持久化状态单独存放，真实广告、统计和外联请求被禁用或拦截 |

已核对 `AGENTS.md`、Recovery 01 第 16、17、27 节、页面组件与 SEO 规范、LLMS 生成说明。通过 CodeGraph CLI 和当前源码复核文档处理目录下的引擎、OOXML、PDF、XML、类型、任务、Worker、夹具和测试，并检查公共 PDF 信息读取、Office ZIP 校验、页面、组合函数、注册、五语目录及原 E2E 脚本。当前会话未提供 CodeGraph MCP 接口。

本轮证据根目录为 `.cache/project-recovery-02-2/`，下文证据路径均相对该目录。它由 Git 忽略，报告内直接列出验收方法、数据与限制。原审计报告 SHA-256 为 `8ee8ecf86b6e9d216770ac0b9bc7cbecafebad2fbc0e8c853fc22fe54ac3aa32`，复核未变。

## 3. Before / After Test Results · 前后对照

首次运行 `pnpm test:document-metadata` 时还没有改代码。原始失败与 Recovery 01 逐项相同，未修改既有断言或测试预期。

| 阶段 | 总数 | 通过 | 失败 | 跳过 |
|---|---:|---:|---:|---:|
| 修复前，`before.log` | 28 | 23 | 5 | 0 |
| 仅完成 Office 处理修改，`office-first.log` | 28 | 27 | 1 | 0 |
| 两项修复后的原有测试 | 28 | 28 | 0 | 0 |
| 新增回归 | 12 | 12 | 0 | 0 |
| 最终整套，`test:document-metadata.log` | 40 | 40 | 0 | 0 |

| 原失败项 | 修复前 | 修复后实际断言 |
|---|---|---|
| XLSX 常规读取和清理 | `macros` | 读取真实属性并清理，原件不变，结果为 `verified` |
| XLSX 独立重开 | `macros` | SheetJS 重开，工作表、公式、缓存值、批注、隐藏内容和属性符合预期 |
| 多格式与无可清除字段 | 遇 XLSX 中止 | PDF → DOCX → XLSX → PPTX → DOCX → PDF 全程通过，再次处理清洁文档时移除数为 0 |
| 输出变更检测 | XLSX 基准文件先被拒绝 | 能读取但内容被改的 Office、页面尺寸被改的 PDF 和无效输出均被拦截 |
| 加密 PDF 分类 | `invalidPdf` | `encrypted`，同组后续的签名、合规和 XMP 负例也执行通过 |

| 命令 | 最终结果 | 核验内容 |
|---|---|---|
| `pnpm lint`、`pnpm typecheck`、`pnpm build` | 均退出 0 | 首次 lint 发现新测试使用动态键删除，改为明确的路径字面量后重跑通过。构建有分块大小和插件耗时提醒 |
| `pnpm test:document-metadata` | 40/40 | 引擎、公开错误、输出保真与 Worker 生命周期 |
| `pnpm test:document-metadata:browser` | dev 和 Worker 各 18/18，退出 0 | 参数、实际下载与负例见第 10–12 节 |
| `pnpm test:pdf` | 26/26 | 现有 PDF 与拆分套件 |
| `pnpm test:unit`、`pnpm test:components` | 238/238、24/24 | 含语言目录、插值与共享组件 |
| `pnpm test:document-viewer`、`pnpm test:document-viewer-security` | 125/125、100/100 | 后者与前者有重叠，未累加为独立测试数 |
| `pnpm test:sensitive-redaction` | 隔离副本 44/44 | 主树缺少 `sample.log`。按现有生成器用合成 `source.txt` 转 CRLF、UTF-16LE 加 BOM，仅在测试副本补齐。356 B，SHA-256 与清单的 `ac90c2237d1beaacc35ebcf5de5bb0c1684504e917cf55ae552a2a6bda4cd8a2` 一致 |
| `pnpm check:seo`、`pnpm check:geo`、`pnpm check:llms`、`pnpm test:llms` | 按顺序全部通过 | 五语 FAQ 变更触发，详见第 12 节 |

## 4. REC-003 Root Cause · XLSX 误判原因

`fixtures.ts` 的 `fixtureXlsx()` 使用 SheetJS CE 0.20.3。其 15 个 ZIP 成员中没有 .bin、VBA 项目或宏表，三个关系文件中也无宏引用。`[Content_Types].xml` 仍有以下扩展名默认映射。

```xml
<Default Extension="bin" ContentType="application/vnd.ms-excel.sheet.binary.macroEnabled.main"/>
```

旧版 `ooxml.ts:81` 在收集声明时即对每个 ContentType 运行宏检测。此时尚未判断有没有部件使用该类型。四项失败都在这个入口抛出 `macros`。原输出校验测试甚至没有机会改动工作表并比较输出。

## 5. XLSX Fix Implementation · 实现

`app/processing/document-metadata/ooxml.ts` 的 `openOffice()` 继续复用 `readOfficeZip()`、`parseMetadataXml()` 和 `resolvePart()`。

1. 仍先对真实成员路径检查 VBA、宏表、签名及路径异常，解析 XML、VML 和关系文件。收集默认映射与部件覆盖时验证命名空间、结构、类型、重复项和目标。原有数字签名声明仍直接拒绝。
2. 遍历包内每个实际部件，包括没有关系指向的成员。先用该路径的 `Override`，再用文件扩展名小写对应的 `Default`。缺少有效类型时停止。把原宏检测应用于生效类型，未使用的宏默认映射可以保留。没有按生成器或 .bin 后缀放行。
3. 从有效类型统计主部件，仍要求唯一主部件有与格式匹配的显式声明、根关系和 XML 根元素。关系类型独立检查宏与签名。工作簿的工作表关系 ID 须对应可解析的内部工作表、图表工作表或对话表关系。缺失、引用不存在的目标、重复 ID 或非法模式均不能输出。
4. `cleanOffice()` 和 `verifyOfficeStructure()` 继续分别清理支持的属性并重开原件与输出。清理范围、ZIP 写出方式、非属性部件逐字节比较及保留属性检查不变。

## 6. XLSX Security Regression · 正常及安全回归

`engine.test.ts` 新增以下 7 个测试。一个测试中的多组输入按一个测试计数。负例只包含无执行能力的 XML、虚构关系和占位字节，没有真实宏指令或宏执行。

| 新增测试 | 样本与实测结果 |
|---|---|
| 1. 未使用的默认类型 | SheetJS 单表，断言确有 bin 默认声明并无 .bin 成员。清理后日期、数值和文本保持，原件不变 |
| 2. 有效覆盖 | 合成打印设置部件有明确的非宏类型，覆盖默认类型。清理成功，部件原样保留 |
| 3. 生效默认类型和高风险成员 | 未引用的 .BIN、VBA 项目与数据、国际宏表目录、由 .data 默认映射命中 VBA 的成员均返回 `macros` |
| 4. 主部件与普通路径上的宏类型 | 宏启用主工作簿、普通表路径上声明的 XLM 或 VBA 类型均返回 `macros` |
| 5. 独立关系与签名 | 对普通路径增加 VBA、XLM、国际宏表关系均返回 `macros`。签名关系和签名类型返回 `signed` |
| 6. 不可靠的内部关系 | 不存在的目标、越界路径、非法编码、外部地址伪装内部目标、重复或缺失 ID、外部工作表、丢失工作簿或根关系均返回 `unsafeOffice` |
| 7. 声明冲突及未知类型 | 大小写重复默认映射、空白类型、嵌套声明、重复或悬空覆盖、无类型部件均返回 `unsafeOffice` |

原负例继续覆盖 Office 加密容器、错误扩展名、重复主部件、XLM 路径、签名目录、异常 ZIP、目录穿越、重名、CRC 损坏、压缩率或条目数超限、非法 XML、DTD 与外部实体、XInclude、嵌套和属性数量限制。测试检查拒绝结果，未调用 Office 执行任何内容。这里验证的是工具的包结构和声明保护，未开展通用恶意文件检测。

## 7. REC-004 Root Cause · 加密 PDF 分类原因

`pdf-lib` 锁定在 1.17.1。分别用旧 `fixturePdf({ encrypted: true })` 的 Encrypt 声明和 pypdf 正常生成的密码保护文件触发严格加载。两者异常的 `name` 与 `constructor.name` 均为 `Error`，`instanceof EncryptedPDFError` 为 false，完整消息与库自身 `new EncryptedPDFError().message` 相等。旧分支只判断实例，最终落到 `invalidPdf`。两种输入始终被拒绝。原始对照见 `pdf/classification-before.txt` 和 `pdf/classification-after.txt`。

## 8. PDF Error Classification Fix · 分类与测试

只改 `app/processing/document-metadata/pdf.ts` 的 `openMetadataPdf()` 异常分支。已有 `MetadataError` 直接保留。优先识别库的异常实例，兼容分支要求异常是 Error 且完整消息与库的加密异常逐字相等。其他解析失败仍映射到 `invalidPdf`。未采用模糊匹配，Worker 仅向 UI 返回固定错误码。

加载仍为 `updateMetadata: false`、`ignoreEncryption: false`、`throwOnInvalidObject: true`。PDF 文件头、Encrypt、签名、页数与对象数、PDF/A 与 PDF/X、XMP、共享引用和输出重读校验均保留。

| 输入 | 结果 |
|---|---|
| 普通两页 PDF | 成功，清除 20 个受支持字段，保留正文、表单和批注 |
| 原有 Encrypt 夹具、真实密码保护合成 PDF | 均为 `encrypted`，拒绝输出 |
| 损坏 PDF、正文包含加密相关词的损坏对象 | `invalidPdf` |
| 空文件、文件超过 10 MiB | 分别为 `empty`、`tooLarge` |
| 签名、签名字段 | `signed` |
| PDF/A 或 PDF/X 声明 | `compliance` |
| 不支持的 XMP、含危险声明的 XMP | `unsupportedXmp` |
| 页数、对象数或解压后的 XMP 超限 | `tooLarge` |
| 内容共享元数据引用 | `invalidPdf`，防止删除内容引用 |

`pdf.test.ts` 新增 5 项。① 密码保护 PDF 的检查与清理都在进入清理阶段前停止，原件不变。② 实际损坏对象中包含 “is encrypted” 仍归损坏。③ 模拟普通解析异常中仅嵌入完整加密消息，仍归损坏，同时锁定加载选项。④ 2,001 页超限。⑤ 数组内 100,000 个直接对象加上文档其他对象超限。第 ③ 项是异常适配层测试，实际文件检查另有独立样本。

持久化新夹具为 `app/processing/document-metadata/fixtures/password-protected.pdf`，974 B，SHA-256 为 `ac1424cdc65fae3b21c62a418e66f019554426f06f910e2b5dd816270fbc1c0b`。用 pypdf 6.21.4 的 `PdfWriter` 创建 PDF 1.6、612 × 792 单页空白文档，调用 `encrypt("webify-test-only", algorithm="AES-128")` 后保存。该口令仅用于生成公开测试样本。`PdfReader(strict=True).is_encrypted` 为真。未解密，无需在项目中安装 Python 依赖。其余 XLSX 负例由现有工厂和测试代码在内存构造。

## 9. Shared Module Impact · 共享模块影响

- `app/processing/pdf/info.ts` 的私有 `isEncryptedCause()` 使用异常名或消息中的短语匹配。其通用加载器未指定本工具所需的严格对象解析选项。因此保留文档工具自己的加载和精确分类，未抽取或修改公共方法。Merge PDF、Split PDF 等调用方逻辑未变。
- `app/processing/redaction/file-adapters/archive.ts` 保持原样。Office 处理变化仅影响本工具的 DOCX、XLSX、PPTX，三种格式均已重跑。没有变更 Sensitive File Redactor 的离线功能。
- 页面、FilePicker、Dockbar、组合函数、任务取消和下载逻辑、统计广告、MCP 契约、路由、依赖与锁文件均未改。现有五语错误信息可以区分加密、损坏、宏和签名。仅修正 Excel FAQ 中已经失效的误报解释，详见第 12 节。

## 10. Document Integrity Verification · 实际文档完整性

### 独立 XLSX 回读与内容变更对照

Python 3.12.14 的 openpyxl 3.1.5 生成四表工作簿，另用标准库 zipfile、ElementTree 分别构造无可移除属性、仅增加未使用 bin 默认类型的对照。SheetJS CE 0.20.3 生成单表和仓库 `app/processing/document-metadata/fixtures.ts` 的 `fixtureXlsx()` 双表样本。两个 SheetJS 包原生带此未使用声明。五份均无 .bin 成员、VBA 或宏表及宏关系。以下为直接调用主仓库引擎的磁盘读回结果，浏览器下载另计。摘要取本轮 SHA-256 前 16 位。

| 输入 | 表 / 非空单元格 | 原件 → 产物（B） | 原件 → 产物摘要 | 移除属性 | 非属性部件逐字节一致 |
|---|---:|---:|---|---:|---:|
| openpyxl 原生 | 4 / 22 | 9,873 → 27,358 | `cf33d9fa0a38c69a` → `6d9bf92c498a0d19` | 13 | 16/16 |
| 仅附加未用 bin 默认声明 | 4 / 22 | 9,903 → 27,454 | `2044d0edf12fc95f` → `32bfe30f987090bb` | 13 | 16/16 |
| 移空三个文档属性根元素的子节点 | 4 / 22 | 9,468 → 27,496 | `7e1a38aa97036d0c` → `09295a7cdea7b31c` | 0 | 16/16 |
| 仓库 fixtureXlsx() | 2 / 8 | 20,832 → 19,976 | `c75d0e44ad1a16de` → `51d8994611e2ccc1` | 12 | 12/12 |
| 独立生成的单表 SheetJS | 1 / 4 | 16,027 → 15,906 | `cd8bce78d3ec1549` → `cdadb867d1e682f7` | 3 | 8/8 |

- **原件与重新打开**　通过 `readDocumentFile`、`inspectDocument`、`removeDocumentMetadata`，五份状态均从 removing 进入 verifying，最终为 verified。输入缓冲区与磁盘原件保持原有字节。输出先落盘，再用 openpyxl 和 SheetJS 分别解析，与输入逐表、逐单元格对照。
- **内容与结构**　四表样本顺序为 Data、Summary、Lookup、Archive，后两表分别为 hidden、veryHidden。3 条公式含跨表求和，2 个日期含闰日时间，2 条批注的作者与正文、数值、布尔值、中文文本、数字格式、冻结窗格、筛选及合并范围均相同。SheetJS 双表的 Main!B2 公式 `=A2*2` 及缓存值 84、A2 批注和 Hidden 表数据均保留。未调用电子表格应用重算公式。
- **清理边界**　5 份包的成员集合不变，解压后的非文档属性部件 68/68 逐字节一致。使用独立 XML 解析确认支持移除的核心、扩展及自定义属性均已清除。保留 SheetJS 的 HeadingPairs、TitlesOfParts。无可清除属性样本的三个属性部件也完全相同。输出变大源自 `cleanOffice` 采用 ZIP 存储模式。
- **反向验证**　对每份结果另存一个变体，只改首张表的一条公式（`=B2*C2` 改为 `=B2*C3` 或 `=A2*2` 改为 `=A2*3`），重新打包并更新 CRC。五份仍能由 openpyxl 打开且通过 `inspectDocument`，对照原件执行 `verifyDocument` 全部返回 `verificationFailed`。

### 两套 Chrome 产物的独立回读

**18/18 通过。** 按 `scripts/document-metadata.e2e.mjs` 的下载清单，与每轮实际文件逐项核对。Nuxt dev 与构建版 Worker 各保存主流程四种格式及五语长文件名 PDF，共 9 份。资源释放场景中未另存的点击不计入实物数。两轮共 8 份磁盘原件与另行调用同一批合成夹具函数两次所得的对照逐字节相同。下列检查直接读取 Chrome 保存的文件，未调用产品的检查或验证函数。两环境对应输出的 SHA-256 完全相同，表中列前 16 位。

| 格式与独立解析器 | 通过 | 每份原件 → 输出（B） | 输出摘要 | 复核结果 |
|---|---:|---:|---|---|
| PDF · pypdf 6.21.4 | 12/12 | 4,556 → 3,037 | `e22923296428871d` | 严格解析。Info 的 10 项及压缩 XMP 包均删除。两页文字、页面框、旋转 0°/90°、图片、表单值、批注和文档 ID 保留。排除目标元数据后 14 个对象结构一致，5 个流的原始与解码字节均一致 |
| DOCX · python-docx 1.2.0 | 2/2 | 7,802 → 6,574 | `7525620e09badb54` | 标题、表格、图片、批注与修订插入内容、作者保持。移除 20 个属性，7/7 个非文档属性部件字节一致 |
| XLSX · openpyxl 3.1.5 | 2/2 | 20,832 → 19,976 | `c9c0720d507065ea` | 两张表顺序、隐藏状态、单元格值、批注、公式和缓存值均相同。移除 12 个属性，12/12 个非文档属性部件字节一致 |
| PPTX · python-pptx 1.0.2 | 2/2 | 12,527 → 11,299 | `d5e571c7f0ee4dea` | 单张幻灯片、文字、图片、布局、母版、主题与关系一致。移除 20 个属性，12/12 个非文档属性部件字节一致 |

Office 包另验 CRC、成员集合、XML、内部关系目标及保留的扩展属性子树。上述 XLSX 与独立引擎实验的同夹具输出摘要不同，逐字节定位到 15 个成员在本地头和中央目录的 30 个 DOS 时间字节。Node 以 UTC 运行写入 12:00，Chrome 写入 20:00。15/15 个解包部件含三份属性 XML 均完全相同。

### 补充矩阵下载的二次复核

两环境另有 180 份已落盘的下载件，全部由 openpyxl 3.1.5 和 pypdf 6.21.4 独立复核。每个环境的 16 份输入摘要未变，70 份 XLSX 非属性部件逐字节相同，工作表顺序、可见性、公式、已有缓存值与批注均保持。20 份 PDF 的两页尺寸、旋转、内容流和表单值保持，Info 和 XMP 已清空。两环境的 90 对同名产物 SHA-256 逐对一致。见 `matrix/reread.json`。

## 11. Browser E2E Results · 浏览器全流程

用原始 `scripts/document-metadata.e2e.mjs` 从头执行两轮，保留其全部断言。下列命令中 `$E` 指本轮新建的证据根目录，两个服务分开启动。证据目录须选用新目录，避免覆盖既有测试件。测试时使用隔离的 Chrome 上下文和临时目录，通过本地预加载脚本限制外联、拦截计数接口并记录事件。运行期关闭真实统计，Wrangler 的 D1 绑定仅使用本地状态。命令列出项目入口，实际环境另设 `NUXT_PUBLIC_SITE_URL=https://webify.tools`、`NUXT_PUBLIC_GA_MEASUREMENT_ID=disabled`、`NUXT_SERVER_API_ENABLED=false`。浏览器测试以 `NODE_OPTIONS=--require=$E/guard.cjs` 加载隔离脚本，每轮的 `AUDIT_NET` 和 `TMPDIR` 分别指向对应目录下的 `network.log` 和 `tmp/`。

```sh
pnpm dev --host 127.0.0.1 --port 43138 --no-fork
pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8787 --inspector-port 9297 --persist-to "$E/worker-state" --var NUXT_PUBLIC_GA_MEASUREMENT_ID:disabled --show-interactive-dev-session=false
pnpm test:document-metadata:browser http://127.0.0.1:43138 "$E/e2e-dev"
pnpm test:document-metadata:browser http://127.0.0.1:8787 "$E/e2e-worker"
```

| 正式验收 | Nuxt dev | 本地构建 Worker |
|---|---:|---:|
| 原脚本流程 | 18/18 | 18/18 |
| 原脚本布局状态与截图 | 120 | 120 |
| 原脚本下载件保存、重读、校验 | 9/9 | 9/9 |
| 补充矩阵的独立浏览器上下文 | 20/20 | 20/20 |
| 补充界面检查 | 235/235 | 235/235 |
| 补充下载与回读 | 70 XLSX、20 PDF | 70 XLSX、20 PDF |
| 补充切换语言后同节点、下载字节一致 | 20/20 | 20/20 |
| 补充 Worker 终止、Object URL 撤销 | 355/355、70/70 | 355/355、70/70 |
| 补充外联、含合成标记的请求或日志、非 GET/HEAD 请求、页面或控制台错误 | 均 0 | 均 0 |

每个主流程均经过选择 → 实际 Worker 读取 → 显示元数据 → 确认清理 → 输出校验 → 下载事件 → 保存到磁盘 → 重读。原脚本每环境有 11 次下载事件，其中 2 次专查 URL 释放，未计入落盘统计。正式两轮及补充矩阵共 **198 份**落盘文件，未重复计入预跑或诊断轮次。

**Result Validity 实测**

- PDF、DOCX、XLSX、PPTX 连续处理没有交叉使用旧文件。重选同一文件、替换、错误重试、单文件拖放、多文件拒绝、空文件和超限输入均得到预期状态。带 HTML 的合成元数据只显示文本，未生成图片节点。
- 每个语言和宽度组合都先生成可下载结果，再分别换成密码保护 PDF、损坏 PDF、带宏类型部件的 XLSX。合计 120 次带有效旧结果的失败替换。替换时同步点击旧按钮，错误出现后再次触发旧节点，均无旧下载事件。失败后重新处理正常 PDF 和 XLSX，落盘重读成功。
- 原脚本暂停请求后取消并替换。补充用例在已有有效结果时重新发起清理，延迟 Worker 成功消息，取消后再放行迟到消息。结果和下载入口没有恢复，重新执行才能产生新结果。换语保留有效结果，切换前后 SHA-256 相同。重置及离开页面后无存活的任务 Worker 或下载 URL。
- 两个环境的原脚本各在本地拦截 12 次计数像素、1 次统计批量请求。补充矩阵各拦截 40 次统计调用。检查了请求、页面异常、控制台及补充矩阵的 WebSocket 发送内容，未发现合成文件名、正文或元数据标记外传。此结论限定于测试路径。

正式记录见 `e2e-dev/report.json`、`e2e-worker/report.json`、对应的 `run.log` 与 `network.log`。补充验收见 `matrix/dev-final/results.json`、`matrix/worker-final/results.json` 与 `matrix/summary-worker-final-dev-final.json`。独立回读证据见 `downloads/captured-nwx1t6xt/evidence.json`、同目录的 `timestamp-check.json` 及 `openpyxl/audit-gb0weyid/evidence.json`。

## 12. Localization and Responsive Verification · 五语和响应式

`app/config/locales.ts` 当前支持 en、zh-cn、zh-tw、ja、es。两环境都覆盖 1440、768、390、320 px。各宽度下单上传入口实测依次为 960、720、342、272 px，水平居中。

- 原脚本每个组合检查初始、损坏提示、读取中、清理中、验证中和验证成功 6 个状态，另验长文件名与实际语言切换。每环境保留 120 张截图。
- 补充矩阵每个组合覆盖初始、正常 XLSX 读取、清理成功、加密、损坏、宏、恢复、取消及切换语言共 9 个状态。1440 px 各语言另验 11 项，包含原加密夹具、VBA 占位部件、签名、合规、XMP、带加密词的破损输入、空文件、超限及三份 openpyxl 对照。无可移除属性时清理按钮禁用且无下载。每环境合计 20 × 9 + 5 × 11 = 235 项，保留 91 张补充截图。
- 核对目标语言、标题、错误、清理与下载按钮、状态提示。工作区未发现原始翻译键、非预期回退、横向溢出、主要控件裁切或稳定状态下错误提示遮挡。首轮 Worker 补测有 4 个 320 px 组合在换语首帧命中了正在退出的语言菜单。保留该轮记录，待菜单节点消失后复核命中点和按钮位置，再实际下载。5 个窄屏起点复验及两环境全量复跑均通过。未修改菜单或 Dockbar。
- 关键截图可查看 `matrix/worker-final/screens/zh-cn-320-encrypted.png`、`zh-cn-320-switched.png` 和 `matrix/dev-final/screens/es-320-macros.png`、`ja-320-invalidPdf.png`、`zh-tw-390-recovered.png`。

**FAQ 与发现入口。** 修复前的五语 Excel FAQ 把二进制工作簿的声明本身解释为宏提示原因。修复后会误导用户，因此只将该处改成实际宏相关部件或引用会阻止处理。没有增删界面键或改变搜索意图。通过 `pnpm generate:llms` 更新全文，`public/llms.txt` 字节未变。

`pnpm check:seo` 和 `pnpm check:geo` 使用开发地址及预期 canonical 源 `https://webify.tools`。SEO 通过 303/303 页面语言组合、512/512 重定向、14/14 无效路径和 295 个 Sitemap URL。GEO 通过 295/295 页面及 220 份工具说明。`pnpm check:llms` 通过，`pnpm test:llms` 9/9。另在两个本地服务各请求五语工具页，验证 FAQ 可见正文、JSON-LD、canonical 与生成文本。两端 Sitemap、robots、两份 llms 均返回 200。XML 解析成功，robots 指向正确，完整 295 个 URL 无重复且清单一致，简版 65 条链接均在有效清单或对应发现文件中。两份文本经 UTF-8 严格解码并与磁盘逐字节比对。证据见 `check:seo.json`、`check:geo.json` 和 `discovery.json`。

## 13. Modified Files · 修改文件与 Git Diff Summary

| 文件 | 状态 | 改动 |
|---|---|---|
| `app/processing/document-metadata/ooxml.ts` | +33 / −19 | `openOffice()` 解析有效映射、核验主部件及关系 |
| `app/processing/document-metadata/pdf.ts` | +4 / −1 | `openMetadataPdf()` 精确分类 |
| `app/processing/document-metadata/engine.test.ts` | +102 | `editXlsx()` 和 7 项 XLSX 回归 |
| `app/processing/document-metadata/pdf.test.ts` | 新增 50 行 | 密码保护、损坏与资源边界 5 项测试 |
| `app/processing/document-metadata/fixtures/password-protected.pdf` | 新增 974 B | pypdf 生成的单页空白测试夹具 |
| `app/i18n/document-metadata.ts` | +5 / −5 | `documentMetadataCopy` 五语 Excel FAQ 第 3 问（键 2） |
| `public/llms-full.txt` | +5 / −5 | 生成器同步以上五处回答 |
| `docs/PROJECT_RECOVERY_02_2_REPORT.md` | 新增 | 本报告 |

`git diff --stat` 统计已跟踪的 5 个文件，共 +149 / −30。表中另列本阶段 3 个新增未跟踪文件，避免漏掉测试和夹具。暂存区为空，`git diff --check` 通过。未把原有的未跟踪文件计入本轮变更。

## 14. Remaining Issues · 剩余事项与边界

- 两项缺陷在本轮样本中均已解决，必跑命令全部完成。首次 lint 和换语过渡帧问题的处理过程见第 3、12 节。
- 320 px 西班牙语的公共页头品牌有省略，Dockbar 中间的 “Todas las herramientas” 会分行。工具的错误提示和下载按钮可见可操作。本阶段保持现有公共布局。
- REC-008 的 `sample.log` 在主树仍缺失。脱敏测试只报告隔离副本结果，未修复该历史夹具问题。原审计其他问题、44 个工具的全站交互矩阵、生产站点和生产部署均不在本轮验收范围。
- 样本使用合成内容和惰性宏标记，未运行真实宏或解密文件。验证工作簿保存的公式与缓存值，未由办公软件重新计算。清除支持的文档属性不等于匿名化，批注、正文、隐藏表和未支持字段可继续存在。
- 当前仅验证锁定依赖和实测的 Google Chrome。后续升级 pdf-lib 时应复跑两类加密和损坏对照。未取得可核实的本次任务 Token 增量，未估算或登记。

## 15. Recovery 02.3 Readiness · 下一阶段准备情况

**本地验收通过，可供负责人评估下一阶段。** 未拉取、重置或重新合并，没有暂存、提交、推送、部署或登记公开 Changelog。HEAD 仍为本报告第 2 节所列版本。两个本地验收服务已停止。工作止于 Recovery 02.2，未启动 02.3。
