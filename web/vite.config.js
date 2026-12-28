var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
var _a;
import { themeScript } from "@hx/ui/hooks/theme-script";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
var apiTarget = (_a = process.env.HX_EMAIL_API_TARGET) !== null && _a !== void 0 ? _a : "http://127.0.0.1:8000";
var apiProxy = {
    // ws: true 让订阅页的 WebSocket (/api/v1/router/subscriptions/{id}/ws) 也走代理
    "/api/v1": { target: apiTarget, ws: true },
    "/api/external": apiTarget,
    "/google": apiTarget,
};
var VENDOR_CHUNKS = {
    react: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
    motion: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
};
// 稳定的 vendor 块: 业务改动不连带失效缓存
var manualChunks = function (id) {
    return Object.keys(VENDOR_CHUNKS).find(function (name) { return VENDOR_CHUNKS[name].test(id); });
};
export default defineConfig({
    plugins: [
        react(),
        tailwindcss(),
        // 首屏前定亮暗, 防闪烁
        {
            name: "hx-theme-script",
            transformIndexHtml: function () { return [
                { tag: "script", children: themeScript, injectTo: "head-prepend" },
            ]; },
        },
    ],
    build: {
        rollupOptions: { output: { manualChunks: manualChunks } },
    },
    server: {
        proxy: apiProxy,
    },
    preview: {
        proxy: apiProxy,
    },
    test: {
        environment: "jsdom",
        exclude: __spreadArray(__spreadArray([], configDefaults.exclude, true), ["e2e/**"], false),
        setupFiles: "./src/test/setup.ts",
    },
});
