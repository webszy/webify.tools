# Nuxt SaaS Starter

从现有项目抽取的通用基础模板：Nuxt 4 + Clerk + Creem + GA4 + Cloudflare Worker + D1。没有复制原项目的密钥、域名、云资源 ID、商品 ID 或用户数据。

## 已保留

- `/` 通用首页。登录、注册与支付页面暂时下线；Clerk 与 billing 源码保留，业务 API 默认不参与构建。
- Clerk 会话鉴权与 D1 本地用户同步仍由受保护 API 使用。
- Creem 一次性购买、商品价格校验、幂等订单、HMAC webhook 验签、原子发放额度、退款按比例回收、争议记录。
- 可选 GA4，关闭默认自动 pageview，由 Nuxt 页面切换上报路径；查询参数和 hash 不传入 pageview。
- D1 + Drizzle 初始迁移、离线可展示的页面、Worker 本地预览及部署脚本。

已移除搜索、报告/PDF、R2、Queues、匿名免费额度、OpenWebNinja、Turnstile、Meta Pixel/CAPI、客服、通知中心及原站品牌资源。未引用的 Element Plus 等依赖也已清理。

## 本地启动

使用 Node 22.19+（22.x）、24.11+（24.x）或 >=26（推荐 Node 24 LTS），以及 pnpm 11.24。Nuxt 已升级并固定为 4.5.2，其余直接依赖保持原版本；Worker compatibility_date 沿用 2026-07-28，匹配 Wrangler 4.114.0 自带 workerd 支持范围。升级 Wrangler 后再验证并更新兼容日期。

```sh
pnpm install --frozen-lockfile
cp .env.example .env
cp .dev.vars.example .dev.vars
pnpm db:deploy-local
pnpm db:seed-local
pnpm dev
```

默认访问 `http://localhost:3000`。不填密钥也可查看首页、工具和法律页面。默认 D1 使用占位 ID，仅用于本地模拟，不连接原项目数据库。

`.env` 由 Nuxt 开发/构建脚本读取；`.dev.vars` 为 Wrangler 本地运行环境。不要把 `.env` 当作生产 Worker secrets，也不要提交这两个文件。Clerk 模块是否加载是在 Nuxt 启动/构建时确定的，所以配置后必须重启/重新构建。

## 服务端 API 构建开关

默认 `NUXT_SERVER_API_ENABLED=false`。Nitro 不扫描 `server/api/**`，因此 `/api/billing/**`、`/api/webhooks/creem` 和 `/api/me` 不生成路由，也不打包到 Worker；Clerk 模块和支付开关也停用。源码和测试保留，页面 SSR、`/sitemap.xml` 与 `/robots.txt` 正常构建。

需要恢复业务 API 时，在 `.env` 中设置 `NUXT_SERVER_API_ENABLED=true`，配置所需的 Clerk、D1 和 Creem 后重新启动或构建。也可以一次性启用部署：

```sh
NUXT_SERVER_API_ENABLED=true pnpm run deploy
```

这是构建开关，仅修改 Cloudflare 的运行时环境变量不会恢复已经排除的接口。

## Clerk

在 `.env` 和 `.dev.vars` 填入你自己的 `NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY`、`NUXT_CLERK_SECRET_KEY`，并在 Clerk 配置允许的应用域名和 OAuth 回调。前端暂无登录入口；后台 API 仍依赖 Clerk 会话。

D1 用户通过受保护 API 中的 `ensureLocalUser` 按需同步；`/api/me` 返回基本资料和有效额度。保留原项目 Clerk 2.6.21 的 runtimeConfig 合并 patch，版本已固定，升级 SDK 时应重新检查该 patch。

没有保留 `/api/webhooks/clerk`：原实现只用于 Meta 注册转化，并非用户同步。当前不提供 Clerk 删除用户的自动同步；如需要，应新增独立的验签 webhook 和业务数据处理策略。

## Creem 配置

