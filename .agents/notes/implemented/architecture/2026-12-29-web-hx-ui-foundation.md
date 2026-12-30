# Agent Note: web 前端的共享件只用 @hx/ui, 本地不留组件库

Status: implemented

Decision-ID: web-hx-ui-foundation

## Code

- `web/src/utils/tint.ts`

## Problem

`web/src/components/ui/*` 是手写的 shadcn 风格组件 (Button, Modal, Select, Toast 等), 颜色写死在
Tailwind 3 配置里的 GitHub 暗色 hex, 只有暗色. 用户的前端规则要求所有前端用 HX-UI (`@hx/ui`),
颜色, 圆角, 阴影, 间距只走 HX-UI 令牌, 亮暗都要能用

## Decision

- `@hx/ui` 2.31.0 的 Release tgz 放进仓库 `web/vendor/hx-ui-2.31.0.tgz`, 依赖写 `file:vendor/hx-ui-2.31.0.tgz`
  (lock 保留同一 integrity): npm 12 默认 `allow-remote=none` 拒装远程 URL 依赖 (EALLOWREMOTE),
  且本地, CI, Docker (`web/Dockerfile` 先 `COPY vendor`), 离线装的是同一份产物. 升级 = 放入新 tgz, 删旧的,
  改 `package.json` 路径后重生成 lock. `scripts/dev.sh` 在 lock 比 `node_modules/.package-lock.json` 新时先 `npm ci`
- 按 `@hx/ui` README 走 Tailwind v4: `index.css` 里
  `@import "tailwindcss"` + `@import "@hx/ui/tailwind.css"`, `@tailwindcss/vite` 插件,
  `ThemeProvider` + `themeScript` (vite 插件注入 head) + `<Toaster />`, toast 直接用 `sonner`
- 删掉 `components/ui/*`, 调用方一次性改用 `@hx/ui/ui/<name>`: Button, Card, Input + Field,
  Badge, Dialog, Checkbox, ConfirmDialog, PaginationBar, Spin, Empty; 侧栏用 `@hx/ui/ui/sidebar`
- 下拉用 `@hx/ui/ui/option-select` (2.31 起的业务特化, 本地适配已删), 标签由 `Field` 包;
  只留薄适配 `tint` (调用方给的强调色转徽章样式). 不新写组件; HX-UI 缺的件 (页头 `Topbar`) 保留最小实现,
  报给 HX-UI 补
- 迁移期间旧页面的 `gh-*` 类名由 `index.css` 的 `@theme inline` 映射到 HX-UI 令牌 (过渡桥); 页面全部迁完后
  映射已删, 不再新增 `gh-*` 类

## Alternatives considered

- **什么都不做 / 复用现有**: 本地组件已经能用, 零改动. 否决: 违反用户 "必须用 HX-UI, 只用令牌" 的规则,
  只有暗色, 且两套组件并存会让后续页面迁移各自造轮子
- **保留远程 URL, 让用户设 `allow-remote`**: 不进仓库二进制, 升级只改一行. 否决: 每台机器, CI, Docker
  都要改 npm 配置, 漏一处就装不上, 正是 issue #60 的故障; 也依赖 GitHub Release 在线
- **改用 GitHub Packages registry**: 正规 registry 语义, 不受 `allow-remote` 限制. 否决: 安装要令牌,
  Docker 构建得注入 secret, 本地和 CI 都多一份凭据管理, 对一个私有前端的单依赖不值
- **保留旧组件名做兼容层 (Button 包一层映射 variant)**: 调用方一行不改, 迁移最快. 否决: 用户明确不要
  兼容层与新旧并行, 包装层会长期存活并挡住 HX-UI 的新属性
- **页面里的 `gh-*` 类名一次性全换成 HX-UI 令牌类**: 一步到位不需要过渡桥. 否决: 那是逐页迁移的工作,
  一次改动几千行样式无法审, 映射到令牌后亮暗已能工作

## Consequences

亮暗主题可切换 (侧栏 ThemeToggle), 全站颜色来自 HX-UI 令牌. CSS 体积比基线大 (令牌与组件类名),
Tailwind 只扫打进包的 @hx/ui 模块, 见 `2026-12-29-web-css-hx-ui-sources.md`. 卡片 (`Card`) 调用方带 `block py-0` 保住原排版, 页面迁移时再去掉
