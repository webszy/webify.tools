# Webify — Tool Page SEO Guidelines

- **Version** 2.0
- **Updated** 2026-11-20
- **Scope** Webify.tools 所有正式工具页面

新建工具页面或修改现有工具的 SEO 时，按本规范设计搜索意图、页面正文、内容质量和发现入口。

页面布局与组件复用见 [Tool Page Component Spec](TOOL_PAGE_COMPONENT_SPEC.md)。

本规范同时适用于新工具开发、现有工具整改及上线前质量验收。

---

## 核心原则

**One Tool, One Primary Search Intent.**

每个工具页面必须围绕一个明确的用户搜索意图设计 SEO。

先明确用户要完成的任务和工具实际交付的结果，再让 Title、Description、H1 和正文共同回答这个需求。

### 内容质量原则

**Useful tools first. Helpful content second.**

Webify.tools 是工具站，不是博客站。工具本身是页面的核心价值，说明内容用于帮助用户正确选择和使用工具。

遵循以下原则：

1. **工具优先**：用户打开页面后应能够快速开始操作，不能为了 SEO 将大量说明放在工具操作区之前。
2. **真实准确**：所有能力、参数、格式、限制和结果声明必须有实际代码或可复现测试依据。
3. **独立价值**：每个工具页应体现该工具独有的功能、使用场景和处理差异，而不只是通用模板。
4. **避免重复**：同一事实不应在 About、How-to、ToolsFacts 和 FAQ 中反复解释。
5. **按需组织**：不强制固定章节数量、FAQ 数量或最低字数，以用户实际需要的信息为准。
6. **持续维护**：工具能力发生变化时，应同步更新页面内容、元数据、翻译和相关生成产物。

不得通过堆砌关键词、编造测试数据、增加无关章节或大量复制模板来追求 SEO。

---

## 1. Title 规则

推荐结构：

`[Primary Search Keyword] + [Useful Qualifier] | Webify`

要求：

- 主要搜索关键词尽量靠前。
- 使用用户真正会搜索的词，而不是内部功能命名。
- 优先描述任务，例如 `Convert PDF to JPG`，而不是泛泛的 `PDF Utility`。
- `Free`、`Online`、`No Signup`、`Private` 等限定词只能在真实成立时使用。
- 每个工具的 Title 必须独立，避免重复。
- 不强制固定字符数，以简洁、完整、清晰为优先。
- 不为了包含更多关键词而牺牲可读性。
- Title 与页面实际功能必须一致。

Title 不要求包含全部支持格式或功能参数。

对于多用途工具，应选择最能代表主要用途的搜索意图，不要将多个不相关关键词拼接到同一个 Title 中。

---

## 2. Meta Description 规则

推荐结构：

`[What users can do] + [Supported capabilities] + [Actual advantage]`

要求：

- 使用自然语言，通常 1–2 句话。
- 准确描述工具的输入、输出和用途。
- 自然包含主要关键词及必要的相关词。
- 不使用关键词列表或空洞的营销口号。
- 不承诺尚未开发或未经验证的功能。
- 每个工具必须有独立的 Description。
- 优先描述实际使用价值，而不是重复工具名称。
- `No uploads`、`Processed locally` 等表述必须与真实处理架构一致。

Description 应当是准确的页面摘要，而不是将全部功能、格式和关键词压缩成一句话。

Google 可能根据页面内容自行生成搜索结果摘要，因此 Meta Description 不保证会被原样展示。

---

## 3. H1 与标题层级

- H1 应明确告诉用户这个工具能做什么。
- 与 Title 保持相同的核心搜索意图。
- 不要求与 Title 逐字一致。
- 正式工具页在 SSR 的 `<main>` 内输出唯一且已本地化的 H1。
- 用 H2 标记一级正文区块，用 H3 标记 H2 下的子主题。
- 按内容关系选择标题标签，保持合理的层级连续性。
- 所有标题元素必须包含有意义的文字。
- 复用卡片等组件时，根据其所在页面的语义结构设置标题层级。
- 使用 CSS 控制视觉字号，不应为了视觉样式选择错误的标题标签。

不要为了 SEO 增加不必要的标题，也不要求每个 H2 下必须存在 H3。

### SSR 要求

页面的核心标题和说明应包含在服务端生成的 HTML 中。

不能仅依赖用户操作、文件上传或客户端 Hydration 才显示主要说明内容。

检查时应区分：

- 原始 SSR HTML
- Hydration 后的 DOM
- 第三方内容提取器的输出

