# 升级与回滚

HX-Email 的升级要满足 HX-Home 共享升级契约: 不丢数据, 不留半截状态, 失败自己回到上一版

## 产物

- 镜像 `ghcr.io/hengxin666/hx-email-server` 与 `ghcr.io/hengxin666/hx-email-web`, 由 `release.yml` 在 CI 构建, 每次发布打 `vX.Y.Z` 和 `latest`
- 部署用 `docker-compose.yml` (host 网络) 或 `docker-compose.bridge.yml`, 镜像标签取 `HX_EMAIL_IMAGE_TAG`, 默认 `latest`

## 界面一键更新做了什么

「设置 → 系统状态 → 立即更新」让后端经 docker.sock 起一个独立的更新容器, 跑 `python -m hx_email.server.self_update.helper`:

1. 目标只能是发布号 `vX.Y.Z` (来自 GitHub Release), `latest` 或空值直接拒绝
2. `HX_EMAIL_IMAGE_TAG=vX.Y.Z docker compose pull`; 拉取失败就结束, 旧版照常运行, 什么都没动
3. 正在运行的两个镜像打上 `:previous`
4. 停后端, 用 SQLite backup 接口把 `data/hx_email.sqlite3` 快照到 `data/backups/pre-update-<旧标签>-to-<新标签>-*.sqlite3`, 保留最近 3 份
5. `HX_EMAIL_IMAGE_TAG=vX.Y.Z docker compose up -d`, 等后端 docker 健康检查变成 healthy (最长 300 秒)
6. 通过: 原来跑的是 `latest` 的话, 本地 `latest` 改指向新版, 以后手动 `docker compose up -d` 不会退回旧镜像
7. 不通过 (起不来, unhealthy, 超时): 停掉新版, 用第 4 步的快照恢复数据库, 把 `:previous` 标回旧标签, 用旧标签重新 `up -d` 并再等一次健康检查

结果写进 `data/self_update_status.json` (`success`, `rolled_back`, `version`, `previous`, `snapshot`, `message`), 页面的 "上次更新" 读它

从这个修复之前的版本升级上来的那一次, 跑的还是旧版自带的更新脚本 (拉 latest, 不备份); 之后的升级才走上面的流程

## 数据库版本

- 结构版本记在 SQLite 的 `PRAGMA user_version`, 迁移链在 `server/src/hx_email/server/schema_guard/`
- 启动 (`hx-email migrate` 和应用 lifespan) 时按版本逐步迁移, 每一步和它的版本号在同一个事务里提交; 某一步失败整步回滚, 版本号不变
- 有待执行的步骤时, 先把库快照到 `data/backups/pre-migrate-v<旧>-to-v<新>-*.sqlite3`, 保留 3 份; 新建的空库不快照
- 库的版本比程序新 (被更新的版本写过): 拒绝启动, 不写库文件, 报错里写明两个版本号. 容器会起不来, 自更新的健康检查因此失败并回滚
- 读不了的库 (损坏, 不是 SQLite): 报错退出, 不覆盖
- 加结构只能追加新的 `Step`, 删列, 删表, 改名分两次发版 (先加, 下个版本再删), 见 `.agents/notes/implemented/architecture/2027-01-01-sqlite-migration-chain.md`

当前版本: 12 (11 之前的版本每次启动都写 11, 12 把基线建表再跑一遍补齐缺的列)

## 手动回滚

在部署目录 (有 `docker-compose.yml` 的那个) 执行:

```bash
docker compose stop backend frontend
ls -t data/backups/                       # 选升级前那份 pre-update-*.sqlite3
cp data/backups/<快照>.sqlite3 data/hx_email.sqlite3
rm -f data/hx_email.sqlite3-wal data/hx_email.sqlite3-shm
HX_EMAIL_IMAGE_TAG=previous docker compose up -d
```

想固定在某个版本, 在 `.env` 写 `HX_EMAIL_IMAGE_TAG=vX.Y.Z`. 注意 `.env` 里写死的标签会在下次手动 `docker compose up -d` 时生效; 如果它比库旧, 后端会拒绝启动 (不会改库), 改回新标签即可

## 升级时会断什么

- 后端停下的那段时间 (快照加新容器启动, 通常一分钟内): 网页和 API 不可用, 进行中的 IMAP 收信这一轮作废, 下一轮重新拉; SSE 连接断开
- 回滚时, 新版启动后到回滚完成之间写入的数据会随快照恢复而丢弃; 这段时间新版没通过健康检查, 通常没有对外服务
