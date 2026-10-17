# Repository Instructions

## 页面与组件样式

新建工具页面前，必须先阅读并遵循 [Tool Page Component Spec](docs/TOOL_PAGE_COMPONENT_SPEC.md)，确定页面 Pattern 并复用现有组件与基础设施。

- 当页面只有一个上传组件时，遵循规范中的宽度规则：容器最大宽度为 **960px**，水平居中。
- 优先复用现有组件；页面布局通过页面容器和局部样式实现。
- 修改已有页面的组件样式时，同样阅读并遵循上述规范。

## 页面 SEO

新建工具页面时，必须同时阅读并遵循 [Tool Page SEO Guidelines](docs/TOOL_PAGE_SEO_GUIDELINES.md)，按其中规则确定唯一的搜索意图、编写独立的 Title / Meta Description / H1，并完成上线前检查清单。

- 核心原则：**One Tool, One Primary Search Intent.**
- 先根据工具真实功能确定搜索意图，再编写 SEO 元数据；不得按显示名称自动拼接 Title 或生成通用 Description。
- 复用现有工具注册表（`app/data/tools.ts`）与 i18n SEO 配置（`app/i18n/*.ts`）及 `usePageSeo`，不另建 SEO 基础设施。
- 修改已有页面的 SEO 元数据时，同样遵循该规范。
- SEO metadata 是每个新工具 Definition of Done 的必需项；改动后必须运行 `pnpm check:seo` 校验通过。