第三方提取器遗漏标题不能直接认定为页面缺陷，应以实际 HTML 和浏览器验证为准。

---

## 4. 多语言规则

以 `app/config/locales.ts` 中的 `supportedLocales` 为准。

当前覆盖：

- `en`
- `zh-cn`
- `zh-tw`
- `ja`
- `es`

### 内容本地化

- 按目标语言的搜索习惯和常用术语分别编写 Title、Description、H1 和说明正文。
- 不要求所有语言逐字对应，但核心技术事实必须一致。
- 支持格式、默认值、参数范围、操作步骤和限制不能因翻译而发生变化。
- 保留必要的插值变量。
- 避免直接复制英文内容作为其他语言的最终文案。
- 避免某一种语言缺失新增内容。
- 确保本地化链接指向对应语言的有效页面。

### Canonical 与 Hreflang

- 核对 `html lang` 与 URL 对应的语言。
- Canonical 指向本语言的规范 URL。
- Canonical 使用绝对 URL。
- 每个可索引页面只输出一组有效且不冲突的 Canonical 信息。
- 可索引页面的 hreflang 包含自身及其他真实存在的语言版本。
- `x-default` 指向项目约定的对应英文规范页面。
- Hreflang 与 Sitemap 中的多语言关系保持一致。
- 不引用 404、重定向目标错误、`noindex` 或未发布页面。

英文首页 `/en/` 到 `/` 的既有规范化行为应保持一致，不能随意改变。

---

## 5. SSR 工具说明与相关链接

### 5.1 工具操作区优先

工具操作区应保持页面主体地位。

详细说明放在工具操作区之后，避免影响用户快速完成任务。

用途、输入、输出、操作方式和重要限制应在用户选文件或触发处理之前，已经存在于 SSR 的 `<main>` 内容中。

页面内容可以通过独立说明组件、结构化事实组件或两者组合实现。

不要求每个工具使用完全相同的内容布局。

### 5.2 ToolsFacts 与独立说明组件

**核心原则：事实必须完整，展示方式可以不同。**

现有 `ToolsFacts` 是可复用的简明事实展示组件，但不要求所有工具页面强制渲染。

推荐规则：

- 没有独立详细说明的工具页，可以使用 `ToolsFacts` 展示输入、输出、操作方式和限制。
- 已经有完整独立说明区域的工具页，可以不渲染 `ToolsFacts`。
- 如果两个组件承担不同职责且内容不重复，可以同时使用。
- 如果两者描述相同事实，应保留最适合用户阅读的一处。
- 不得为了满足固定页面模板，重复输出已经解释过的信息。

**结构化事实数据与 ToolsFacts UI 组件是两个不同概念。**

不渲染 `ToolsFacts` 不代表可以删除工具事实数据。

工具事实仍应尽量保持结构化，以供：

- 页面说明
- SEO 校验
- GEO 校验
- llms 内容生成
- 后续其他消费方复用

自动化检查应验证必要事实是否在实际 SSR 内容中完整呈现，而不应强制要求某个具体 UI 组件存在。

### 5.3 内容质量与去重

每个工具页应根据实际复杂度决定说明结构。

不强制所有页面包含固定数量的 H2、FAQ 或表格。

内容优先回答：

- 这个工具可以解决什么问题？
- 用户如何操作？
- 不同参数或处理模式有什么区别？
- 输入与输出有哪些限制？
- 哪些结果可能与用户预期不同？
- 处理失败时如何恢复？
- 什么时候应该使用另一个工具？

去重要求：

- About 不重复逐步操作指南。
- How-to 不重复完整技术规格。
- FAQ 不机械重复已有步骤。
- Related Tools 不简单罗列相似工具名称。
- ToolsFacts 不重复独立详细说明区。
- 同一重要事实允许在必要的不同语境中简短引用，但不应多次完整解释。

不要单纯为了减少重复而删除关键限制、隐私信息或安全提示。

### 5.4 操作步骤

按实际功能需要，使用有序列表说明：

1. 选择输入文件或数据。
2. 调整必要参数。
3. 执行处理。
4. 检查结果。
5. 下载、复制或导出。

根据工具实现补充：

- 默认参数
- 参数范围
- 参数适用条件
- 文件大小或数量限制
- 结果回退逻辑
- 错误恢复方式

步骤必须与实际 UI 对应。

不得描述不存在的按钮、选项或处理过程。

对于只有一个操作动作的简单工具，可以使用更简短的说明。

### 5.5 格式、模式与适用场景

