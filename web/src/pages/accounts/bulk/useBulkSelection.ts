import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { UsableEmail } from "../../../types";
import { getPoolEmailIdSet } from "../model/emails";
import { errorMessage } from "../model/errors";

/**
 * 批量选中邮箱: 分组, 加入邮箱池, 刷新选中源
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function useBulkSelection() {
  const { emails, refreshEmails } = useApp();
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [poolIds, setPoolIds] = useState<Set<number>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);

  const selectedEmails = useMemo(
    () => emails.filter((e: UsableEmail) => selectedIds.has(e.id)),
    [emails, selectedIds],
  );
  const selectedAccountIds = useMemo(
    () =>
      Array.from(
        new Set(
          selectedEmails
            .map((e: UsableEmail) => e.email_account_id)
            .filter((id): id is number => typeof id === "number"),
        ),
      ),
    [selectedEmails],
  );

  const refreshPoolIds = useCallback(async (): Promise<void> => {
    setPoolIds(getPoolEmailIdSet(await api.listPoolEntries()));
  }, []);

  useEffect(() => {
    refreshPoolIds().catch(() => setPoolIds(new Set()));
  }, [refreshPoolIds]);

  // 已删除的邮箱移出选中
  useEffect(() => {
    const valid: Set<number> = new Set(emails.map((e: UsableEmail) => e.id));
    setSelectedIds((prev: Set<number>) => {
      const next: Set<number> = new Set(Array.from(prev).filter((id: number) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [emails]);

  const toggle = useCallback((id: number): void => {
    setSelectedIds((prev: Set<number>) => {
      const next: Set<number> = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const clear = useCallback((): void => setSelectedIds(new Set()), []);

  const moveToGroup = async (groupId: number | null): Promise<boolean> => {
    const ids: number[] = Array.from(selectedIds);
    if (ids.length === 0) return false;
    setBulkLoading(true);
    // 逐个独立提交: 部分失败时已成功的也要刷新出来, 失败的留在选中里便于重试
    const results = await Promise.allSettled(
      ids.map((id: number) => api.organizeUsableEmail(id, { group_id: groupId })),
    );
    const failedIds: number[] = ids.filter(
      (_id: number, i: number) => results[i]?.status === "rejected",
    );
    const success: number = ids.length - failedIds.length;
    try {
      await refreshEmails();
    } catch (err: unknown) {
      toast.error(errorMessage(err, "刷新邮箱列表失败"));
    } finally {
      setBulkLoading(false);
    }
    if (failedIds.length === 0) {
      toast.success(`已更新 ${success} 个邮箱的分组`);
      clear();
      return true;
    }
    const first = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (success > 0) toast.info(`已更新 ${success} 个邮箱的分组`);
    toast.error(`${failedIds.length} 个邮箱分组更新失败: ${errorMessage(first?.reason)}`);
    setSelectedIds(new Set(failedIds));
    return false;
  };

  const addToPool = async (): Promise<void> => {
    if (selectedEmails.length === 0) return;
    setBulkLoading(true);
    try {
      const current: Set<number> =
        poolIds.size > 0 ? poolIds : getPoolEmailIdSet(await api.listPoolEntries());
      const candidates: UsableEmail[] = selectedEmails.filter(
        (e: UsableEmail) => !!e.email_account_id && !current.has(e.id),
      );
      if (candidates.length === 0) {
        toast.info("选中的邮箱都已在邮箱池，或没有关联账户");
        return;
      }
      const results = await Promise.allSettled(
        candidates.map((e: UsableEmail) => api.addPoolEntry(e.id)),
      );
      const success: number = results.filter((r) => r.status === "fulfilled").length;
      const failed: number = results.length - success;
      await refreshPoolIds();
      if (success > 0) {
        toast[failed > 0 ? "info" : "success"](`已加入邮箱池 ${success} 个邮箱`);
        clear();
      }
      if (failed > 0) toast.error(`${failed} 个邮箱加入失败或已存在`);
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setBulkLoading(false);
    }
  };

  return {
    selectedIds,
    selectedAccountIds,
    bulkLoading,
    toggle,
    clear,
    moveToGroup,
    addToPool,
    refreshPoolIds,
  };
}
