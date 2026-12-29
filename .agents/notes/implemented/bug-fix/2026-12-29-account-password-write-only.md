# Agent Note: 邮箱账号的 IMAP 密码只写不读

Status: implemented

Decision-ID: account-password-write-only

## Code

- `server/src/hx_email/api/serializers.py`
- `server/src/hx_email/api/impl/mail/account_routes.py`

## Problem

`serialize_email_account` 把 `imap_password` 明文放进响应, 列表 `GET /email-accounts` (一页 200 个账号), 详情, 新建, 修改, 停用接口都会回显. refresh_token 早已改成空串加 `has_refresh_token`, 密码却没有. 另外 `PUT /email-accounts/{id}` 收到 `password: ""` 时会把已存的密码清空, 前端一旦按 "表单回显什么就提交什么" 的写法改造, 就会静默删掉密码.

## Decision

- 响应里去掉 `imap_password` 字段, 只保留 `has_imap_password` (仍按 `effective_imap_password` 计算, 兼容把应用密码存在 refresh_token 里的旧 Gmail 账号).
- `PUT /email-accounts/{id}` 的 `password` 为 `null` 或空串都表示不修改; 只有非空值才覆盖.
- 显式导出 `GET /data/export` 仍带密码, 它是备份迁移用的完整数据, 不属于列表或详情读取.

前端 `web/src/pages/Accounts.tsx` 读 `acc.imap_password || ""`, 保存时发 `credPwd || null`, 字段缺失后表单为空, 不填即不改, 无需改前端. `web/src/utils/credential.ts` 已经认 `has_imap_password`.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是接口本来就要登录, 编辑框能直接显示旧密码方便核对. 否决: 一次列表请求就把全部账号的授权码发给浏览器, 进日志, 缓存与截图, 泄露面与收益不成比例.
- 返回打码值如 `ab****yz`: 最强理由是用户能认出是哪一个密码. 否决: 打码值会被表单当成新密码提交回来, 需要再加一层 "是否打码" 的判断; 授权码首尾字符也是秘密的一部分.
- 新增单独的 "查看密码" 接口: 最强理由是保留查看能力. 否决: 当前前端没有这个需求, 先不扩大接口; 需要时再加并单独审计.

## Consequences

任何调用方都无法再从读取接口取回密码, 只能通过导出拿到. 想清空密码不能再用空串, 需要删除账号或改为 OAuth 授权 (Google 授权流程会直接在库里清空 `imap_password`).
