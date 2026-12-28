import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:5204";
const OUT = "/workspace/work/hx-email/shots/b6-messaging";
const routes = [
  ["messaging", "/messaging"],
  ["subscriptions", "/subscriptions?sub=2"],
  ["api", "/api"],
];
const sizes = [["1440x900", 1440, 900], ["390x844", 390, 844]];
const browser = await chromium.launch();
const login = await (await fetch("http://127.0.0.1:18104/api/v1/auth/login", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "admin", password: "admin" }),
})).json();
let failures = 0;
for (const theme of ["light", "dark"]) {
  for (const [sizeName, w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(([t, tok, user]) => {
      localStorage.setItem("hx-theme", JSON.stringify({ mode: t }));
      localStorage.setItem("hx_token", tok);
      localStorage.setItem("hx_user", JSON.stringify(user));
    }, [theme, login.access_token, login.user]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    for (const [name, path] of routes) {
      errors.length = 0;
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      const full = await page.evaluate(() => {
        const el = [...document.querySelectorAll("body *")]
          .filter((n) => n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== "visible" && n.clientHeight > 300)
          .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
        return el ? el.scrollHeight + (window.innerHeight - el.clientHeight) : window.innerHeight;
      });
      await page.setViewportSize({ width: w, height: Math.min(full, 6000) });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/${name}-${theme}-${sizeName}.png` });
      await page.setViewportSize({ width: w, height: h });
      if (errors.length) { failures++; console.log(`ERR ${name} ${theme} ${sizeName}:`, errors.join(" | ").slice(0, 600)); }
      else console.log(`ok ${name} ${theme} ${sizeName}`);
    }
    await ctx.close();
  }
}
await browser.close();
process.exit(failures ? 1 : 0);