当不同格式或模式存在重要差异时，可以使用表格或列表说明：

- 输入格式
- 输出格式
- 有损或无损处理
- 透明度处理
- 元数据处理
- 动画支持
- 质量或精度变化
- 兼容性
- 资源限制
- 适用场景

仅展示与当前工具相关的项目。

如果工具只有一种简单处理模式，不要求添加复杂的对比表。

所有数值和能力说明必须经过代码或测试核实。

不得编造压缩比例、执行速度、成功率或与其他产品的性能比较。

### 5.6 隐私与本地处理

对于本地处理工具，应准确说明：

- 文件内容在哪里处理。
- 处理结果在哪里生成。
- 是否上传文件或文件内容。
- 是否需要账号。
- 页面、JS、Worker、WASM 等资源是否需要通过网络加载。
- 浏览器或设备可能存在的资源限制。

不能将“文件在本地处理”等同于“网站完全没有网络请求”。

如果某个工具未来使用服务器处理、第三方 API 或远程 AI，必须单独核实并更新隐私说明。

### 5.7 FAQ

FAQ 应回答真实、独立且对用户有帮助的问题。

优先考虑：

- 处理结果为何与预期不同。
- 为什么文件未变小。
- 为什么某种格式无法处理。
- 质量、透明度或元数据是否发生变化。
- 文件是否上传。
- 失败后如何重试。
- 不同工具应该如何选择。

要求：

- FAQ 数量由实际需要决定。
- 不添加仅用于增加关键词的问答。
- 不重复已经完整解释的操作步骤。
- 问题与答案必须存在于 SSR HTML。
- 可以使用 `<details>` 和 `<summary>` 呈现折叠问答。
- 折叠状态不应影响内容可访问性和键盘操作。

**普通工具页默认不新增 `FAQPage` JSON-LD。**

Google 对 FAQ 富媒体搜索结果的展示有特定资格限制。只有明确适用且符合当前官方要求时才考虑添加。

如果已有 FAQPage 结构化数据，其内容必须与对应语言的可见 FAQ 一致。

### 5.8 Related Tools

相关工具应根据用户的下一步实际任务选择。

优先推荐：

- 同一工作流程中常用的下一步工具。
- 能解决不同但相关问题的工具。
- 处理不同文件格式或采用不同算法的工具。
- 能帮助用户避免错误选择的替代工具。

要求：

- 仅推荐已就绪、可访问且适合公开索引的工具。
- 复用本地化工具注册信息。
- 使用 `localePath` 生成对应语言的有效链接。
- 简要说明每个工具适合的任务。
- 避免在所有工具页面机械推荐同一批工具。
- 不以 Related Tools 数量作为质量目标。

---

### Compress Image 示例（2026-11-20）

主要搜索意图：

**缩小图片文件体积，同时让用户理解不同压缩方式的差异。**

英文 Title：

`Compress Images Online for Free | Webify`

H1：

`Compress Image`

Description 交代支持格式和浏览器内处理方式。

参见：

- [工具页](../app/pages/image-tools/compress-image.vue)
- [英文 Catalog](../app/i18n/en.ts)
- [五语言说明](../app/i18n/compress-image.ts)
- [SSR 说明组件](../app/components/tools/CompressImageContent.vue)

#### 最终内容结构

1. About Compress Image
2. How to compress an image
3. How each format is compressed
4. When to use this tool
5. Frequently asked questions
6. Related tools

该页面已经有完整独立说明，因此不再重复展示旧版 `Compress Image: formats and usage`。

#### 技术事实

- 一次处理一张图片。
- 支持静态 JPEG、PNG 和 WebP。
- JPEG 和 WebP 使用有损重编码。
- JPEG 和 WebP 画质范围为 40–100，默认 82。
- 静态 PNG 使用无损优化，保留解码后的像素和透明度。
- 处理结果保持原始输入格式及解码后的图像尺寸。
- 结果大小相同或更大时，提供原始文件下载。
- 不支持 APNG 和动画 WebP。
- 压缩效果不保证达到特定比例。

#### FAQ 重点

- 为什么文件没有变小。
- 为什么不支持动画图片。
- 文件是否上传。
- 压缩是否影响元数据。
- 压缩失败后如何处理。

#### Related Tools

- **PNG Optimizer**：专门无损优化静态 PNG。
- **Compress Images with slimdeer**：支持 PNG、APNG 和 JPEG，采用感知质量优化，适合可接受视觉变化的场景。
- **Resize Image**：改变图像像素宽高，而不是单纯优化编码体积。

