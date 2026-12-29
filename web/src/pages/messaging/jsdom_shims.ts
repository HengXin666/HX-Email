// jsdom 缺 CSS.supports 与 ResizeObserver; CopyField / Item 要用. 测试文件 import 本文件即可
const scope = globalThis as { CSS?: Partial<typeof CSS>; ResizeObserver?: unknown };
if (typeof scope.CSS?.supports !== "function") {
  scope.CSS = { ...scope.CSS, supports: () => false };
}
if (scope.ResizeObserver === undefined) {
  scope.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}
