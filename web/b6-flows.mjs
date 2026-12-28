import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:5204";
const OUT = "/workspace/work/hx-email/shots/b6-messaging";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
const login = await (await fetch("http://127.0.0.1:18104/api/v1/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"admin",password:"admin"})})).json();
await ctx.addInitScript(([tok,user])=>{localStorage.setItem("hx_token",tok);localStorage.setItem("hx_user",JSON.stringify(user));},[login.access_token,login.user]);
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
p.setDefaultNavigationTimeout(60000);
const errors = [];
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
p.on("pageerror", (e) => errors.push(String(e)));
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) {
    const toasts = await p.locator("[data-sonner-toast]").allTextContents().catch(() => []);
    results.push(`FAIL ${name}: ${String(e).split("\n")[0]} toasts=${toasts.join(" / ")}`);
    await p.screenshot({ path: `/tmp/b6-fail-${results.length}.png` });
  }
};
const toast = (re) => p.locator("[data-sonner-toast]").filter({ hasText: re }).first().waitFor({ timeout: 8000 });

const SECTION = process.env.SECTION ?? "all";
if (SECTION !== "subs") {
// /api
await p.goto(BASE + "/api", { waitUntil: "networkidle" });
await check("api tabs -> ?tab=endpoints", async () => {
  await p.getByRole("tab", { name: "接口列表" }).click();
  await p.waitForURL(/tab=endpoints/);
  await p.getByText("/mail-pool/claim").waitFor();
});
await check("api tab deep link + back to overview", async () => {
  await p.goto(BASE + "/api?tab=examples", { waitUntil: "networkidle" });
  await p.getByText("Python (requests)").waitFor();
  await p.getByRole("tab", { name: "快速入门" }).click();
  await p.waitForURL((u) => !u.search.includes("tab="));
});
await check("api copy button names + toast", async () => {
  await p.getByRole("button", { name: /复制认证方式/ }).click();
  await toast(/已复制/);
});
await check("api keyboard tabs", async () => {
  await p.getByRole("tab", { name: "快速入门" }).focus();
  await p.keyboard.press("ArrowRight");
  await p.waitForURL(/tab=endpoints/);
});

// /messaging
await p.goto(BASE + "/messaging", { waitUntil: "networkidle" });
await check("messaging catalog + instances", async () => {
  await p.getByText("QQ 机器人").first().waitFor();
  await p.getByText("我的实例").waitFor();
  await p.getByText("未连接").first().waitFor();
});
await check("github app one-click button", async () => {
  await p.getByRole("button", { name: /用 GitHub 一键创建/ }).waitFor();
});
await check("github user 检查 shows report", async () => {
  await p.getByRole("button", { name: "检查" }).click();
  await p.getByText("cli_failed").waitFor({ timeout: 20000 });
});
await check("instance select -> ?instance= and console", async () => {
  await p.getByRole("button", { name: "QQ 客服号", exact: true }).click();
  await p.waitForURL(/instance=\d+/);
  await p.getByText("群组管理").waitFor();
});
await check("扫码 dialog: probe, advanced form, escape closes", async () => {
  await p.getByRole("button", { name: "扫码" }).first().click();
  const dlg = p.getByRole("dialog");
  await dlg.getByText("扫描二维码登录 QQ").waitFor();
  await dlg.getByRole("button", { name: /高级设置/ }).click({ timeout: 15000 });
  await dlg.getByLabel("OneBot API 地址").waitFor();
  await p.screenshot({ path: `${OUT}/messaging-login-dialog-light-1440x900.png` });
  await p.keyboard.press("Escape");
  await dlg.waitFor({ state: "detached" });
});
await check("delete instance via confirm dialog", async () => {
  await p.getByRole("button", { name: "删除 QQ 客服号" }).click();
  const dlg = p.getByRole("alertdialog").or(p.getByRole("dialog"));
  await dlg.getByRole("button", { name: "删除" }).click();
  await toast(/已删除/);
  await p.waitForURL((u) => !u.search.includes("instance="));
});
await check("添加 QQ creates instance and opens login dialog", async () => {
  await p.getByRole("button", { name: "添加 QQ" }).click();
  await toast(/实例已创建/);
  await p.getByRole("dialog").getByText("扫描二维码登录 QQ").waitFor();
  await p.keyboard.press("Escape");
});

}
if (SECTION !== "pages") {
// /subscriptions
errors.length = 0;
await p.goto(BASE + "/subscriptions", { waitUntil: "networkidle" });
await check("subscriptions list + stats", async () => {
  await p.getByRole("button", { name: "#1 bot" }).waitFor();
  await p.getByTestId("hub-stats").getByText(/正在等待/).waitFor();
});
await check("select -> ?sub= and webhook panel", async () => {
  await p.getByRole("button", { name: "#2 hook" }).click();
  await p.waitForURL(/sub=2/);
  await p.getByTestId("webhook-panel").waitFor();
});
await check("create subscription via chip", async () => {
  await p.getByRole("radio", { name: /QQ 机器人 · qq:1\/private/ }).click();
  await p.getByRole("button", { name: "创建订阅" }).click();
  await toast(/已创建订阅/);
  await p.waitForURL(/sub=3/);
});
await check("live watch ws start/stop", async () => {
  await p.getByRole("button", { name: "开始" }).click();
  await p.getByText("已连接，等待新消息…").waitFor();
  await p.getByRole("button", { name: "停止" }).click();
  await p.getByRole("button", { name: "开始" }).waitFor();
});
await check("pause/resume", async () => {
  const items = p.locator('[data-slot="item"]').filter({ hasText: "#3" });
  await items.getByRole("button", { name: "暂停" }).click();
  await items.getByText("已暂停").waitFor();
  await items.getByRole("button", { name: "恢复" }).click();
  await items.getByText("运行中").waitFor();
});
await check("create router key + copy field", async () => {
  await p.getByRole("button", { name: "新建路由密钥" }).click();
  await toast(/密钥只显示这一次/);
  await p.getByTestId("issued-key").waitFor();
});
await check("snippet tabs", async () => {
  await p.getByRole("tab", { name: "MCP 客户端" }).click();
  await p.getByRole("tabpanel").getByRole("textbox").waitFor();
  const v = await p.getByRole("tabpanel").getByRole("textbox").inputValue();
  if (!v.includes("/mcp")) throw new Error("mcp snippet missing");
});
await check("test ping", async () => {
  await p.getByRole("button", { name: "#2 hook" }).click();
  await p.getByRole("button", { name: "测试推送" }).click();
  await p.getByTestId("webhook-ping").waitFor({ timeout: 20000 });
});
await check("delete subscription", async () => {
  const items = p.locator('[data-slot="item"]').filter({ hasText: "#3" });
  await items.getByRole("button", { name: "删除" }).click();
  await items.waitFor({ state: "detached" });
});
await p.screenshot({ path: `${OUT}/subscriptions-after-flows-light-1440x900.png` });
}
console.log(results.join("\n"));
console.log("console errors:", errors.length ? errors.join(" | ").slice(0, 1500) : "none");
await b.close();
