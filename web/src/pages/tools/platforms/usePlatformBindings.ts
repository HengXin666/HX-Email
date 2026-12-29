import { useCallback, useEffect, useState } from "react";
import { api } from "../../../api/client";
import type { PlatformBinding, UsableEmail } from "../../../types";

export type PlatformEmailBinding = PlatformBinding & { email: UsableEmail };
type BindingMap = Record<number, PlatformEmailBinding[]>;

/**
 * 平台 id -> 绑定的邮箱; 一次拉全部绑定再按平台归并, 本地新增的绑定在刷新后保留
 * .agents/notes/implemented/bug-fix/2026-12-29-platform-bindings-batch.md
 */
export function usePlatformBindings(emails: UsableEmail[]): {
  bindingsByPlatform: BindingMap;
  refresh: () => Promise<void>;
  addLocal: (platformId: number, binding: PlatformEmailBinding) => void;
} {
  const [bindingsByPlatform, setBindingsByPlatform] = useState<BindingMap>({});

  const refresh = useCallback(async (): Promise<void> => {
    if (emails.length === 0) return;
    let bindings: PlatformBinding[];
    try {
      bindings = await api.listAllBindings();
    } catch {
      return;
    }
    const byId = new Map(emails.map((email) => [email.id, email]));
    const next: BindingMap = {};
    for (const binding of bindings) {
      const email = byId.get(binding.usable_email_id);
      if (!email) continue;
      const id = binding.platform.id;
      next[id] = [...(next[id] ?? []), { ...binding, email }];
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
