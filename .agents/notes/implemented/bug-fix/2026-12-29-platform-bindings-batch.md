# Agent Note: 平台页一次取全部绑定, 不再按邮箱逐个请求

Status: implemented

Decision-ID: platform-bindings-batch

## Code

- `server/src/hx_email/api/impl/platform_routes.py`
- `server/src/hx_email/server/workspace/platforms.py`
- `web/src/pages/tools/platforms/usePlatformBindings.ts`

## Problem

`/platforms` 为每个邮箱发一次 `GET /usable-emails/{id}/platform-bindings` 再在前端按平台归并.
2000 个邮箱时打开页面发 1485 个绑定请求, 13.2 s 才停 (2 核测试机)

## Decision

- 新增 `GET /platform-bindings`: 返回当前用户全部绑定, 行形状与按邮箱的接口相同 (带 `usable_email_id`),
  两个接口共用一段 SQL
- `usePlatformBindings` 改为一次调用, 按 `usable_email_id` 对上 context 里的邮箱再按平台归并;
  对不上的 (已删或不在列表里的邮箱) 跳过, 与原先只看列表里邮箱的行为一致
- 按邮箱的接口保留: 账号详情和外部调用方在用

## Alternatives considered

- **什么都不做 / 复用现有**: 每个请求很小. 否决: 请求数随邮箱数线性增长, 浏览器 6 并发排队, 页面十几秒才稳定
- **`GET /platforms` 里内联每个平台的绑定邮箱**: 也是一次请求. 否决: 平台列表被搜索框和计数复用, 内联会让每次搜索都带全部绑定
- **前端限并发 / 分批**: 不动后端. 否决: 只削峰不减量, 总耗时不变

## Consequences

绑定很多时一次响应变大 (每行约 100 B, 万级绑定约 1 MB), 但只有一次往返
