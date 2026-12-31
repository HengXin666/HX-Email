# Agent Note: 自更新按发布号拉镜像, 留 :previous, 先快照, 健康检查失败自动回滚

Status: implemented

Decision-ID: self-update-pinned-rollback

## Code

- `server/src/hx_email/server/self_update/helper.py`

## Problem

面板 "立即更新" 的 helper 容器跑 `docker compose pull && up -d`, 镜像标签默认 `latest`:
装上的是拉取那一刻的 latest, 不一定是界面上显示的版本; 旧镜像被夺走名字, 回不去;
升级前不备份 SQLite; `up -d` 返回 0 就报 "更新完成", 新版起不来也不回滚.

## Decision

helper 改成 Python 流程 `python -m hx_email.server.self_update.helper` (在当前镜像里跑, docker 调用经注入的 runner, 可测):

1. 目标必须是发布号, `release_tag` 把 `1.2.3` / `v1.2.3` 规范成镜像标签 `v1.2.3`, 其他一律拒绝 (API 返回 409)
2. `HX_EMAIL_IMAGE_TAG=<tag> docker compose pull`; 失败就结束, 什么都没动
3. 当前两个容器的镜像 ID 打 `:previous`
4. 停后端, 用 schema_guard 的 backup 快照数据库 (`pre-update-*`, 留 3 份)
5. 用固定标签 `up -d`, 轮询后端的 docker 健康状态直到 healthy, 遇到 exited/dead/unhealthy 或超时算失败
6. 失败: 停两个服务, 恢复快照, `:previous` 标回旧标签, 用旧标签 `up -d` 再等一次健康
7. 成功且旧标签是 `latest`: 本地 `latest` 改指新版, 手动 `docker compose up -d` 不会退回

结果写 `data/self_update_status.json`, 带 `rolled_back` 和快照路径.

## Alternatives considered

- **什么都不做 / 复用现有** — sh 一行脚本简单, 镜像里有 docker CLI 就能跑. 否决: 拉 latest 不确定,
  没有上一版, 没有快照, 没有健康闸门, 这几条正是审计列出的丢数据路径.
- **改写 `.env` 里的 `HX_EMAIL_IMAGE_TAG` 来固定版本** — 以后手动 up 也用同一版本. 否决: compose 目录以
  `:ro` 挂进容器, 改成可写要所有部署重新部署, 也会改机主手写的文件; 用进程环境变量覆盖 .env, 再把本地
  `latest` 指到新版, 效果相同且不碰用户文件.
- **按 digest 拉取** — 比标签更不可变. 否决: Release 只公布标签, 发布流水线不回写 digest;
  `vX.Y.Z` 标签由 CI 一次性推送, 拉下来后本地有镜像 ID, `:previous` 记的就是 ID.
- **不停后端, 在线快照** — 停机更短. 否决: 快照后、换版前写入的数据回滚时会丢; 停后端再快照, 快照就是换版那一刻的全部数据.

## Consequences

升级时后端停一小段 (快照加启动); 失败时数据回到升级前, 新版运行期间写的内容丢弃 (那段时间新版没通过健康检查).
从修复前的版本升级的那一次, 跑的还是旧镜像里的 sh 脚本; 之后的升级才走这套流程.
健康闸门依赖 compose 里的 healthcheck; 两个 compose 文件都配了.

## Testing

`server/tests/test_self_update_helper.py` 用假 docker (启动镜像时真的跑对应版本的迁移):
成功升级固定到发布号并留 `:previous`; 拉取失败不动旧版; 新版把库迁到更高版本后不健康,
回滚后旧镜像健康运行, 数据库回到升级前的版本和数据; `latest` 等浮动标签被拒绝.
