# Agent Note: Noto Sans SC 子集由脚本按 web 实际用字生成, 不改用纯系统字体

Status: implemented

Decision-ID: web-cjk-font-subset

## Code

- `scripts/subset_fonts.py`

## Problem

`web/src/assets/fonts/NotoSansSC-*.woff2` 是一次性手工子集, 缺页面用到的 148 个汉字 (插, 阅, 拖, 筛...),
没有 PingFang / 微软雅黑的系统 (Linux, 部分 Android) 上侧栏显示成 "消息　件" (审计 F-FE-12, F-PF-09)

## Decision

`scripts/subset_fonts.py` 从 google/fonts 固定提交的 Noto Sans SC 可变字体 (校验 sha256) 先按用字裁剪,
再实例化 400/500/700 三个字重, 写回同名 woff2. 用字 = `web/src` 非测试 ts/tsx/css 与 `index.html` 的
非 ASCII 字符, 加被引用的 `@hx/ui` 组件运行期文案里的汉字, 加全部可打印 ASCII. `--check` 只校验缺字.
改页面文案后重跑. 结果 928 字全覆盖, 三个文件 139-142 kB -> 121-124 kB (去 hinting, 只留常用 OpenType 特性)

## Alternatives considered

- **什么都不做 / 复用现有**: 零工作量. 否决: 缺字在无中文系统字体的机器上直接是空白
- **删掉自带字体, 只用系统字体栈**: 0 字节, mac/Windows 本来就先命中 PingFang/雅黑, 自带字体基本不下载.
  否决: `@font-face` 在 `index.css` (页面迁移方所有), 且无中文字体的 Linux 会整页豆腐块
- **在 vite 构建里自动生成子集**: 不会漏跑. 否决: 要加 Python/字体依赖进前端构建, 每次构建多十几秒;
  `--check` 已能在门禁里发现漏跑

## Consequences

新增文案用了子集外的字时 `--check` 失败, 需重跑脚本并提交三个 woff2. 首次运行下载 17 MB 源字体到
`~/.cache/hx-email-fonts`