#### 样板页适用原则

Compress Image 是内容质量参考，而不是所有工具必须复制的固定模板。

后续工具应学习它的：

- 事实准确性
- 操作指导价值
- 参数与模式解释
- FAQ 的实用性
- 相关工具差异化推荐
- 内容去重

不要求其他工具拥有相同的六个章节。

---

## 6. 开发工作流

### 6.1 先核对实际功能

开发新工具或修改页面内容前，应先阅读：

- 页面组件
- 核心处理逻辑
- Worker / WASM 实现（如适用）
- 文件输入输出接口
- 参数定义
- 错误处理
- 现有自动化测试

确认：

- 支持的格式和文件类型
- 输入输出行为
- 参数默认值及范围
- 文件大小及数量限制
- 动画、透明度、元数据处理
- 处理失败时的行为
- 是否存在服务器请求
- 浏览器兼容性要求

不能仅根据工具名称推测实际能力。

### 6.2 确定搜索意图

为每个工具确定：

- 一个主要搜索意图
- 一个明确的任务描述
- 一个符合实际功能的页面 Title
- 一个独立 Meta Description
- 一个自然的 H1

不要仅根据工具显示名称自动拼接 SEO Title 或生成通用 Description。

### 6.3 编写独立内容

根据用户实际任务决定需要哪些章节。

优先补充有独立价值的信息。

可以复用 UI 组件，但不应批量生成内容完全同质化的页面。

编写完成后检查：

- 是否重复旧版 ToolsFacts。
- 是否重复 Hero 或 Description。
- FAQ 是否重复操作步骤。
- 说明是否存在编造能力。
- 是否增加了无用章节。
- 页面是否比原版更有助于用户完成任务。

### 6.4 多语言与单一事实来源

优先使用现有工具注册表和 SEO 配置机制。

不另建一套 SEO 基础设施。

详细说明、工具事实及 llms 生成内容应尽量共用来源，避免不同文件分别维护相同事实。

Compress Image 当前将详细说明存放在各语言 Catalog 的：

`tools['compress-image'].content`

由页面组件渲染，并通过现有 `pageContent` 适配器写入 `llms-full.txt`。

更新内容来源后，应按现有生成流程同步产物，并检查生成 Diff。

参见 [LLMS Generation](LLMS_GENERATION.md)。

**单一事实来源不代表所有页面必须使用同一种 UI 组件。**

### 6.5 验证与交付

开发顺序：

1. 核对代码功能。
2. 确定搜索意图。
3. 编写 SEO 元数据。
4. 编写必要的独立正文。
5. 同步五种语言。
6. 检查内容重复和真实性。
7. 执行 SEO、GEO、llms 和相关测试。
8. 检查 SSR、响应式布局及工具功能。
9. 审查变更文件和生成产物。
10. 确认符合 Definition of Done。

**SEO metadata and useful page content are required parts of every new tool's Definition of Done.**

---

## 7. 工具上线前检查

新增工具或修改现有工具 SEO 时，均使用本清单。

### 7.1 搜索意图与内容质量

- [ ] 已确定一个主要搜索意图。
- [ ] URL 简短且语义明确。
- [ ] Title、Description 独立且准确。
- [ ] H1 与工具实际用途一致。
- [ ] 页面提供独立于通用模板的实际使用价值。
- [ ] 所有功能说明均有代码或测试依据。
- [ ] 不存在虚构能力、结果数据或性能声明。
- [ ] 没有明显的内容重复、关键词堆砌或无意义章节。
- [ ] ToolsFacts 与独立说明区域没有重复展示相同信息。
- [ ] 章节、表格和 FAQ 数量根据真实需求确定。

### 7.2 SSR 与多语言

- [ ] 逐语言检查原始 SSR HTML 中的 Title、Description 和 H1。
- [ ] 标题层级合理，标题内容不为空。
- [ ] `html lang` 与实际语言一致。
- [ ] Canonical 正确。
- [ ] Hreflang 与真实语言页面一致。
- [ ] OG 和 Twitter 分享信息正确。
- [ ] Robots 指令正确。
- [ ] 核心工具事实在 SSR HTML 中完整呈现。
- [ ] 各语言支持格式、默认值、限制和处理结果一致。
- [ ] 没有缺失翻译或意外的英文硬编码。

### 7.3 内容与交互

