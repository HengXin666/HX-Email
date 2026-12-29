# Agent Note: web/src 单文件 500 行门禁, 存量超限走只降不升的白名单

Status: implemented

Decision-ID: web-file-line-ratchet

## Code

- `scripts/check_web_lines.py`

## Problem

用户硬规则: 每个文件格式化后不超过 500 行. `web/src` 里有几个页面远超 (Accounts.tsx 四千多行),
要靠后续步骤拆, 但门禁今天就要是绿的, 且不能让它们继续长

## Decision

`scripts/verify.sh` 跑 `scripts/check_web_lines.py`: `web/src` 下 ts/tsx/css 超过 500 行即失败;
`scripts/web_lines_allowlist.txt` 记存量超限文件及其行数, 只许变少. 文件变短时门禁要求同步调低白名单,
降到 500 以下要求删条目, 所以白名单只会收缩
页面迁移合并后白名单已清空 (只留表头注释), 空白名单是合法状态, 之后任何超限文件都直接失败

## Alternatives considered

- **什么都不做 / 复用现有**: 现有 biome 与 knip 不管行数, 零成本. 否决: 规则没有机器校验就会被破
- **只记文件名不记行数**: 实现更简单. 否决: 白名单里的文件可以继续无限长
- **超限只告警不失败**: 不挡提交. 否决: 告警会被忽略, 用户要的是门禁

## Consequences

拆分页面的步骤需要同步改白名单; 新文件一旦超过 500 行直接失败
