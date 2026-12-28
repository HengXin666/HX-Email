import { themeScript } from "@hx/ui/hooks/theme-script";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

const apiTarget = process.env.HX_EMAIL_API_TARGET ?? "http://127.0.0.1:8000";
const apiProxy = {
  // ws: true 让订阅页的 WebSocket (/api/v1/router/subscriptions/{id}/ws) 也走代理
  "/api/v1": { target: apiTarget, ws: true },
  "/api/external": apiTarget,
  "/google": apiTarget,
};

const VENDOR_CHUNKS: Record<string, RegExp> = {
  react: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
  motion: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
};

// 稳定的 vendor 块: 业务改动不连带失效缓存
const manualChunks = (id: string): string | undefined =>
  Object.keys(VENDOR_CHUNKS).find((name) => VENDOR_CHUNKS[name].test(id));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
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
