# Agent Note: 列表页搜索去抖, 只认最后一次请求的响应

Status: implemented

Decision-ID: web-list-latest-request-wins

## Code

- `web/src/pages/tools/shared/useRequestGuard.ts`

## Problem

邮箱池和审计日志的筛选/搜索每个按键发一次请求, 没有去抖也不管先后; 慢的旧响应晚到会盖掉新响应,
页面显示的列表和当前筛选对不上 (审计报告 F-FE-08)

## Decision

- 文本输入 (邮箱池的搜索, 分组 ID) 停 300ms 后才进请求参数 (`useDebouncedValue`)
- 每次加载先 `begin()` 拿到 `isCurrent`; 响应回来时若已有更新的请求或页面已卸载, 丢弃结果, 不写状态也不弹错

## Alternatives considered

- **什么都不做 / 复用现有**: 本地环境响应快, 竞态少见. 否决: 慢网或大数据量时会稳定复现, 用户看到错的页
- **AbortController 取消旧请求**: 连网络也省. 否决: `api/core.ts` 的 request 不收 signal, 改它超出页面范围;
  序号守卫在页面内即可保证显示正确
- **引入 TanStack Query**: 自带去重与竞态处理. 否决: 新依赖, 且 package.json 不归页面迁移管

## Consequences

去抖让搜索结果晚 300ms 出现; 被丢弃的旧响应不会报错
