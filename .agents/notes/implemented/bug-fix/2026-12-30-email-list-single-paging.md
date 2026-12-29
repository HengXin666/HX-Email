# Agent Note: 邮件列表只分页一次, 由 provider 负责 skip/top

Status: implemented

Decision-ID: email-list-single-paging

## Code

- `server/src/hx_email/server/mail/impl/email_service.py`
- `server/src/hx_email/server/mail/graph/fallback_provider.py`

## Problem

`GET /emails/{addr}?skip=&top=` 调 `fetch_emails`. `MailboxProvider.read_messages` 的契约已经按 skip/top 返回那一页 (IMAP 在 `imap/session/fetch.py` 里按 UID 切片), `fetch_emails` 又用同样的 skip 对这一页再切一次, 所以 skip>0 恒为空列表, has_more 也算错 (PR #42 第 3 点, 审计 F-BE-03). 同时 `FallbackMailProvider` 的 Graph 路径根本不看 skip, 只是之前被二次切片掩盖了: 一旦去掉二次切片, Outlook 的第二页会重复第一页.

## Decision

- `fetch_emails` 不再切片, 直接用 provider 返回的这一页. 向 provider 多要 1 封 (`top + 1`), 多出来的那封只用于判断 `has_more`, 不返回; 这样整好落在最后一页时 has_more 为 false, 不会多翻一次空页.
- 没有 message_id 时的兜底 id 用全局位置 `skip + idx + 1`, 与 `get_email_detail` 的 IMAP 位置索引一致.
- `FallbackMailProvider.read_messages` 走 Graph 时取 `skip + top` 封再丢掉前 skip 封, 让两条路径的分页语义相同. Graph 客户端没有 `$skip`, 这样不用改它.
- `batch_fetch_emails` 调 provider 时不传 skip, 自己切一次, 本来就只分页一次, 不变.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是前端目前只请求第一页, 用户还没撞上. 否决: 这是公开 API, 外部调用者和后续翻页都会拿到空列表, 且 has_more 给出错误信号.
- 按 PR #42 用 `len(raw) >= top` 判断 has_more: 最强理由是不用多取一封. 否决: 总数恰为 top 的整数倍时最后一页仍报 has_more=true, 调用方会再翻一次空页; 多取 1 封的代价可以忽略.
- 让 provider 不分页, 由 service 统一切片: 最强理由是只有一处分页逻辑. 否决: IMAP 会因此把整个文件夹拉下来, 分页本来就是为了只 FETCH 需要的 UID.
- 给 Graph 客户端加 `$skip`: 最强理由是不多拉前面的信. 否决: 要改 graph_client 的请求与测试, 而这里的 skip 由界面翻页产生, 量很小.

## Consequences

Graph 路径翻到第 n 页时会拉 `skip + top` 封再丢弃前面的; Graph 对 `$top` 有上限, 超出时的行为没有实测; 若 Graph 请求因此失败, 按原有逻辑回落到 IMAP. provider 每页多 FETCH 1 封.
