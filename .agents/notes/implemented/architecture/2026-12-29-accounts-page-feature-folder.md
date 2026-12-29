# Agent Note: /accounts 拆成 pages/accounts 功能目录, 详情按选中代数丢弃过期结果

Status: implemented

Decision-ID: accounts-page-feature-folder

## Code

- `web/src/pages/Accounts.tsx`
- `web/src/pages/accounts/detail/useEmailDetail.ts`
- `web/src/pages/accounts/list/EmailList.tsx`
- `web/src/pages/accounts/AccountsToolbar.tsx`
- `web/src/pages/accounts/sidebar/GroupSidebar.tsx`
- `web/src/pages/accounts/bulk/useBulkSelection.ts`
- `web/src/pages/accounts/refresh/useAccountsRefresh.ts`

## Problem

`Accounts.tsx` 4,700 行, 一个文件装了分组栏, 列表, 详情, 六个弹窗, 批量操作和 SSE 刷新, 超过 web
文件 500 行硬线. 审计 (#48) 还查出: 快速切换邮箱后详情永远转圈 (F-FE-01, 自动拉取的 300 ms
计时器不取消且覆盖 `activeLoadIdRef`), 每次选中都打一次 IMAP (F-PF-06), 详情拿的是选中时的快照
(F-FE-07), 390 px 下三栏被裁掉 (F-FE-03), 搜索每键同步过滤 2,000 行 (F-PF-03)

## Decision

- 页面只做编排, 子件按职责放 `web/src/pages/accounts/{sidebar,list,detail,settings,add,bulk,refresh,model}`,
  每个文件 <= 500 行, 不留转发壳; 组件全用 `@hx/ui`
- 选中只存 `selectedEmailId`, 详情每次渲染从 context 取最新行
- `useEmailDetail` 用一个只由选中 effect 递增的代数 (generation): 所有异步回调只在代数未变时落状态,
  effect 清理时取消自动拉取计时器, 所以过期结果被丢弃且当前选中的 loading 一定复位
- 每次换代另开一个 AbortController, 清理时中止在途的读请求 (邮件页, 验证码历史, 绑定, 临时邮件);
  代数仍是正确性的依据, 中止只省掉网络. 手动 "拉取" (IMAP) 不中止, 服务端已在执行
- 选中时只在 `last_fetch_at` 早于 5 分钟 (或没有) 时自动拉取, 自动拉取失败只写在详情头不弹 toast;
  手动 "拉取" 照旧
- `< lg` 宽度单栏: 分组 / 列表 / 详情三选一, 头部按钮切换; `lg` 起恢复三栏
- 搜索词经 `useDeferredValue` 再过滤; `EmailCard` 是 `memo` 且回调按 id 传, 列表不用 framer `layout`
  动画 (每次提交都量全部卡片布局, 2,000 账号下是按键卡顿的大头)

## Alternatives considered

- **什么都不做 / 复用现有**: 单文件已能工作, 拆分有回归风险. 否决: 违反 500 行硬线, 且 F-FE-01
  的竞态源于同一组件里多个 effect 共享一个 ref, 不拆很难看清
- **只靠 AbortController, 不要代数**: 少一套状态. 否决: 被 `.catch` 吞掉的中止和计时器回调仍会落状态,
  代数是唯一能保证 A 的结果不覆盖 B 的判断
- **搜索去抖 (setTimeout 200 ms)**: 实现最简单. 否决: 固定延迟让快打字的人也要等, deferred 值在
  空闲时立即出结果且渲染可被打断
- **窄屏用抽屉 (Sheet) 放分组栏**: 列表常驻. 否决: 详情同样要单独占满屏, 三选一的单栏一套逻辑覆盖两者

## Consequences

刚拉过信的邮箱再次选中不会立刻看到 5 分钟内的新邮件, 要点 "拉取". 窄屏切栏丢失分组栏的悬停操作,
所以触屏 (`pointer-coarse`) 上分组的巡查/编辑/删除按钮常显