- [ ] 页面操作区保持主要位置，用户可以快速开始任务。
- [ ] 操作步骤与实际 UI 一致。
- [ ] 参数、格式、限制和结果回退说明准确。
- [ ] FAQ 问题和答案存在于 SSR HTML 中。
- [ ] FAQ 可以通过鼠标和键盘正常操作。
- [ ] Related Tools 具有实际任务关联。
- [ ] 相关链接指向正确语言的有效页面。
- [ ] 窄屏没有横向溢出。
- [ ] 表格在移动端可阅读或滚动。
- [ ] Dock Bar 不遮挡重要操作和内容。
- [ ] 原有工具功能没有受到内容修改影响。

### 7.4 结构化数据

- [ ] 正式工具页的 `WebApplication` 结构化数据与实际功能一致。
- [ ] JSON-LD 的名称、描述、语言、URL 与正文一致。
- [ ] 面包屑结构化数据与可见导航一致。
- [ ] 结构化数据没有声明不存在的功能或服务。
- [ ] 没有为了搜索富媒体结果而滥用 FAQPage。
- [ ] 所有结构化数据符合当前适用的 Schema 和搜索引擎要求。

### 7.5 Sitemap 与 Robots

- [ ] `/sitemap.xml` 返回 200 和有效 XML。
- [ ] 包含所有符合索引资格的规范语言 URL。
- [ ] 不包含重复、重定向或 404 URL。
- [ ] 不包含不可索引的占位页面。
- [ ] `status: 'coming'` 的工具保持 `indexable: false`。
- [ ] 页面 Canonical 与 Sitemap 一致。
- [ ] `/robots.txt` 指向正确 Sitemap。
- [ ] Googlebot 未被意外禁止抓取。
- [ ] 必要时在生产环境检查 Cloudflare Bot/WAF 规则。

### 7.6 GEO 与 llms

- [ ] `/llms.txt` 返回 200 和最新 UTF-8 文本。
- [ ] `/llms-full.txt` 返回 200 和最新 UTF-8 文本。
- [ ] `llms-full.txt` 的 URL 清单与 Sitemap 的适用页面清单一致。
- [ ] 工具说明与网站正文和实际能力一致。
- [ ] 内部链接能够到达对应工具页面。
- [ ] 修改来源后已经重新生成相关产物。
- [ ] 已检查生成 Diff，避免无意覆盖内容。

GEO 与 llms 属于 Webify 内部维护规范。

`llms.txt` 不属于 Google Search 或 AdSense 的官方准入要求，不能将 llms 测试通过视为搜索排名或 AdSense 审核通过的保证。

### 7.7 自动化验证

保持 `pnpm dev` 运行。

按照实际开发服务器端口与站点配置执行：

```bash
pnpm check:seo http://localhost:3001 http://localhost:3000
pnpm check:geo http://localhost:3001 http://localhost:3000
pnpm check:llms
pnpm test:llms
```

前两个命令的参数依次为：

1. 实际请求地址。
2. 服务配置的 Canonical 站点地址。
3. 可选 JSON 报告路径。

按开发环境配置替换示例地址。

