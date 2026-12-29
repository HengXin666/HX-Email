# Agent Note: AppContext 拆成登录态 / 数据 / 动作三个 context

Status: implemented

Decision-ID: web-app-context-split

## Code

- `web/src/store/AppContext.tsx`

## Problem

AppContext 每次渲染新建 value 对象, 任何一个列表 (分组、邮件、账号、凭证索引) 落地都让所有 `useApp()` 使用者重渲染,
包括只看登录态的路由守卫和侧栏 (审计 F-PF-03 的 context 部分)

## Decision

- 三个 context: 登录态 (user/token/登录登出, 导出为 `useAuth()`), 列表数据, 动作 (refresh/create 等, 引用稳定);
  每个 value 都 `useMemo`. 数据和动作的单独 hook 暂不导出 (knip 拦未用导出), 页面要细粒度订阅时再导出
- `useApp()` 保留, 合并三者给旧页面用, 页面不用改
- 壳层 (`App.tsx` 路由守卫, `layout.tsx` 侧栏) 改用 `useAuth()`, 列表刷新不再重渲染它们
- 有 token 没本地用户时调新加的 `GET /auth/me`, 不再伪造 `{id:1, is_admin:true}` (F-FE-13)
- 会话过期与退出时清掉列表数据

## Alternatives considered

- **什么都不做 / 复用现有**: 一个 context 最简单. 否决: 侧栏和路由守卫随每个列表重渲染, 账号页冷启动重渲染的 fiber 数翻倍
- **只给 value 加 useMemo**: 改动最小. 否决: provider 每次状态变化 value 都会变, 订阅者照样全部重渲染
- **换 Zustand 之类带 selector 的 store**: 订阅粒度最细. 否决: 新依赖, 且 20 处页面调用都要跟着改

## Consequences

页面测试里 mock `store/AppContext` 时只 mock 了 `useApp`; 被测组件若改用 `useAuth` 等, mock 要补上对应导出.
