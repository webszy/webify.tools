# Webify — Tool Page SEO Guidelines

本规范是新增 Tool Page 时必须遵循的 SEO 前置规范。SEO 是工具开发的一部分，不是上线后的补救工作。新建或修改工具页面时，与 [Tool Page Component Spec](TOOL_PAGE_COMPONENT_SPEC.md) 一同阅读并遵循。

## 核心原则

**One Tool, One Primary Search Intent.**

每个工具页面必须围绕一个明确的用户搜索意图设计 SEO。

## 1. Title 规则

推荐结构：

`[Primary Search Keyword] + [Useful Qualifier] | Webify`

要求：

- 主要搜索关键词尽量靠前。
- 使用用户真正会搜索的词，而不是内部功能命名。
- 优先描述任务，例如 Convert PDF to JPG，而不是泛泛的 PDF Utility。
- Free、Online、No Signup、Private 等限定词只能在真实成立时使用。
- 每个工具的 Title 必须独立，避免重复。
- 不强制固定字符数，以简洁、完整、清晰为优先。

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

## 3. H1 规则

- H1 应明确告诉用户这个工具能做什么。
- 与 Title 保持相同的核心搜索意图。
- 不要求与 Title 逐字一致。
- 页面只保留一个明确的主标题。

## 4. 多语言规则

- SEO 文案必须符合目标语言的真实搜索习惯。
- 不允许简单地逐字翻译英文关键词。
- 英文、中文等语言版本分别维护 Title 和 Description。
- 保持 canonical、hreflang 和页面语言一致。

## 5. 工具上线前检查

每次新增工具必须完成以下验收：

- [ ] 已确定一个主要搜索意图
- [ ] 已编写独立 Title
- [ ] 已编写独立 Meta Description
- [ ] H1 与页面功能一致
- [ ] URL 简短且语义明确
- [ ] SSR 输出正确的 SEO 信息
- [ ] OG 信息与页面内容一致
- [ ] 多语言 SEO 正确
- [ ] 无虚假功能宣传
- [ ] 已上线的可索引页面正确加入 Sitemap

如果工具尚未实现，不得直接把占位页面当作已完成工具进行索引推广。没有实质独立内容的占位页应避免进入搜索索引。

## 6. 开发工作流

新增工具时，先根据工具的真实功能确定搜索意图，再编写 SEO 元数据。

不要仅根据工具显示名称自动拼接 SEO Title 或生成通用 Description。

优先使用现有工具注册表和 SEO 配置机制，不另建一套 SEO 基础设施。

**SEO metadata is a required part of every new tool's Definition of Done.**

## 7. 本仓库落地点

以下为上述规则在当前代码库中的对应实现，新增工具时按此接入，不要另建机制。

| 环节 | 位置 |
| --- | --- |
| 工具注册与可索引标记 | `app/data/tools.ts`（`status: 'ready'` 且 `indexable: true` 才会进入 Sitemap 与 hreflang） |
| 多语言 SEO 文案 | `app/i18n/en.ts`、`zh-cn.ts`、`zh-tw.ts`、`ja.ts`、`es.ts` 中每个工具的 `seoTitle` / `seoDescription`，逐语言独立编写 |
| 页面 SEO 注入 | 页面内调用 `usePageSeo({ title, description })`（`app/composables/usePageSeo.ts`），由它统一产出 title、description、canonical、hreflang、OG/Twitter 信息 |
| 可索引路径判定 | `app/utils/public-paths.ts`（Sitemap 与 hreflang 共用同一份资格判定） |
| Sitemap 输出 | `server/utils/sitemap.ts` + `server/routes/sitemap.xml.ts` |
| 上线前校验 | `pnpm check:seo`（`scripts/check-seo.mjs`，对照各语言 catalog 审计渲染后的 HTML，含未进入 Sitemap 的页面）；`pnpm test:unit` 覆盖 `server/utils/sitemap.test.ts` 与 `app/i18n/catalog.test.ts` |

补充约束：

- 工具页面的 `seoTitle` / `seoDescription` 必须来自 i18n catalog，不得在页面里硬编码字符串。
- 工具仍为 `status: 'coming'` 时不得设置 `indexable: true`，即占位页不进入索引。
- 新增或修改 SEO 元数据后，必须运行 `pnpm check:seo` 校验通过。
