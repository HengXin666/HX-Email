# Agent Note: 分组与标签重名返回 409, 不再 500

Status: implemented

Decision-ID: duplicate-group-tag-name-409

## Code

- `server/src/hx_email/server/workspace/groups.py`
- `server/src/hx_email/api/impl/workspace/routes.py`

## Problem

`groups` 与 `tags` 表对 `(user_id, name)` 有 UNIQUE 约束. 新建重名分组, 把分组改名成已有名字, 新建重名标签时, `sqlite3.IntegrityError` 直接冒出路由, 接口返回 500, 前端只能提示 "Internal Server Error". 平台 (`platforms`) 同样的场景早已返回 409.

## Decision

`create_group`, `update_group` 捕获 `sqlite3.IntegrityError` 改抛 `DuplicateGroupNameError("分组名称已存在")`, `create_tag` 改抛 `DuplicateTagNameError("标签名称已存在")`. 路由 `POST /groups`, `PUT /groups/{id}`, `POST /tags` 把它们映射成 409, detail 为上述中文文案. 写法与 `server/workspace/platforms.py` 的 `DuplicatePlatformNameError` 一致. 名字唯一性仍由数据库约束保证, 不在写入前另查一次.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是数据没有被写坏, 约束照样拦住了重名. 否决: 500 让用户以为服务出错, 也让前端无法区分 "名字冲突" 与真正的服务器故障.
- 写入前先 SELECT 判重: 最强理由是不依赖异常文本, 逻辑直观. 否决: 两步之间有竞态, 最终仍要靠约束兜底, 等于两套判重.
- 全局 exception handler 把所有 IntegrityError 映射成 409: 最强理由是一处改动覆盖所有表. 否决: 外键失败等其它 IntegrityError 也会被误报成 "冲突", 文案也无法说明是哪种名字重复.

## Consequences

这三个写入点上任何 IntegrityError 都会报成 "名称已存在"; 目前这几条语句只受名字 UNIQUE 约束. 以后给这些表加别的约束时, 要区分异常再映射. 数据导入 `import_groups` 不在本次范围, 仍走原路径.
