import { useCallback, useEffect, useState } from "react";
import { api } from "../../../api/client";
import type { PlatformBinding, UsableEmail } from "../../../types";

export type PlatformEmailBinding = PlatformBinding & { email: UsableEmail };
type BindingMap = Record<number, PlatformEmailBinding[]>;

/** 平台 id -> 绑定的邮箱; 逐个邮箱拉绑定再按平台归并, 本地新增的绑定在刷新后保留 */
export function usePlatformBindings(emails: UsableEmail[]): {
  bindingsByPlatform: BindingMap;
  refresh: () => Promise<void>;
  addLocal: (platformId: number, binding: PlatformEmailBinding) => void;
} {
  const [bindingsByPlatform, setBindingsByPlatform] = useState<BindingMap>({});

  const refresh = useCallback(async (): Promise<void> => {
    const entries = await Promise.all(
      emails.map(async (email) => {
        try {
          return { email, bindings: await api.listBindings(email.id) };
        } catch {
          return { email, bindings: [] as PlatformBinding[] };
        }
      }),
    );
    const next: BindingMap = {};
    for (const { email, bindings } of entries) {
      for (const binding of bindings) {
        const id = binding.platform.id;
        next[id] = [...(next[id] ?? []), { ...binding, email }];
      }
    }
    setBindingsByPlatform((current) => {
      const merged: BindingMap = { ...next };
      for (const [key, bindings] of Object.entries(current)) {
        const id = Number(key);
        const known = new Set((merged[id] ?? []).map((binding) => binding.id));
        const missing = bindings.filter((binding) => !known.has(binding.id));
        if (missing.length > 0) merged[id] = [...(merged[id] ?? []), ...missing];
      }
      return merged;
    });
  }, [emails]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addLocal = useCallback((platformId: number, binding: PlatformEmailBinding): void => {
    setBindingsByPlatform((current) => {
      const list = current[platformId] ?? [];
      if (list.some((item) => item.id === binding.id)) return current;
      return { ...current, [platformId]: [...list, binding] };
    });
  }, []);

  return { bindingsByPlatform, refresh, addLocal };
}
