# Agent Note: web 路由按需加载, Login 同步, react/motion 独立 vendor 块

Status: implemented

Decision-ID: web-route-splitting

## Code

- `web/src/App.tsx`

## Problem

基础迁移后 web 打成一个 1.07 MB 的 JS 块 (gzip 333 kB). 公开页 (登录/首页/隐私) 也要下载全部工作台代码,
弱网手机上登录表单 4.8 s 才可见 (审计 F-PF-01)

## Decision

- 除 Login 外所有路由 `React.lazy`; 已登录壳 `ProtectedLayout` 放在 `components/layout.tsx` 并懒加载,
  `RequireAuth` 渲染时同时触发壳与页面的 import, 避免两级瀑布
- Suspense 占位用 `@hx/ui` Skeleton (Spin 带 40 余种形态, 过重); 页内 Suspense 在 `main` 里, 切页时侧栏常驻
- Login 保持同步: 它是未登录首屏, 懒加载只会多一次往返
- `web/vite.config.ts` 的 `manualChunks` 只拆 react(+router) 与 framer-motion 两个稳定 vendor 块, 其余交给 Rollup 按路由切
- 根上的 `TooltipProvider` 去掉: `SidebarProvider` 自带, 公开页不再带 radix tooltip + floating-ui

## Alternatives considered

- **什么都不做 / 复用现有**: 单块最简单, 一次下载后切页无等待. 否决: 登录页多下 620 kB JS, 弱网首屏慢 1 s 以上
- **Login 也懒加载**: 主块更小. 否决: 首屏多一次串行请求, 抵掉体积收益
- **把 @hx/ui / radix 整体拆成 vendor 块**: 缓存更稳. 否决: 登录页会被迫下载工作台才用的组件

## Consequences

首次进入某个工作台页面多一次小块请求 (react-router 用 transition 导航, 旧页面在加载期间保持). 新增路由要加进
`App.tsx` 的 `PROTECTED` 表
