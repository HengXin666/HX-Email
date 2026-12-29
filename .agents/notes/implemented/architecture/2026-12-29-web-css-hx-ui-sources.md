# Agent Note: Tailwind 只扫描打进包的 @hx/ui 模块, 列表由构建核对

Status: implemented

Decision-ID: web-css-hx-ui-sources

## Code

- `web/vite.config.ts`

## Problem

`@import "@hx/ui/tailwind.css"` 带着 `@source` 整个包 (97 个组件, 全部图表, 背景, 特效), 页面只用到
其中 49 个模块, CSS 产物 330,778 B (gzip 49.75 kB), 基线手写样式 48 kB. 实测分摊: 令牌/皮肤/关键帧
约 58 kB, src 自身类名约 103 kB, 用到的 @hx/ui 组件约 78 kB, 没用到的组件约 92 kB

## Decision

- `index.css` 不再引 `@hx/ui/tailwind.css`, 改为直接引它的两个样式层 (`styles/theme.css`,
  `components/ui/spin.css`), `@import "tailwindcss" source(none)` + `@source "./"` 只扫 src,
  再引 `hx-ui-sources.css` 里逐个列出的 @hx/ui 模块
- `hx-ui-sources.css` 由 vite 插件 `hxUiSources` 生成: 构建结束时取 bundle 里 renderedLength > 0 的
  @hx/ui 模块, 与文件不同就重写并让构建失败 (提交后重建即过), 列表不会漂移
- 同一插件在 buildStart 核对 `@hx/ui/tailwind.css` 的样式层都已被 `index.css` 引入, 包升级加了新层会失败
- 结果 238,970 B (gzip 37.22 kB), 各路由亮暗截图与改前逐像素相同 (数据变化处除外)

## Alternatives considered

- **什么都不做 / 复用现有**: 按 @hx/ui README 的用法, 零维护. 否决: 多出 92 kB 永远用不到的规则,
  每次首屏都要下载解析
- **手写 `@source not` 排除没用的目录**: 不用生成文件. 否决: 用没用按组件分, 不是按目录; 新用一个组件时
  排除规则会静默吞掉它的样式, 没有任何检查
- **用 import 静态分析算闭包**: 不依赖构建. 否决: `@hx/ui/data` 是桶文件, 静态闭包会把全部图表算进来
  (252 kB), 打包后的模块表才是真实用到的
- **再删掉用不到的皮肤 (quiet/multica/spectrum)**: 还能省一些. 否决: 要复制 theme.css, 包升级时容易漏改

## Consequences

新用一个 @hx/ui 组件时第一次 `npm run build` 会失败并改写 `hx-ui-sources.css`, 提交它再构建.
`vite dev` 不核对, 开发时新组件的类名要等列表更新后才有
