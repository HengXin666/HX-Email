# Agent Note: 前端轮询按页面可见性停或放慢

Status: implemented

Decision-ID: web-visible-polling

## Code

- `web/src/hooks/useVisiblePolling.ts`

## Problem

浏览器通知轮询每 30 s 一次, 不看 `document.visibilityState`; 只有凭证状态轮询自己写了可见性判断 (审计 F-PF-07)

## Decision

- `useVisiblePolling(tick, { intervalMs, hiddenIntervalMs, immediate, active })`: 用 setTimeout 链,
  隐藏时按 `hiddenIntervalMs` (null = 停), 回到前台立刻补一次
- 凭证状态索引: 隐藏时停 (行为不变, 改用共享 hook)
- 浏览器通知: 隐藏时从 30 s 放慢到 120 s, 不停. 通知的用处就是用户在别的标签页时提醒新邮件, 隐藏时停等于关掉这个功能;
  未开通知或未授权时 `pollOnce` 本来就不发请求
- 工作台最新邮件 (30 s), 临时邮箱收件箱 (15 s), QQ 扫码 (3 s): 隐藏时停. 页面里不另写可见性计时器

## Alternatives considered

- **什么都不做 / 复用现有**: 各处自己写 setInterval. 否决: 可见性逻辑已经有两份, 页面里还有三处 (工作台 30 s、临时邮箱 15 s、QQ 扫码 3 s) 要接
- **通知轮询隐藏时也停**: 最省请求. 否决: 后台标签页收不到新邮件通知, 用户会以为功能坏了
- **服务端推送 (SSE/WebSocket)**: 实时且不轮询. 否决: 新增长连接和断线重连, 超出本次范围

## Consequences

页面里的轮询 (Overview, TempMail, Messaging) 属于各页面, 迁到这个 hook 由页面那组做.
