import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import type { UsableEmail } from "../../../types";
import { errorMessage } from "../model/errors";

export type StatusAction = "activate" | "deactivate" | "delete";

/** 刷新 Token, 启用 / 停用 (软删除) / 彻底删除 */
export function useEmailStatusActions(
  email: UsableEmail,
  onChanged: () => void,
  onRefreshDone?: () => void,
) {
  const [refreshing, setRefreshing] = useState(false);
  const [actionMode, setActionMode] = useState<StatusAction | null>(null);
  const accountId: number | null = email.email_account_id ?? null;

  const refreshToken = async (): Promise<void> => {
    if (accountId === null) return;
    setRefreshing(true);
    try {
      const res = await api.refreshAccount(accountId);
      const status: string = res.status || (res.success ? "success" : "failed");
      const tone = status === "success" ? "success" : status === "skipped" ? "info" : "error";
      toast[tone](`刷新完成: ${res.email || email.address} - ${res.message || status}`);
      onRefreshDone?.();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  const run = async (action: () => Promise<unknown>, message: string): Promise<void> => {
    try {
      await action();
      toast.success(message);
      onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setActionMode(null);
    }
  };

  const activate = (): Promise<void> =>
    run(
      () =>
        accountId !== null
          ? api.updateEmailAccount(accountId, { status: "active" })
          : api.activateUsableEmail(email.id),
      `「${email.address}」已启用`,
    );

  const deactivate = (): Promise<void> =>
    run(
      () =>
        accountId !== null
          ? api.deactivateEmailAccount(accountId)
          : api.deactivateUsableEmail(email.id),
      `「${email.address}」已停用（数据保留）`,
    );

  const remove = (): Promise<void> =>
    run(
      () =>
        accountId !== null ? api.deleteEmailAccount(accountId) : api.deleteUsableEmail(email.id),
      accountId !== null
        ? `「${email.address}」已彻底删除（含关联别名、绑定、日志等）`
        : `「${email.address}」已彻底删除`,
    );

  return { refreshing, refreshToken, actionMode, setActionMode, activate, deactivate, remove };
}
