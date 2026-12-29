# Agent Note: 登录页只记用户名, 密码从不写进浏览器存储

Status: implemented

Decision-ID: login-never-stores-password

## Code

- `web/src/pages/impl/login_prefs.ts`

## Problem

审计 F-FE-04: "记住密码" 把明文密码写进 `localStorage.hx_password`, 退出登录也不清. 同源任何脚本
(XSS, 浏览器扩展) 和拿到这台机器的人都能读到账号密码. "自动登录" 正是靠这份明文在 token 过期后静默重登

## Decision

- 勾选项改为 "记住用户名" (缺省勾上, 与旧版总是回填用户名一致), 只写 `hx_last_username` 与
  `hx_remember_username`; 取消勾选则登录后删掉用户名
- 密码一律不落盘, "自动登录" 随之去掉: 会话本就由 `hx_token` 保持, 退出或过期后要重新输入密码
- 回填的用户名在字段下标 "已记住的用户名，密码不会保存", 旁边 "清除" 立即删掉记住的用户名;
  改动用户名后提示消失. 用户能看出哪些东西被记住了, 也不必登录一次才能忘掉它
- 登录页加载时删掉旧版留下的 `hx_password` 与 `hx_remember_password`, 已升级的浏览器不再残留明文

## Alternatives considered

- **什么都不做 / 复用现有**: 用户少点一次输入. 否决: 明文密码常驻 localStorage 是用户会撞上的安全问题
- **加密后再存**: 保住自动登录. 否决: 密钥只能放在同一页面里, 读得到密文的脚本也读得到密钥, 只是遮掩
- **交给浏览器密码管理器**: 正确做法, 已经生效 (`autocomplete="current-password"`), 不需要应用自己存
- **只在退出时清掉密码**: 改动最小. 否决: 不退出的会话里明文一直在, 问题没解决

## Consequences

token 过期后不能静默重登; `AppContext` 退出时仍写 `hx_auto_login=false`, 已无读者, 由其所有者清理
