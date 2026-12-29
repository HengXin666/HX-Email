# Agent Note: 收件箱增量 UID 水位只看收件箱自己的 UID

Status: implemented

Decision-ID: inbox-uid-watermark-per-folder

## Code

- `server/src/hx_email/server/mail/imap/impl/store/query.py`
- `server/src/hx_email/server/mail/impl/email_fetch_service.py`

## Problem

刷新读 收件箱 + 垃圾箱 (`impl/fetch/options.py`), 两边的信都存进 `fetched_messages` 并带 `folder`. 增量水位 `get_latest_message_uid` 却取整个账号所有文件夹里最大的数字 UID, 再只交给收件箱当 `since_uid` (`impl/fetch/reader.py`). IMAP 每个文件夹是独立的 UID 空间, QQ/163/126 的垃圾箱 UID 可以远高于收件箱 (#42 实测: 收件箱 8306-8312, 垃圾箱 47309-47317). 第一次刷新能拉到信, 之后收件箱水位被抬到 47317, 收件箱永远 0 封, 且仍报成功 (issue #41). 根因由 @1248429482 在 PR #42 找到.

## Decision

`get_latest_message_uid(settings, account_id, folder="inbox")` 的 SQL 加 `AND folder = ?`, 只取同一文件夹的最大 UID. 调用方显式传 `"inbox"`, 与 reader 里"增量只对收件箱"的规则对应. 垃圾箱仍不做增量 (每次读最近 `REFRESH_FOLDER_TOP` 封), 不变.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是 Outlook/Gmail 的垃圾箱 UID 通常比收件箱小, 现状对它们没坏. 否决: QQ 等服务商的 UID 分配让收件箱彻底停收, 且没有任何报错, 是用户直接撞上的缺陷.
- 直接合 PR #42: 最强理由是根因与 SQL 改动都对, 还有实测. 否决: 同一 PR 里 `as_utc_iso` 定义了两遍, 公开文件里写 `_` 开头名字, 没有 note, 违反仓库硬规则; 这里按规则重做, 提交信息致谢原作者.
- 每个文件夹都存并使用自己的水位 (垃圾箱也增量): 最强理由是垃圾箱也能省流量. 否决: 超出本缺陷; 垃圾箱只读最近 200 封, 代价有界, 改动会牵动 reader 与 provider 协议.

## Consequences

`folder` 列加入前存下的旧行一律是默认值 `inbox`; 若某账号在那之前就存过垃圾箱的信, 那些旧行仍会抬高收件箱水位, 直到这些行被清理. 没有核实线上数据里有多少这样的行.
