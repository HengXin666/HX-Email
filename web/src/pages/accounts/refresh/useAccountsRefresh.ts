import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, streamRefresh } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { EmailAccount, RefreshLog, SSERefreshEvent } from "../../../types";
import { errorMessage } from "../model/errors";
import type { RefreshMode, RefreshPreviewItem } from "./RefreshConfirmDialog";

const SAFETY_TIMEOUT_MS: number = 10 * 60 * 1000;

async function loadPreview(
  mode: RefreshMode,
  cached: EmailAccount[],
): Promise<RefreshPreviewItem[]> {
  if (mode === "all") {
    const accounts: EmailAccount[] = await api.listEmailAccounts();
    return accounts
      .filter((a: EmailAccount) => a.status === "active")
      .map((a: EmailAccount) => ({
        id: a.id,
        email: a.primary_address || a.display_name || "—",
        provider: a.provider,
        status: a.status,
      }));
  }
  const failed = await api.getFailedRefreshLogs();
  const accounts: EmailAccount[] = cached.length > 0 ? cached : await api.listEmailAccounts();
  const errors: Map<string, string> = new Map();
  for (const log of (failed.logs ?? []) as RefreshLog[]) {
    if (log.email && !errors.has(log.email))
      errors.set(log.email, log.error_detail || log.message || "");
  }
  return Array.from(errors.entries()).map(([email, error]) => {
    const matched: EmailAccount | undefined = accounts.find(
      (a: EmailAccount) => a.primary_address === email,
    );
    return { id: matched?.id ?? 0, email, provider: matched?.provider, last_error: error };
  });
}

/**
 * 刷新全部 / 失败 / 选中源: 确认预览 + SSE 进度
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function useAccountsRefresh(onSelectedDone: () => void) {
  const { accounts, refreshAccounts, refreshEmails } = useApp();
  const [progress, setProgress] = useState<SSERefreshEvent | null>(null);
  const [running, setRunning] = useState(false);
  const [confirmMode, setConfirmMode] = useState<RefreshMode | null>(null);
  const [preview, setPreview] = useState<RefreshPreviewItem[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  // 兜底: SSE 异常时进度条不永久卡住 (正常由 complete 关闭)
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      setRunning(false);
      toast.error("刷新超时（服务器可能已断开），请重试");
    }, SAFETY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [running]);

  const openConfirm = async (mode: RefreshMode): Promise<void> => {
    setConfirmMode(mode);
    setPreviewLoading(true);
    setPreview([]);
    try {
      setPreview(await loadPreview(mode, accounts));
    } catch (err: unknown) {
      toast.error(errorMessage(err));
      setConfirmMode(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const stream = async (url: string, body: object, onComplete?: () => void): Promise<void> => {
    setRunning(true);
    setProgress(null);
    let completed = false;
    try {
      // POST: 触发刷新有副作用
      await streamRefresh(url, body, (e: SSERefreshEvent) => {
        setProgress(e);
        if (e.type !== "complete") return;
        completed = true;
        setRunning(false);
        setProgress(null);
        toast[(e.failed ?? 0) > 0 ? "error" : "success"](
          `刷新完成: 成功 ${e.success ?? 0}, 失败 ${e.failed ?? 0}`,
        );
        onComplete?.();
        refreshAccounts();
        refreshEmails();
      });
      // 流断开却没收到 complete (服务重启/代理断开): 立即解锁按钮, 不等 10 分钟兜底
      if (!completed) {
        setRunning(false);
        setProgress(null);
        toast.error("刷新连接已中断，未收到完成结果，请查看刷新日志或重试");
        refreshAccounts();
        refreshEmails();
      }
    } catch (err: unknown) {
      toast.error(errorMessage(err));
      setRunning(false);
    }
  };

  const confirm = async (): Promise<void> => {
    const mode: RefreshMode | null = confirmMode;
    setConfirmMode(null);
    if (!mode) return;
    await stream(
      mode === "all" ? "/email-accounts/refresh-all" : "/email-accounts/refresh-failed",
      {},
    );
  };

  const refreshSelected = async (accountIds: number[]): Promise<void> => {
    if (accountIds.length === 0) return;
    await stream("/email-accounts/refresh/selected", { account_ids: accountIds }, onSelectedDone);
  };

  const close = (): void => {
    setRunning(false);
    setProgress(null);
  };

  return {
    progress,
    running,
    confirmMode,
    preview,
    previewLoading,
    openConfirm,
    confirm,
    cancelConfirm: () => setConfirmMode(null),
    refreshSelected,
    close,
  };
}
