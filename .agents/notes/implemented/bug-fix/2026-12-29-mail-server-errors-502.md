# Agent Note: 邮件接口遇到邮件服务器失败返回 502 并带原因

Status: implemented

Decision-ID: mail-server-errors-502

## Code

- `server/src/hx_email/api/impl/mail/email/routes.py`

## Problem

`GET /emails/{addr}`, `GET /emails/{addr}/{id}` 与 `GET /emails/{addr}/extract-verification` 直接调用 MailboxProvider. IMAP 连不上, 登录失败, 文件夹不存在时, `imap/session/fetch.py` 把底层异常包成 `RuntimeError` 抛出, 路由不处理, 接口返回 500 和一段 traceback, 前端只能显示 "Internal Server Error", 用户分不清是服务坏了还是邮箱配置有问题.

## Decision

路由层用 `mail_server_errors()` 上下文把 `RuntimeError` 与 `OSError` 映射成 502, detail 为 `邮件服务器请求失败: <原因>`, 原因就是 provider 给出的文本 (例如 `[Errno 111] Connection refused`, `IMAP login failed (wrong password/app-password): ...`). 502 表示本服务正常, 是上游邮件服务器出错. 只改 API 层, 不动 `email_service.py` (那里的分页问题属于外部 PR #42).

`POST /emails/batch` 原本就按账号捕获异常并在结果里给出 error, 不变.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是 500 也算失败, 调用方照样能感知. 否决: 500 把上游故障伪装成本服务故障, 也丢掉了能让用户自己排查的原因文本.
- 登录失败单独映射成 401 或 422: 最强理由是凭证错误是用户可修的问题, 语义更细. 否决: 401 会被前端当成本系统会话失效而登出; provider 目前只把 XOAUTH2 拒绝单独分类, 普通密码错误仍是 RuntimeError 文本, 拆细要先改 provider 的异常体系.
- 全局 exception handler 把 RuntimeError 映射成 502: 最强理由是覆盖所有路由. 否决: 本服务自己的 RuntimeError 也会被说成 "邮件服务器出错", 误导排查.

## Consequences

这三个接口里任何 RuntimeError 或 OSError 都会报成 502, 包括 provider 之外的代码抛出的; 目前这几条调用链里只有 provider 会抛这两类. 其它直接调 provider 的接口 (外部 API 等) 不在本次范围.
