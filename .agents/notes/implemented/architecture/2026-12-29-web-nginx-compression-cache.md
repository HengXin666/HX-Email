# Agent Note: nginx 开 gzip, 带 hash 的 /assets 长缓存, 外壳文件每次重新验证

Status: implemented

Decision-ID: web-nginx-compression-cache

## Code

- `web/vite.config.ts`

## Problem

官方 nginx 镜像默认不开 gzip, 模板也没开; 所有静态文件要么没有缓存头, 要么 `no-store`, 带 hash 的 JS/CSS 每次整包重下,
36 px 侧栏图标也每次重下 (审计 F-PF-05)

## Decision

- `gzip on`, 覆盖 js/css/json/svg/manifest, `gzip_proxied any` 让 /api 的 JSON 也压缩; 不列 `text/event-stream`, SSE 照旧不缓冲
- `location ^~ /assets/` (Vite 输出带内容 hash): `public, max-age=31536000, immutable`
- index.html / SPA 路由 / 品牌页 / manifest / robots / favicon: `no-cache` (每次 304 验证, 不会拿到旧快照, 满足 Google 审核要求)
- 无 hash 的 PWA 图标: 缓存 1 天
- `theme-color` 按系统亮暗给两份, 值取 @hx/ui 的 `--background` (meta 里用不了 CSS 变量)

## Alternatives considered

- **什么都不做 / 复用现有**: `no-store` 保证 Google 审核拿到最新页面. 否决: `no-cache` 同样保证每次验证, 而 no-store 让带 hash 的大文件也永不缓存
- **brotli**: 比 gzip 再小 15-20%. 否决: 官方镜像没有 brotli 模块, 要自建镜像
- **构建时预压缩 (gzip_static)**: 省 CPU. 否决: 需要额外构建步骤和模块确认, 收益在这个流量下可忽略

## Consequences

新增无 hash 的静态文件要决定它的缓存策略, 默认会落进 SPA 回退的 `no-cache`.
