# Agent Note: 工作台冷启动只拉一次 overview, 最新邮件只在页面可见时轮询

Status: implemented

Decision-ID: overview-single-fetch-visible-polling

## Code

- `web/src/pages/Overview.tsx`

## Problem

审计 F-PF-08: 冷启动打开 `/overview` 时 `AppContext` 有 token 就 `refreshAll()`, 页面挂载又
`refreshOverview()`, `/workbench/overview` 每次请求两遍. F-PF-07: 工作台每 30 秒拉最新邮件,
标签页藏到后台也照拉, 只有分组 token 状态的轮询看了 `document.visibilityState`

## Decision

- `AppContext.refreshAll()` 启动时不拉 overview (见 web-app-context-split), 由工作台页每次挂载拉一次,
  冷启动正好一次请求. 工作台的刷新按钮同时刷新 overview
- 两边各自去重曾叠成冷启动零请求 (统计卡片 "平台绑定" 等一直是 0), 所以只留页面这一处
- 工作台最新邮件走共享的 `hooks/useVisiblePolling` (隐藏时停, 重新可见立即补一次)

## Alternatives considered

- **什么都不做 / 复用现有**: 多一次请求, 后台多几次轮询, 都不出错. 否决: 审计实测冷启动两次请求,
  后台标签页长期白跑请求
- **在 `AppContext` 里给 refreshOverview 去重 (in-flight promise)**: 根治所有调用方. 否决: 上下文已不在
  启动时拉, 唯一调用方是本页, 不需要去重
- **页面在冷启动 (overview 为 null) 时跳过, 交给上下文**: 原先的做法. 否决: 上下文拆分后不再拉, 两边都跳过
- **复用 `useGroupTokenStatusPolling`**: 已经看可见性. 否决: 它绑死上下文的 token 状态刷新,
  且隐藏时只跳过回调不停表; 通用 hook 留给 TempMail, 通知等其他轮询接入

## Consequences

从别页切回工作台会再刷一次 overview, 这是有意的 (数据可能已变)