同时执行项目基础质量检查：

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:unit
```

各项检查说明：

- `check:seo`：验证 SSR 标题结构、元数据、页面事实、分享图、索引、重定向和 Sitemap。
- `check:geo`：按照当前生成流程生成 llms 文件，并验证 SSR 事实与 JSON-LD。
- `check:llms`：执行现有 llms 产物检查。
- `test:llms`：执行 llms 相关测试。
- `test:unit`：验证工具注册表、本地化 Catalog 和其他单元逻辑。

当工具页面采用独立详细说明而不渲染 `ToolsFacts` 时：

- 验证必要事实是否仍在 SSR 正文中完整呈现。
- 不得仅凭 `ToolsFacts` 组件缺失认定 SEO 不合格。
- 如果现有检查脚本依赖组件存在，应调整为验证语义内容或结构化事实来源。
- 不得直接跳过或删除相关质量检查。

自定义说明区的段落、FAQ、格式表格和相关链接仍需逐语言核对实际响应。

提交前审查：

- `public/llms.txt`
- `public/llms-full.txt`
- Sitemap 相关变更
- 多语言 Catalog 变更

没有执行的测试必须明确标记，不能视为通过。

---

## 8. 本仓库落地点

新增或修改工具时，优先复用现有机制。

| 环节 | 位置 |
| --- | --- |
| 工具注册与索引标记 | `app/data/tools.ts` |
| 多语言 SEO 文案 | `app/i18n/*.ts` |
| 页面 SEO 注入 | `app/composables/usePageSeo.ts` |
| 语言、Canonical、Hreflang | `app/app.vue` 与 `useLocaleHead` |
| 工具简明事实 | `app/components/tools/Facts.vue` |
| 工具详细说明 | 对应工具的独立内容组件或 Catalog `content` |
| 结构化数据 | `usePageStructuredData`、`useBreadcrumbStructuredData` |
| 可索引路径判定 | `app/utils/public-paths.ts` |
| Sitemap 输出 | `server/utils/sitemap.ts`、`server/routes/sitemap.xml.ts` |
| llms 生成 | `scripts/lib/llms.mjs` |
| SEO 校验 | `scripts/check-seo.mjs` |
| GEO 校验 | `scripts/check-geo.mjs` |
| llms 测试 | `scripts/llms.test.mjs` |
| 工具注册与多语言单测 | `server/utils/sitemap.test.ts`、`app/i18n/catalog.test.ts` |

### 8.1 工具注册

工具注册表位于：

`app/data/tools.ts`

只有符合现有索引资格判定的工具才能进入 Sitemap 和 Hreflang。

正式工具通常需要：

```ts
status: 'ready'
indexable: true
```

未完成工具应保持：

```ts
status: 'coming'
indexable: false
```

以 `app/utils/public-paths.ts` 的统一资格判定为准，不应在不同生成器中重复实现另一套规则。

### 8.2 SEO Metadata

工具 SEO 元数据统一从 i18n Catalog 读取：

```ts
tools[id].seoTitle
tools[id].seoDescription
```

页面通过现有：

```ts
usePageSeo({ title, description })
```

输出 Title、Description、robots 和 OG/Twitter 信息。

`app/app.vue` 通过 `useLocaleHead` 输出 `html lang`、canonical 和 hreflang。

新增或修改 SEO 元数据后，必须执行 `pnpm check:seo`。

### 8.3 工具事实与详细说明

现有 `ToolsFacts` 组件读取：

```ts
tools[id].facts
```

包括：

- `input`
- `output`
- `how`
- `limitations`

这些字段用于保存可复用的工具事实。

**Facts 数据可以保留，但 Facts 组件不必强制展示。**

当独立详细说明已经完整覆盖这些事实时，应优先避免 UI 重复。

详细说明可存放在同一工具的 `content` 中，由专属内容组件渲染。

### 8.4 结构化数据

正式工具页通过现有结构化数据机制输出适用的 `WebApplication` 信息。

存在可见面包屑时，使用 `useBreadcrumbStructuredData` 输出对应数据。

不得仅为了增加 Schema 数量而添加与页面无关的类型。

### 8.5 llms 生成

现有生成器：

`scripts/lib/llms.mjs`

读取工具注册表及多语言内容来源，生成：

- `public/llms.txt`
- `public/llms-full.txt`

工具页面说明与 llms 内容应尽量基于共同来源。

变更后应检查页面内容、事实数据和生成产物是否一致。

### 8.6 WebMCP 与 Agent 能力

WebMCP、Agent Skill、浏览器执行接口及 JS Runtime 属于独立能力规范。

本文件只负责工具页面的 SEO、内容质量和可发现性。

未来接入 WebMCP 时：

- 不改变现有页面的主要搜索意图。
- 不因为增加 Agent 能力而堆砌无关关键词。
- 不将实验性 Agent 接口描述为已正式支持。
- Agent 能力声明必须通过实际兼容性与执行测试。
- 不得混淆浏览器本地处理和远程文件处理。

WebMCP 的工具注册、参数协议、文件输入输出和缓存策略应另行定义。

---

## 最终 Definition of Done

每个正式工具上线前，必须同时满足：

**1. Functional Value**

工具真实可用，能够完成明确的用户任务。

**2. Content Value**

页面提供准确、独立、能帮助用户操作或决策的说明内容，不存在明显重复或无意义填充。

**3. Search Readiness**

SEO Metadata、SSR、Canonical、Hreflang、Sitemap 和内部链接符合项目规范。

**4. User Experience**

工具操作优先，桌面端和移动端可用，说明内容不会干扰主要功能。

**5. Maintainability**

内容来源、i18n、SEO、GEO、llms 和自动化检查保持一致。

---

**最终原则：**

**Build a useful tool first. Explain it accurately. Make it discoverable.**

SEO 的目标不是让页面看起来拥有更多内容，而是让用户和搜索引擎都能准确理解这个工具解决什么问题、如何使用，以及为什么值得使用。

本规范适用于 Webify.tools 后续所有新增工具和现有工具内容整改。
