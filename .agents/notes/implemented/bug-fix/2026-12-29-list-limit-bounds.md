# Agent Note: 已存邮件与审计日志列表的分页参数设上下限

Status: implemented

Decision-ID: list-limit-bounds

## Code

- `server/src/hx_email/api/audit_routes.py`
- `server/src/hx_email/api/impl/mail/usable_email_routes.py`

## Problem

`GET /usable-emails/{id}/messages` 与 `GET /audit-logs` 的 `limit` 没有上限, `limit=-1` 在 SQLite 里等于不限条数, `limit=1000000` 也照收. 已存邮件带完整正文, 一次请求就能把一个邮箱的全部正文读进内存再序列化; `offset` 为负数也不报错.

## Decision

两处都改为 `limit` 取 1 到 200, `offset` 不小于 0, 越界返回 422. 上限 200 与 `refresh-logs` 和网关 REST 接口一致. 前端现有调用最大是 100 (已存邮件) 和 50 (审计日志), 不受影响.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是这两个接口都要登录, 审计日志还要管理员. 否决: 登录用户的一次误调用或脚本就能拉出全部正文, 拖慢整个实例; 负 offset 的结果也没有意义.
- 越界时静默截断到 200: 最强理由是调用方不会因为参数报错. 否决: 调用方会以为拿到了全部数据; 与已有接口的 422 行为不一致.

## Consequences

需要更多数据的调用方必须按 `offset` 分页. 外部脚本若传过 `limit=-1` 取全部, 现在会收到 422.
