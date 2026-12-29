# Agent Note: 消息时间库内存无时区 UTC, 出 API 时补成 ISO 8601 + Z

Status: implemented

Decision-ID: message-times-utc-iso

## Code

- `server/src/hx_email/server/mail/imap/helpers.py`
- `server/src/hx_email/api/serializers.py`
- `server/src/hx_email/api/impl/overview/notification_routes.py`

## Problem

`parse_date` 把邮件 Date 头 `astimezone()` 成**服务器本地**墙钟再存成 `YYYY-MM-DD HH:MM:SS`; `created_at` (SQLite `datetime('now')`) 与 `now_iso()` 兜底却是 UTC. 同一张表里两种基准, 都不带时区. 前端 `parseDateTime` 把无时区串当浏览器本地时间解析, 所以容器跑 UTC (compose/Dockerfile 没设 TZ) 而浏览器在 UTC+8 时, 新信显示成 8 小时前 (issue #41, PR #42 第 2 点, 审计 F-BE-05). 服务器不在 UTC 时, IMAP 时间与 `created_at` 又互相错开.

## Decision

- 库内格式不变, 基准统一成 UTC: `parse_date` 改为 `astimezone(UTC)`; Date 头本身无时区时原样当 UTC.
- API 输出层统一打标: `api/serializers.py` 的 `utc_iso` 只把形如 `YYYY-MM-DD[ T]HH:MM:SS[.fff]` 的无时区串改成 `YYYY-MM-DDTHH:MM:SS[.fff]Z`; 已带 `Z`/偏移的 (Graph 的 `receivedDateTime`)、空串、其它格式原样返回. `serialize_message_times` 处理 `received_at` / `created_at` / `date` 三个键.
- 接入的接口: `GET /usable-emails/{id}/messages`, `GET /overview/latest-messages`, `GET /notifications`, `GET /emails/{addr}`, `GET /emails/{addr}/{id}`, `POST /emails/batch`.
- 前端 `parseDateTime` 已经按显式时区解析带 `Z` 的串 (`web/src/utils/time.test.ts` 已有用例), 不用改.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是只要服务器与浏览器同一时区就显示正确. 否决: 默认的容器部署就是 UTC, 国内用户普遍 UTC+8, 用户直接看到错误时间.
- 照 PR #42 只在 API 层补 Z, 不改 `parse_date`: 最强理由是不碰写入路径. 否决: `parse_date` 存的是服务器本地墙钟, 只在服务器跑 UTC 时才真是 UTC; 非 UTC 服务器上补 Z 会把时间标错.
- 保留本地墙钟, 出 API 时按服务器时区换算: 最强理由是旧数据不用动. 否决: `created_at` 与 `now_iso()` 兜底本来就是 UTC, 同表混用两种基准无法按列统一换算.
- 写迁移把旧行改成 UTC: 最强理由是旧数据也立刻正确. 否决: 库里分不清一行来自 IMAP (本地) 还是 Graph/兜底 (UTC), 也不知道当时的服务器时区; 默认容器部署本来就存的 UTC, 不需要迁移.
- 把函数放进路由文件 (PR #42 的做法): 否决: 路由文件不放私有工具函数, 序列化本来就在 `api/serializers.py`.

## Consequences

非 UTC 时区的裸机部署, 升级前由 IMAP 存下的旧行仍是本地墙钟, 现在会被标成 UTC, 显示偏差为服务器时区偏移; 新信正确. 去重唯一索引不含 `received_at` (有 UID 时 body_hash 用 UID), 改基准不会重复入库. 邮件通知 (Telegram 等) 正文里的 `Received:` 现在是 UTC 文本. 外部 API (`server/external_api`)、临时邮箱、messaging 的时间字段不在本次范围.
