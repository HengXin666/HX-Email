# Agent Note: 接口错误统一转成中文提示

Status: implemented

Decision-ID: web-api-error-messages

## Code

- `web/src/api/errors.ts`

## Problem

core.ts 在 5 处各自拼错误: 500 直接显示 "Internal Server Error", 422 显示 `JSON.stringify(detail)` 的原始 pydantic 数组 (审计 F-FE-09)

## Decision

- `formatApiError(status, body)` 一处处理: 中文 detail 原样; 英文 detail 前面加状态码的中文含义 (保留原文便于排查);
  5xx 的纯英文状态短语只显示中文; 422 数组按字段逐条翻成中文 (常见 pydantic 类型有中文, 其余用原 msg)
- 非 JSON 的 2xx 响应、没有响应体也改成中文

## Alternatives considered

- **什么都不做 / 复用现有**: 每处 3 行, 直接读 detail. 否决: 用户看到英文或 JSON 串, 且 5 份拷贝一改要改 5 处
- **后端统一返回中文 detail**: 根上解决. 否决(本次): detail 散在几百处, 而外部 API 调用方依赖英文原文; 前端翻译不影响他们
- **完全替换成中文、丢掉英文原文**: 更整洁. 否决: 英文 detail 是唯一能定位到具体后端分支的线索, 登录页 e2e 也按原文断言

## Consequences

新增常见状态码或 pydantic 错误类型时加到 `errors.ts` 的表里.