1. 使用自己的 Creem 测试商品。共享商品定义在 `shared/billing-catalog.ts`，默认示例是 5 / 10 / 30 credits，USD 4.99 / 8.99 / 19.99，有效期 365 天。
2. 初始 schema 迁移在 `drizzle/`；`database/catalog.sql` 创建默认禁用的商品，不含 provider ID。
3. 复制 `database/configure-products.sql.example` 到本地 SQL 文件，填写对应 Creem product ID，运行：

```sh
pnpm exec wrangler d1 execute DB --local --file /absolute/path/to/your-products.sql
```

4. `.dev.vars` 设置 `CREEM_API_KEY`、`CREEM_WEBHOOK_SECRET`。仅 `APP_ENVIRONMENT=production` 使用正式 Creem API，其余环境使用测试 API。正式和测试环境应使用不同 D1 数据库及商品 ID。
5. `.env` 与 `.dev.vars` 中同时设置 `NUXT_CREEM_PAYMENT_ENABLED=true` 和 `NUXT_PUBLIC_CREEM_PAYMENT_ENABLED=true`，重启应用。服务端开关控制是否允许创建订单。前端支付页暂时下线。
6. 在 Creem 设置 webhook：`https://你的域名/api/webhooks/creem`；本地需要自备可被 Creem 访问的 HTTPS 地址。`APP_URL` 设置为应用可信 origin，不含路径/query/hash；用于服务端生成成功回跳地址。

保留支持的事件：`checkout.completed`、`refund.created`、`dispute.created`。未知事件验签后确认接收，不提供订阅续费/取消功能。`billing_subscriptions` 表是现有支付关系的预留结构，不代表已实现订阅功能。退款处理是**处理 Creem 退款事件**，不提供用户主动调用 Creem 退款的接口；争议仅审计 opened 状态。

只有验证通过的 webhook 可以确认付款、发放额度，成功回跳 URL 本身不会触发到账。购买及退款写入额度流水；通用业务如何消费额度由新项目实现，本模板没有搜索扣费逻辑。

修改示例套餐后运行 `pnpm db:seed:generate` 更新初始化种子。种子对已有记录不会覆盖；上线后商品价格/权益变更请新建数据库迁移，历史订单保持购买时快照。共享商品编码同时用于服务端购买校验与账单摘要。

## GA4 和站点信息

GA4 已配置为 `G-01SV8MRTCG`，Nuxt 默认值、Worker vars 和本地环境示例使用相同 ID。可以通过 `NUXT_PUBLIC_GA_MEASUREMENT_ID` 覆盖；设为空字符串即可关闭并停止加载 Google 脚本。该 ID 是公开配置，不是密钥。`.env` 同时可配置站点名称、描述和 `NUXT_PUBLIC_SITE_URL`，生产环境通过 Worker vars 配置相同值。

插件在首次页面就绪和 Nuxt 页面切换完成后发送一次 `page_view`，相同路径的查询参数或 hash 变化不重复计数。页面地址和引荐地址都去掉查询参数及 hash，标题取自已更新的页面；文件名、文件内容和元数据不参与上报。Google Signals 和广告个性化已关闭，GA4 仍可设置分析 Cookie。

为避免与手动上报重复，在 GA4「管理 → 数据流 → Web 数据流 → 增强型衡量 → 页面浏览 → 显示高级设置」中关闭“基于浏览器历史事件的页面变化”。上线后可通过 GA4 实时报告检查访问，或启用调试模式后通过 DebugView 验证首次访问及客户端页面切换。

`/sitemap.xml` 从首页、`app/data/tool-categories.ts` 中的分类和 `app/data/tools.ts` 中 `status: 'ready'` 且 `indexable: true` 的工具生成，覆盖所有五种语言；`/robots.txt` 指向该 sitemap。未上线工具保留 `noindex`，不进入 sitemap；工具上线并填充内容后，移除对应页面的 `noindex`，并在工具数据中设置 `indexable: true`。生产环境必须把 `NUXT_PUBLIC_SITE_URL` 配置为正式 HTTPS 域名。

