# Agent Note: SQLite 结构走 user_version 迁移链, 库比程序新就拒绝启动

Status: implemented

Decision-ID: sqlite-migration-chain

## Code

- `server/src/hx_email/server/schema_guard/chain.py`
- `server/src/hx_email/database.py`

## Problem

`database.migrate` 每次启动跑一遍幂等建表, 然后无条件 `PRAGMA user_version = 11`. 版本号从不被读,
也没有 "库比程序新" 的判断: 旧镜像启动在新版写过的库上, 会把版本号改回 11 并照旧写库,
新版加的结构和数据被当成不存在 (实测: 库设成 12 后跑旧版 migrate, 版本号变回 11).
同时 11 是个假版本: 之前的版本一直在加列却不升号, 所以同样是 11 的库, 列可能不全.
升级前也没有任何快照, 只有手动导出.

## Decision

- `run_chain(path, steps, snapshot_dir)` 读 `user_version`; 大于最后一步就抛 `NewerSchemaError`,
  在任何写入之前退出 (库文件字节不变). 小于时先用 SQLite backup 接口快照到
  `data/backups/pre-migrate-v<旧>-to-v<新>-*.sqlite3` (只保留 3 份, 空库不快照),
  再逐步执行; 每步在 `BEGIN IMMEDIATE` 事务里连同版本号一起提交, 事务里再读一次版本防并发.
- 原来的幂等建表收成 `apply_baseline_schema`, 作为第 12 步. 选 12 而不是 11, 是为了让所有
  "名义 11" 的库都再跑一次基线, 把缺的列补齐; 基线从此冻结, 以后的结构变更只能追加 `Step`.
- 迁移只做扩展 (加表, 加列, 回填); 删列, 删表, 改名分两次发版, 先加后删, 让上一版还能读.
- 管理员, 默认设置, 密钥加密, 默认规则这些幂等的数据初始化留在链外, 每次启动在版本对齐后执行.

## Alternatives considered

- **什么都不做 / 复用现有** — 幂等建表本身是对的, 新版加列在老库上能补齐, 最省事.
  否决: 它只管 "向前", 旧版遇到新库会照写并改回版本号, 降级或回滚就静默覆盖; 没有快照.
- **遇到更新的库进只读模式** (hx-pxy `schema_guard` 的做法) — 服务还能看邮件, 体验更好.
  否决: 收信, 令牌刷新, 同步这些后台任务全在写库, 要给每条写路径加闸门, 改动面大;
  而自更新的健康检查正需要 "起不来" 这个信号来触发回滚. 拒绝启动并写清两个版本号更简单可靠.
- **把基线记为 11, 只给以后的变更编号** — 不用多一步. 否决: 名义 11 的库列可能不全
  (例如 `fetched_messages.folder` 是在 11 之后加的), 跳过基线会让这些库缺列.
- **用 `VACUUM INTO` 做快照** — 一条 SQL. 否决: 不能在事务里跑; backup 接口在 WAL 模式下同样一致,
  而且自更新 helper 恢复快照时可以复用同一套函数.

## Consequences

旧版镜像启动在新版的库上会失败退出, 报错里写明库版本和程序支持的版本, 库不变.
每次结构升级前 `data/backups/` 多一份快照 (保留 3 份, 和库一样大).
加结构的人必须追加 `Step(N, fn)` 而不是改基线; 测试 `test_schema_guard.py` 盯着这条链的行为.

## Testing

`server/tests/test_schema_guard.py`: 更新的库被拒绝且文件哈希不变; 升级 -> 降级 -> 升级 数据不丢;
升级快照可以恢复旧版; 快照只留 3 份; 某步失败整步回滚, 版本号不变; 新库不快照; 损坏的库不被覆盖.
