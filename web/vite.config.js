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
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
/**
 * 产物带 hash, nginx 对 /assets 长缓存
 */
var VENDOR_CHUNKS = {
    react: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
    motion: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
};
// 稳定的 vendor 块: 业务改动不连带失效缓存
var manualChunks = function (id) {
    return Object.keys(VENDOR_CHUNKS).find(function (name) { return VENDOR_CHUNKS[name].test(id); });
};
var HX_UI_DIST = "/@hx/ui/dist/";
export var renderHxUiSources = function (modules) {
    return __spreadArray(__spreadArray([
        "/* 由构建生成 (vite.config.ts hxUiSources), 勿手改 */"
    ], modules.map(function (m) { return "@source \"../node_modules/@hx/ui/dist/".concat(m, "\";"); }), true), [
        "",
    ], false).join("\n");
};
/**
 * Tailwind 只扫描真正打进包的 @hx/ui 模块, 不扫整个包; 列表与打包结果不符时重写并让构建失败
 */
export var hxUiSources = function (file, indexCss) {
    if (file === void 0) { file = "src/hx-ui-sources.css"; }
    if (indexCss === void 0) { indexCss = "src/index.css"; }
    return ({
        name: "hx-ui-sources",
        apply: "build",
        buildStart: function () {
            var _a;
            // index.css 直接引 @hx/ui/tailwind.css 的样式层, 包升级若加了新层要跟上
            var entry = readFileSync("node_modules".concat(HX_UI_DIST, "tailwind.css"), "utf8");
            var css = readFileSync(indexCss, "utf8");
            var layers = (_a = entry.match(/@import "\.\/[^"]+";/g)) !== null && _a !== void 0 ? _a : [];
            for (var _i = 0, layers_1 = layers; _i < layers_1.length; _i++) {
                var line = layers_1[_i];
                var layer = line.slice('@import "./'.length, -2);
                if (!css.includes("@import \"../node_modules/@hx/ui/dist/".concat(layer, "\";"))) {
                    this.error("".concat(indexCss, " \u7F3A\u5C11 @hx/ui/tailwind.css \u7684\u6837\u5F0F\u5C42 ").concat(layer));
                }
            }
        },
        generateBundle: function (_options, bundle) {
            var used = new Set();
            for (var _i = 0, _a = Object.values(bundle); _i < _a.length; _i++) {
                var chunk = _a[_i];
                if (chunk.type !== "chunk")
                    continue;
                for (var _b = 0, _c = Object.entries(chunk.modules); _b < _c.length; _b++) {
                    var _d = _c[_b], id = _d[0], mod = _d[1];
                    var at = id.indexOf(HX_UI_DIST);
                    if (at >= 0 && id.endsWith(".js") && mod.renderedLength > 0) {
                        used.add(id.slice(at + HX_UI_DIST.length));
                    }
                }
            }
            var expected = renderHxUiSources(Array.from(used).sort());
            if ((existsSync(file) ? readFileSync(file, "utf8") : "") !== expected) {
                writeFileSync(file, expected);
                this.error("".concat(file, " \u5DF2\u6309\u672C\u6B21\u6253\u5305\u7528\u5230\u7684 @hx/ui \u6A21\u5757\u91CD\u5199, \u63D0\u4EA4\u5B83\u5E76\u91CD\u65B0\u6784\u5EFA"));
            }
        },
    });
};
export default defineConfig({
    plugins: [
        react(),
        tailwindcss(),
        hxUiSources(),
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
