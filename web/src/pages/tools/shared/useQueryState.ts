import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

type QueryPatch = Record<string, string | number | null | undefined>;

interface QueryState {
  get: (key: string, fallback?: string) => string;
  /** 合并写入; 空串/null 删键. replace 用于逐键输入, 不刷历史 */
  update: (patch: QueryPatch, options?: { replace?: boolean }) => void;
}

/**
 * 视图状态放查询串, 深链/刷新/前进后退都可用
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export function useQueryState(): QueryState {
  const [params, setParams] = useSearchParams();
  const get = useCallback(
    (key: string, fallback = ""): string => params.get(key) ?? fallback,
    [params],
  );
  const update = useCallback(
    (patch: QueryPatch, options?: { replace?: boolean }): void => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === undefined || value === "") next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: options?.replace },
      );
    },
    [setParams],
  );
  return { get, update };
}

/** 查询串里的 page, 1 起 */
export function readPage(value: string): number {
  const page: number = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}
