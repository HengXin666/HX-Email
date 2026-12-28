import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { streamRefresh } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { Group, SSERefreshEvent, UsableEmail } from "../../../types";
import { isCardVisible } from "../model/emails";
import { errorMessage } from "../model/errors";

export interface TokenCount {
  total: number;
  valid: number;
}

export type PatrolTarget = number | "ungrouped";

/** 计数与中间列表默认可见性一致 */
function useGroupCounts(showTemp: boolean): {
  all: number;
  ungrouped: number;
  byGroup: Map<number, number>;
} {
  const { emails } = useApp();
  return useMemo(() => {
    const byGroup: Map<number, number> = new Map();
    let all = 0;
    let ungrouped = 0;
    for (const email of emails as UsableEmail[]) {
      if (!isCardVisible(email, showTemp)) continue;
      all += 1;
      const id: number | undefined = email.group?.id;
      if (email.group == null) ungrouped += 1;
      else if (id !== undefined) byGroup.set(id, (byGroup.get(id) ?? 0) + 1);
    }
    return { all, ungrouped, byGroup };
  }, [emails, showTemp]);
}

function useTokenCounts(): { byGroup: Map<number, TokenCount>; ungrouped: TokenCount } {
  const { groupTokenStatus } = useApp();
  return useMemo(() => {
    const byGroup: Map<number, TokenCount> = new Map();
    for (const g of groupTokenStatus?.groups ?? []) {
      byGroup.set(g.id, { total: g.account_count, valid: g.valid_token_count });
    }
    const ungrouped = groupTokenStatus?.ungrouped;
    return {
      byGroup,
      ungrouped: { total: ungrouped?.account_count ?? 0, valid: ungrouped?.valid_token_count ?? 0 },
    };
  }, [groupTokenStatus]);
}

/** 拖拽排序: 本地顺序, 拖拽期间不被 context 刷新覆盖, 失败回滚 */
function useOrderedGroups(): {
  orderedGroups: Group[];
  handleReorder: (next: Group[]) => Promise<void>;
} {
  const { groups, reorderGroups } = useApp();
  const [orderedGroups, setOrderedGroups] = useState<Group[]>(groups);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (draggingRef.current) return;
    setOrderedGroups((prev: Group[]) => {
      const sameOrder: boolean =
        prev.length === groups.length &&
        prev.every((g: Group, i: number) => g.id === groups[i]?.id);
      return sameOrder ? prev : groups;
    });
  }, [groups]);

  const handleReorder = async (next: Group[]): Promise<void> => {
    setOrderedGroups(next);
    draggingRef.current = true;
    try {
      await reorderGroups(next.map((g: Group) => g.id));
    } catch (err: unknown) {
      toast.error(errorMessage(err));
      setOrderedGroups(groups);
    } finally {
      draggingRef.current = false;
    }
  };
  return { orderedGroups, handleReorder };
}

/** 巡查: 按分组批量刷新 token (SSE), 完成后刷新索引与列表 */
function usePatrol(): {
  patrollingTarget: PatrolTarget | null;
  runPatrol: (t: PatrolTarget) => Promise<void>;
} {
  const { refreshAccounts, refreshEmails, refreshGroupTokenStatus } = useApp();
  const [patrollingTarget, setPatrollingTarget] = useState<PatrolTarget | null>(null);
  const runPatrol = async (target: PatrolTarget): Promise<void> => {
    setPatrollingTarget(target);
    try {
      const url: string =
        target === "ungrouped"
          ? "/email-accounts/refresh/ungrouped"
          : `/email-accounts/refresh/group/${target}`;
      await streamRefresh(url, {}, (e: SSERefreshEvent) => {
        if (e.type !== "complete") return;
        toast[(e.failed ?? 0) > 0 ? "error" : "success"](
          `巡查完成: 成功 ${e.success ?? 0}, 失败 ${e.failed ?? 0}`,
        );
      });
      await Promise.all([refreshAccounts(), refreshEmails(), refreshGroupTokenStatus()]);
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setPatrollingTarget(null);
    }
  };
  return { patrollingTarget, runPatrol };
}

export function useGroupSidebar(showTemp: boolean) {
  return {
    counts: useGroupCounts(showTemp),
    tokenCounts: useTokenCounts(),
    ...useOrderedGroups(),
    ...usePatrol(),
  };
}

export function useGroupSelection() {
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const toggle = (id: number): void => {
    setSelectedIds((prev: Set<number>) => {
      const next: Set<number> = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const setMode = (on: boolean): void => {
    setSelectionMode(on);
    setSelectedIds(new Set());
  };
  return { selectionMode, selectedIds, toggle, setMode, clear: () => setSelectedIds(new Set()) };
}
