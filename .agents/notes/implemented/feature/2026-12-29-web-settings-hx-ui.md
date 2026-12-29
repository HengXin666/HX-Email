# Agent Note: 设置页用 @hx/ui Tabs, 当前 tab 放在 ?tab= 查询串

Status: implemented

Decision-ID: web-settings-hx-ui

## Code

- `web/src/features/settings/SettingsControls.tsx`
- `web/src/features/settings/automation/AutomationSettingsTab.tsx`
- `web/src/features/settings/tabs/ApiSecuritySettingsTab.tsx`

## Problem

`/settings` 的 6 个 tab 是手写按钮 + framer-motion 下划线, 状态只在组件里, 刷新或分享链接都回到「基础」.
各卡片是 `Card` + 手写小标题 + `gh-*` 类, 开关是自绘 `role=switch` 按钮, 没有可读名称 (F-FE-11).
用户的前端规则要求视图状态进 URL, 只用 HX-UI 组件和令牌

## Decision

- `pages/Settings.tsx` 用 `@hx/ui/ui/tabs`, 当前 tab 读写 `?tab=<key>`; 基础 tab 不写参数, 未知或无权限
  的值回到基础. 只有管理员能看到除基础外的 5 个 tab
- 每块设置是 `SettingsSection` (Card + CardHeader/CardTitle/CardAction), 开关是 `ToggleRow` =
  `Field orientation="horizontal"` + `Switch`, 名称和说明由 Field 连好; 测试结果和提示用 `Alert`,
  空态用 `Empty`, 状态行 `StatusRow` 是 `<dl>` 里的一行, 用户列表是 `@hx/ui/data` 的 `DataTable`,
  已有 API Key 时用 `CopyField`; 还没有 Key 时换成普通一行, 因为 `CopyField disabled` 会让放在它
  actions 里的「生成」也点不到. 删除上游用 `ConfirmDialog` 代替 `window.confirm`
- 保存模型不变: 各 tab 只改本地 settings, 右上「保存设置」统一 PUT; 注册开关仍即时保存

## Alternatives considered

- **什么都不做 / 复用现有**: 已经映射到令牌, 亮暗能用. 否决: 违反视图状态进 URL 与只用 HX-UI 的规则,
  开关读屏无名
- **路径参数 `/settings/:tab`**: 更符合「视图状态放路径参数」. 否决: 路由表在 `App.tsx`, 不归本次改动;
  查询串不改路由即可深链, 前进后退, 硬刷新. 以后改成路径参数只需换 `Settings.tsx` 里的读写
- **保留 framer-motion 下划线与 tab 切换动效**: 原有观感. 否决: HX-UI Tabs 自带 line 变体与过渡,
  两套动效并存, 且原实现没有减弱动效终态

## Consequences

`/settings?tab=automation` 这类链接可直接打开对应 tab. 非管理员只看到基础 tab, 其中系统级刷新配置
(错峰, 并发, 定时刷新) 也只对管理员显示, 因为只有管理员能保存
