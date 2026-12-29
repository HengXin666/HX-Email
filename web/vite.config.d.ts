import type { Plugin } from "vite";
export declare const renderHxUiSources: (modules: string[]) => string;
/**
 * Tailwind 只扫描真正打进包的 @hx/ui 模块, 不扫整个包; 列表与打包结果不符时重写并让构建失败
 */
export declare const hxUiSources: (file?: string, indexCss?: string) => Plugin;
declare const _default: import("vite").UserConfig;
export default _default;
