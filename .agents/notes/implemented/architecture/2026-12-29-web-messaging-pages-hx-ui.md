# Agent Note: 消息插件 / 消息订阅 / API 接入三页按功能拆分并只用 @hx/ui

Status: implemented

Decision-ID: web-messaging-pages-hx-ui

## Code

- `web/src/pages/Messaging.tsx`
- `web/src/pages/messaging/useQqLogin.ts`

## Problem

`Messaging.tsx` 928 行, 一个组件里 25 个 useState, 超过 web/src 500 行硬限. 三页都还是旧样式:
状态色写死 hex 再经 `tint` 着色, `window.confirm` / `window.prompt` 做删除确认和踢人输入,
复制按钮没有可读名称 (审计 F-FE-11), 选中的实例 / 订阅 / 标签刷新即丢. QQ 二维码每 3 秒轮询,
页面在后台也不停 (F-PF-07)

## Decision

- `Messaging.tsx` 只做编排; 状态拆成三个 hook (`useInstances` 列表与卡片动作, `useConsole` 会话与发送,
  `useQqLogin` 扫码登录), 视图拆成 `pages/messaging/` 下的组件, 每个文件远低于 500 行
- 只用 `@hx/ui` 组件与令牌: 状态用 `Badge dot`, 列表用 `Item`, 复制用 `CopyField` 并给每个按钮
  `copyLabel` (如 "复制认证方式"), 删除用 `ConfirmDialog`, 踢人 / 禁言用 `GroupActionDialog` 表单
- 选中状态进 URL: `/messaging?instance=`, `/subscriptions?sub=`, `/api?tab=`, 刷新与分享链接保持原位
- 二维码轮询只在 `QrPanel` 挂载时经 `hooks/useVisiblePolling` 运行: 对话框关闭或未到二维码阶段时没有计时器,
  标签页隐藏时停表, 回到前台立即补拉一次
- 行为沿用原样的怪点不在这里修: 禁言固定 10 秒 (文案仍说分钟), 卡片 "关" 引擎时一并打开登录框

## Alternatives considered

- **什么都不做 / 复用现有**: 旧页面能用, 零风险. 否决: 违反 500 行门禁与 "只用 HX-UI 令牌" 的规则,
  浅色主题下写死的 hex 对比度不够, 审计缺陷继续存在
- **只机械拆文件, 保留 `tint` 与 `window.confirm`**: 改动最小, 行数立刻达标. 否决: 原生对话框不跟主题,
  无法测试, 而 `Badge dot` / `ConfirmDialog` 在 HX-UI 里现成可用
- **二维码轮询保留在 hook 里, 用可见性判断跳过回调**: 一处逻辑. 否决: 对话框关闭时也一直挂着 3 秒计时器;
  放进只在显示二维码时挂载的组件, 生命周期天然正确

## Consequences

三页亮暗主题都可用, 键盘可达. `?instance=` 指向已删除的实例时自动清掉参数. 原 `window.confirm` 测试路径
改为点确认对话框按钮
