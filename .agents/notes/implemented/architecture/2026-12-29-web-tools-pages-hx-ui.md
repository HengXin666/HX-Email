# Agent Note: 工具类页面用 @hx/ui 组合, 视图状态放查询串

Status: implemented

Decision-ID: web-tools-pages-hx-ui

## Code

- `web/src/pages/AuditLog.tsx`
- `web/src/pages/tools/shared/useQueryState.ts`
- `web/src/pages/tools/audit-log/auditColumns.tsx`
- `web/src/pages/tools/refresh-log/refreshColumns.tsx`
- `web/src/pages/tools/pool-admin/poolColumns.tsx`
- `web/src/pages/tools/temp-mail/TempMailDetail.tsx`

## Problem

审计日志, 刷新日志, 邮箱池, 发送邮件, 临时邮箱, 平台绑定, Token 工具这几页还是旧的 `gh-*` 类名和手写表格/页签/图表,
筛选, 分页, 选中项只在组件状态里, 刷新或分享链接就丢. 用户规则: 只用 HX-UI 组件与令牌, 视图状态进路由/查询串

## Decision

- 列表用 `@hx/ui/data` 的 `DataTable` (列 meta 管窄屏隐藏), 服务端分页时把一页数据交给它, 外面接 `PaginationBar`;
  列关掉排序, 顺序以服务端为准. 行详情用 `Sheet`, 行可键盘回车打开
- 筛选, 页码, 选中项, 页签写进查询串 (`useQueryState`): 筛选变更 push 历史并回到第 1 页, 逐键输入用 replace.
  `App.tsx` 的路由不归页面迁移管, 所以用查询串而不是新路径参数
- 状态色用 `Badge` 的 `dot` 令牌色 (success / warning / destructive / info / muted), 不再传 hex 给 `tint`
- 页头外壳 `ToolPage` 和筛选下拉 `FilterSelect` 只在这几页内部组合, 不当通用组件

## Alternatives considered

- **什么都不做 / 复用现有**: 旧页面经 `index.css` 的 `gh-*` 映射已能亮暗切换. 否决: 映射是过渡桥, 页面迁完才能删;
  手写表格不可键盘操作, 状态不进 URL 违反用户规则
- **新增 `/audit/:id` 这类路径参数**: 语义更强. 否决: 要改 `App.tsx`, 不在本次范围; 查询串同样满足深链与前进后退
- **保留行内展开**: 与旧版一致. 否决: `DataTable` 不支持展开行, 手搓展开等于自造表格; `Sheet` 在手机上也放得下

## Consequences

旧的 `hooks/usePagination` 无人使用后删除. 列表页的筛选与选中可以分享链接复现
