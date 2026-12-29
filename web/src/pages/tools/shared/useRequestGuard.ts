import { useCallback, useEffect, useRef } from "react";

/**
 * begin() 开始一次请求, 返回的 isCurrent() 在更新的请求开始或卸载后为 false
 * .agents/notes/implemented/feature/2026-12-29-web-list-latest-request-wins.md
 */
export function useRequestGuard(): () => () => boolean {
  const seq = useRef(0);
  useEffect(
    () => () => {
      seq.current += 1;
    },
    [],
  );
  return useCallback(() => {
    seq.current += 1;
    const id: number = seq.current;
    return () => id === seq.current;
  }, []);
}
