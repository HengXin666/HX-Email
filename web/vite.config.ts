import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { themeScript } from "@hx/ui/hooks/theme-script";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

const apiTarget = process.env.HX_EMAIL_API_TARGET ?? "http://127.0.0.1:8000";
const apiProxy = {
  // ws: true 让订阅页的 WebSocket (/api/v1/router/subscriptions/{id}/ws) 也走代理
  "/api/v1": { target: apiTarget, ws: true },
  "/api/external": apiTarget,
  "/google": apiTarget,
};

/**
 * 产物带 hash, nginx 对 /assets 长缓存
 * .agents/notes/implemented/architecture/2026-12-29-web-nginx-compression-cache.md
 */
const VENDOR_CHUNKS: Record<string, RegExp> = {
  react: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
  motion: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
};

// 稳定的 vendor 块: 业务改动不连带失效缓存
const manualChunks = (id: string): string | undefined =>
  Object.keys(VENDOR_CHUNKS).find((name) => VENDOR_CHUNKS[name].test(id));

const HX_UI_DIST = "/@hx/ui/dist/";

export const renderHxUiSources = (modules: string[]): string =>
  [
    "/* 由构建生成 (vite.config.ts hxUiSources), 勿手改 */",
    ...modules.map((m) => `@source "../node_modules/@hx/ui/dist/${m}";`),
    "",
  ].join("\n");

/**
 * Tailwind 只扫描真正打进包的 @hx/ui 模块, 不扫整个包; 列表与打包结果不符时重写并让构建失败
 * .agents/notes/implemented/architecture/2026-12-29-web-css-hx-ui-sources.md
 */
export const hxUiSources = (
  file = "src/hx-ui-sources.css",
  indexCss = "src/index.css",
): Plugin => ({
  name: "hx-ui-sources",
  apply: "build",
  buildStart() {
    // index.css 直接引 @hx/ui/tailwind.css 的样式层, 包升级若加了新层要跟上
    const entry = readFileSync(`node_modules${HX_UI_DIST}tailwind.css`, "utf8");
    const css = readFileSync(indexCss, "utf8");
    const layers = entry.match(/@import "\.\/[^"]+";/g) ?? [];
    for (const line of layers) {
      const layer = line.slice('@import "./'.length, -2);
      if (!css.includes(`@import "../node_modules/@hx/ui/dist/${layer}";`)) {
        this.error(`${indexCss} 缺少 @hx/ui/tailwind.css 的样式层 ${layer}`);
      }
    }
  },
  generateBundle(_options, bundle) {
    const used = new Set<string>();
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      for (const [id, mod] of Object.entries(chunk.modules)) {
        const at = id.indexOf(HX_UI_DIST);
        if (at >= 0 && id.endsWith(".js") && mod.renderedLength > 0) {
          used.add(id.slice(at + HX_UI_DIST.length));
        }
      }
    }
    const expected = renderHxUiSources(Array.from(used).sort());
    if ((existsSync(file) ? readFileSync(file, "utf8") : "") !== expected) {
      writeFileSync(file, expected);
      this.error(`${file} 已按本次打包用到的 @hx/ui 模块重写, 提交它并重新构建`);
    }
  },
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    hxUiSources(),
    // 首屏前定亮暗, 防闪烁
    {
      name: "hx-theme-script",
      transformIndexHtml: () => [
        { tag: "script", children: themeScript, injectTo: "head-prepend" },
      ],
    },
  ],
  build: {
    rollupOptions: { output: { manualChunks } },
  },
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
  test: {
    environment: "jsdom",
    exclude: [...configDefaults.exclude, "e2e/**"],
    setupFiles: "./src/test/setup.ts",
  },
});
