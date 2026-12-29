# Agent Note: 账号列表走 brief 视图, 可用邮箱分页, 前端并行拉页并局部更新

Status: implemented

Decision-ID: account-list-brief-view

## Code

- `server/src/hx_email/api/impl/mail/account_routes.py`
- `web/src/api/endpoints/emails.ts`
- `web/src/store/AppContext.tsx`

## Problem

前端启动和几乎每次变更后都按 200 条一页串行拉全部账号, 每行带 IMAP 连接字段、密码和重复的 primary_usable_email,
`/usable-emails` 不设上限. 2000 账号时一次冷启动 21 个请求 2.46 MB, 其中 10 个账号页串行 (审计 F-PF-02)

## Decision

- `GET /email-accounts?view=brief`: 行里只留列表要的字段 (不含 imap_password / client_id / refresh_token /
  username / imap_host / imap_port / primary_usable_email, 别名只留 id/address/label/kind/status), 单页上限 1000;
  不带 view 的完整视图与 200 上限不变, 外部调用方不受影响
- `GET /usable-emails` 加 `limit` (1..1000) 与 `offset`, 回 `total`; 不带 limit 的旧调用最多给 10000 条并标 `truncated`
- `api.listEmailAccounts` / `api.listUsableEmails` 先拉第一页拿总数, 其余页并行; 旧后端不回 total 时退化为单页
- 凭证只从 `GET /email-accounts/{id}` 详情取 (账号设置弹窗本来就这样)
- AppContext 的新建账号 / 加别名 / 新建邮箱 / 整理邮箱 / 临时邮箱 / 改分组用返回值就地补丁 (`listPatches.ts`),
  不再整表重拉; 删分组仍重拉, 因为对邮件和账号的影响取决于库外键
- 每个大列表一个序号, 后发起的请求或本地补丁作废更早的在途结果
- 启动不再拉 `/workbench/overview`, 工作台页挂载时自己拉 (顺带去掉 F-PF-08 的重复请求)

## Alternatives considered

- **什么都不做 / 复用现有分页**: 接口早就支持 page/page_size, 不改后端最省事. 否决: 200 上限加串行循环就是 10 次往返,
  每行近 1 kB 里一半是列表用不到的字段, 还把密码带进全局状态
- **账号页改成服务端分页和筛选**: 体积随页大小而不是账号数增长, 是最终形态. 否决(本次): 账号页 (Accounts.tsx 4700 行)
  的筛选、分组计数、凭证统计都在前端全量数据上算, 改它属于账号页那组, 本次不能动页面文件
- **按访问懒加载 accounts/emails (context getter)**: 不用这两份数据的页面冷启动省掉 1.5 MB. 否决: 读属性带副作用,
  而且和页面自己挂载时的 refresh 叠加成重复请求, 去重又会让变更后的刷新拿到变更前的在途结果
- **gzip 交给 FastAPI 中间件**: 开发环境也压缩. 否决: nginx 已对 /api 压缩 (见 nginx 那篇), SSE 进度流不能被压

## Consequences

列表里的账号对象没有凭证字段, 要凭证必须调详情. 新增列表字段要同时加进 `serialize_email_account_brief`.
