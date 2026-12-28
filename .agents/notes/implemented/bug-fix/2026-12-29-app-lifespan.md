# Agent Note: 应用启停改用 lifespan, 启动钩子经 app.state.startup_hooks 注册

Status: implemented

Decision-ID: app-lifespan

## Code

- `server/src/hx_email/app.py`
- `server/src/hx_email/api/impl/gateway/rest_routes.py`

## Problem

`create_app` 用 `@app.on_event("startup")` 与 `@app.on_event("shutdown")` 启停调度器, `register_gateway` 也用 `@app.on_event("startup")` 做 outbox 恢复. FastAPI 0.138 已弃用 `on_event`, 每建一次 app 就发三条 DeprecationWarning, pytest 一次跑出 1,879 条, 真正的新告警被淹没. 一旦给 FastAPI 传 `lifespan`, 所有 `on_event` 钩子会被静默忽略, 所以不能只改一处.

## Decision

- `create_app` 定义 `lifespan` 并传给 `FastAPI(...)`. 进入时依次: 执行 `app.state.startup_hooks` 里的钩子, `migrate`, 同步配置 seed 与 reload, 启动 polling, refresh, sync 三个调度器; 退出时 (`finally`) 依次停止三个调度器.
- `register_gateway` 不再用装饰器, 把同步函数 `recover_outbox` 追加到 `app.state.startup_hooks`. `create_app` 在 `register_routes` 之前把它设成空列表.
- 执行顺序与原来一致: outbox 恢复先于 `migrate` (原来网关的 `on_event` 先注册所以先跑). 未迁移的库上恢复照旧因 `sqlite3.OperationalError` 跳过, 测试夹具里不会因此多起 FEEDER 等后台线程.
- 钩子是同步函数, 在 lifespan 里直接调用, 与 Starlette 原来在事件循环里直接调用同步 `on_event` 钩子的行为相同.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是弃用不等于移除, 功能完全正常. 否决: 告警噪音掩盖真实问题, 且升级到移除 `on_event` 的版本时会直接失效.
- 改用未标弃用的 `app.router.add_event_handler`: 最强理由是一行替换, 不碰网关. 否决: 它是同一套旧机制, 只是绕开了告警, FastAPI 已说明只为兼容保留.
- 让 `register_gateway` 返回恢复函数, 由 `create_app` 显式调用: 最强理由是没有可变的共享状态. 否决: 返回值要穿过 `register_routes`, 而 `api/routes.py` 已有 299 行, 没有余量改签名.
- 把恢复放到 `migrate` 之后: 最强理由是恢复总能在已迁移的库上运行. 否决: 会改变行为, 测试与只读场景下会多启动 FEEDER, QZONE 与 GitHub 轮询线程.

## Consequences

以后新增启动逻辑: 在 `create_app` 的 lifespan 里加, 或在注册函数里追加到 `app.state.startup_hooks`; 再用 `on_event` 会让钩子被忽略. 不经 `create_app` 直接调用 `register_gateway` 会因缺少 `app.state.startup_hooks` 报错.
