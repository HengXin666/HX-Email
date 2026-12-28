# Agent Note: IMAP 主机校验失败时报 "邮件服务器", 不再报 "代理"

Status: implemented

Decision-ID: mail-host-error-wording

## Code

- `server/src/hx_email/server/mail/imap/impl/address_guard.py`
- `server/src/hx_email/server/mail/email_accounts.py`
- `server/src/hx_email/api/impl/mail/account_routes.py`
- `server/src/hx_email/server/mail/impl/account_import/import_batch.py`

## Problem

新建, 修改, 导入邮箱账号时, `imap_host` 借用代理校验 `validate_proxy_host`. 邮件服务器域名解析失败时用户看到 `代理主机解析失败: ...`, 地址被拦时看到 `代理地址不允许(私网/保留地址)`, 但用户根本没填代理, 会去查错地方.

## Decision

`address_guard.py` 把校验主体收成 `_check_host(host, label)`, 对外提供两个入口: `validate_proxy_host` (label 为 "代理", 文案与原来逐字相同) 与新的 `validate_mail_host` (label 为 "邮件服务器"). 两者的地址策略完全一样, 包括回环, 私网与 docker 主机名的放行规则. 所有校验 `imap_host` 的调用点改用 `validate_mail_host`: `email_accounts.add_email_account`, `PUT /email-accounts/{id}`, `account_import/import_batch.py`, `accounts/account_transfer.py`.

`account_transfer.py` 所在目录已有决策 `2026-10-14-drop-provider-side-mail-deletion`, 本决策在那里不另设锚点.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是拦截本身是对的, 只是措辞问题. 否决: 错误文案把用户引向代理设置, 排查成本真实存在.
- 给邮件服务器单独写一套校验: 最强理由是两类目标将来可能需要不同策略. 否决: 现在策略相同, 复制一份只会让两边慢慢不一致; 需要分开时再给 `_check_host` 加参数.
- 在调用点捕获 ValueError 再替换文案: 最强理由是不动 address_guard. 否决: 四个调用点各写一遍字符串替换, 脆弱且易漏.

## Consequences

`imap_host` 的报错前缀变为 `邮件服务器地址为空`, `邮件服务器地址不允许(...)`, `邮件服务器主机解析失败: ...`. 代理相关文案不变. 私网策略 (#37 的 loopback/私网默认放行) 不在本次范围.
