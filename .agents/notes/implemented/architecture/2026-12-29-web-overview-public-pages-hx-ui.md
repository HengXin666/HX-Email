# Agent Note: 工作台与公开页 (首页, 登录, 隐私, 条款) 只用 @hx/ui 部件和令牌

Status: implemented

Decision-ID: web-overview-public-pages-hx-ui

## Code

- `web/src/pages/impl/OverviewWorkbench.tsx`
- `web/src/pages/Home.tsx`

## Problem

地基迁移 (web-hx-ui-foundation) 后这些页面还靠 `gh-*` 过渡类和写死的 hex 上色, 首页 hero 写死暗色渐变,
亮色主题下标题看不见; 工作台的 "最新邮件 / 邮箱" 切换和选中邮箱只在组件 state 里, 刷新即丢,
违反 "视图状态进 URL" 的前端规则

## Decision

- 工作台: 统计块用 `StatTile`, 资源流程 / 邮件 / 邮箱列表用 `ItemGroup roving` + `Item asChild button`
  (键盘 ↑↓ 可达, 选中态由组件画), 切换用 `Tabs`, 空态用 `Empty`. 视图写查询串 `?view=emails`
  (缺省 = 最新邮件, 切换进历史), 选中邮箱写 `?email=<id>` (replace, 不刷历史); id 不在可见列表时回落到第一个
- 颜色只用令牌类 (`text-info`, `bg-chart-1/10`, `bg-brand-soft`) 或 `var(--token)`; 分组色是用户数据,
  仍经 `tint` 上徽章, 没有分组色时不再补灰色 hex

- 首页与法务页: hero 底纹用 `Backdrop` (glow + grid, 跟随主题), 卡片用 `Card`, 入口用 `Button asChild` 包
  路由链接, 语言切换是两个 `aria-pressed` 按钮 (不用单选 ToggleGroup, 读屏与测试都按按钮找).
  窄屏 (< sm) 页头只留 logo 与语言切换: 390 宽下五个链接挤出右边缘, EN 按钮被截 (基线也如此);
  首页 / 隐私 / 条款在页脚都有, logo 本身回首页

- 登录页: 背景插画保留 (WebP: 背景 1600px q45 57.6 kB, 右侧图 q80 11.4 kB; 原 JPG/PNG 共 611.6 kB, F-PF-04), 表单卡是 `bg-card/80` 毛玻璃, 字段用 `Field` + `Input` (可见标签; 注册表单标签
  "注册用户名 / 注册密码" 与登录表单区分, 测试和读屏按标签找), 勾选用 `Checkbox`. 未激活的表单卡加
  `inert`. 右侧插画是不透明白底图, 文字放在 `bg-card/85` 底板上, 两种主题都可读. 滑动 250ms, 减弱动效时 0

- Token 工具页 "账号统计": 统计块用 `StatTile` (数值按凭证状态上 `text-success / text-destructive`),
  分组占比条用 `Progress`, 存活分段条与错误码条仍是令牌色 div (Progress 只有单段, 错误码要按类上色:
  `--destructive / --warning / --chart-3 / --chart-1 / --muted-foreground`), 取号输入用 `Input` + `Button`.
  面板拆分以 Token 工具页的 `pages/tools/token-tool/account-stats/` 为准

- `StatChart` 保留自绘 SVG, 只换令牌 (序列色缺省 `--chart-1..5`): `AreaTrend` 的提示框不显示逐点明细
  (巡航轮次的成功 / 失败数) 也不走 `valueFormatter`, 换过去会丢信息; 已报 HX-UI 缺口. `PatrolPanel` 用
  `Button` 与 `Progress`

## Alternatives considered

- **什么都不做 / 复用现有**: `gh-*` 已映射到令牌, 页面能用. 否决: 过渡桥要删, 写死的 hex 在亮色下失真
  (首页 hero 标题不可读)
- **切换和选中留在 state**: 改动更少. 否决: 刷新和深链接丢状态, 违反前端规则
- **StatChart 换成 AreaTrend**: 少一个本地图表. 否决: 丢掉逐点明细和百分比格式, 行为倒退
- **选中邮箱也 push 进历史**: 后退能回到上一个选中. 否决: 点几下列表就把后退键填满, 后退应离开页面

## Consequences

`/overview?view=emails&email=12` 可直接打开到某个邮箱; `OverviewEmailList` 的 props 不变,
另导出 `getEmailKindLabel` 供详情面板复用
