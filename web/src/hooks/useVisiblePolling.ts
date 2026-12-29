import { useEffect, useRef } from "react";

interface VisiblePollingOptions {
  intervalMs: number;
  /** 标签页隐藏时的间隔; null 表示隐藏时停 */
  hiddenIntervalMs?: number | null;
  /** 挂载时先跑一次 */
  immediate?: boolean;
  active?: boolean;
}

/**
 * 按页面可见性轮询: 隐藏时停或放慢, 回到前台立刻补一次.
 * .agents/notes/implemented/architecture/2026-12-29-web-visible-polling.md
 */
export function useVisiblePolling(
  tick: () => void,
  { intervalMs, hiddenIntervalMs = null, immediate = false, active = true }: VisiblePollingOptions,
): void {
  const tickRef = useRef(tick);
  tickRef.current = tick;

  useEffect(() => {
    if (!active) return;
    let timer: number | null = null;
    const isHidden = (): boolean => document.visibilityState === "hidden";
    const schedule = (): void => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      const delay = isHidden() ? hiddenIntervalMs : intervalMs;
      if (delay == null) return;
      timer = window.setTimeout(() => {
        tickRef.current();
        schedule();
      }, delay);
    };
    const onVisibility = (): void => {
      if (!isHidden()) tickRef.current();
      schedule();
    };
    if (immediate) tickRef.current();
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, intervalMs, hiddenIntervalMs, immediate]);
}