所有页面通过 `usePageSeo` 提供必填的本地化 title 和 description，并统一输出 robots、Open Graph 与 Twitter 分享标签，分享图复用站点图标。`useLocaleHead` 输出 canonical、HTML lang 和公共页面的五语言 hreflang；canonical 和分享 URL 不包含查询参数。

启动开发服务器后，运行 `pnpm check:seo http://localhost:3001 http://localhost:3000`，两个参数分别为请求地址和 `NUXT_PUBLIC_SITE_URL`。审计会检查每个页面在五种语言下实际返回的 HTML、分享图、旧路径的 301 重定向，以及 sitemap 与页面 canonical、robots、hreflang 的一致性和 robots.txt 中的 sitemap 地址；新增页面也必须加入审计列表。

`/terms`、`/privacy`、`/refund-policy` 是明确的待发布占位页，没有复制原站法律条款，上线前填写自己的内容。

## 部署到自己的 Worker / D1

默认工具站模式不需要 D1、Clerk 或 Creem。先登录 Wrangler：

```sh
pnpm exec wrangler login
```

编辑 `wrangler.jsonc`：Worker name；将 `APP_ENVIRONMENT` 改为 `production`、`APP_URL` 与 `NUXT_PUBLIC_SITE_URL` 改成自己的 HTTPS origin。按需添加自定义域名 routes，配置站点名称、GA ID。启用业务 API 时，再创建并绑定你自己的 D1，配置支付开关。

启用业务 API 时，生产 secrets 使用 Wrangler 独立设置（不要提交到源码）：

```sh
pnpm exec wrangler secret put NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY
pnpm exec wrangler secret put NUXT_CLERK_SECRET_KEY
pnpm exec wrangler secret put CREEM_API_KEY
pnpm exec wrangler secret put CREEM_WEBHOOK_SECRET
```

Clerk publishable key 是公开配置，也可作为 vars；secret key 和 Creem keys 必须保持服务端 secret。构建环境的 `.env`/CI 也需配置两个 Clerk keys，以启用 Clerk 模块。以上命令仅为操作说明，本次抽取未执行。

```sh
# 以下数据库步骤仅在启用业务 API 时需要
pnpm db:deploy
pnpm db:seed
# 在自己的远端 D1 执行正式商品映射 SQL
pnpm cf-typegen

# 默认工具站模式只需构建检查和部署
pnpm run deploy:check
pnpm run deploy
```

`deploy` 检查生产 origin，仅在启用业务 API 时提示缺少 D1 或 Clerk 配置。`deploy:check` 仅构建和 dry-run 打包，不验证远端 secrets、Clerk 登录或真实支付。生产部署不会自动上传本地 `.env`。

## 验证和开发

```sh
pnpm test:unit
pnpm typecheck
pnpm lint
pnpm build
pnpm db:check
pnpm preview:worker
```

`db:deploy-local` / `db:seed-local` 只修改本地模拟 D1；无 `local` 的对应命令操作你配置的远端 D1。Worker 预览默认端口 8787，测试支付时将 `.dev.vars` 中的 APP_URL 改成实际访问 origin。

核心文件：`shared/billing-catalog.ts`（商品）、`server/utils/zBilling`（支付核心）、`server/api/webhooks/creem.post.ts`（到账/退款）、`server/database/schema/index.ts`（数据库）、`app/plugins/analytics.client.ts`（GA）、`nuxt.config.ts` / `wrangler.jsonc`（运行配置）。

### Nuxt 4.5.2 升级说明

升级后已验证类型检查、lint、139 项单元测试、普通构建、启用 Clerk 模块的构建以及 Worker dry-run。开发服务器首页响应正常。当前上游 Nuxt CLI 的 `@bomb.sh/tab` 对 `cac` 的 peer 版本声明，以及 Nuxt DevTools 的 Vite hook 会出现兼容性警告；本次检查未发现影响启动或构建。真实 Clerk 登录和 Creem 支付仍需使用自己的配置验证。
