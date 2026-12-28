import { useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { AccountImportResult } from "../../../types";
import { errorMessage } from "../model/errors";

export interface ImportProgress {
  processed: number;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
}

export interface ImportRequest {
  text: string;
  provider: string;
  groupId: number | null;
  addToPool: boolean;
  customImapHost: string;
  customImapPort: string;
}

const POLL_MS = 400;

/** 异步导入 job: 提交后轮询进度直到 done / error */
export function useImportJob(onPoolChanged?: () => void | Promise<void>) {
  const { refreshAccounts, refreshEmails } = useApp();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AccountImportResult | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(0);

  const finish = async (res: AccountImportResult, addToPool: boolean): Promise<void> => {
    setResult(res);
    await Promise.all([
      refreshAccounts(),
      refreshEmails(),
      addToPool ? onPoolChanged?.() : Promise.resolve(),
    ]);
    if (res.imported > 0) toast.success(`成功导入 ${res.imported} 个账户`);
    if (res.skipped > 0) toast.info(`跳过 ${res.skipped} 个重复账户`);
    if (res.failed > 0) toast.error(`${res.failed} 个账户导入失败`);
  };

  const poll = (jobId: string, addToPool: boolean): Promise<void> =>
    new Promise((resolve) => {
      const tick = async (): Promise<void> => {
        setElapsed(Math.round((Date.now() - startedAtRef.current) / 1000));
        try {
          const snap = await api.getImportJob(jobId);
          setProgress({
            processed: snap.processed,
            total: snap.total,
            imported: snap.imported,
            skipped: snap.skipped,
            failed: snap.failed,
          });
          if (snap.status === "done") {
            if (snap.result) await finish(snap.result, addToPool);
            resolve();
          } else if (snap.status === "error") {
            toast.error(snap.error || "导入失败");
            resolve();
          } else {
            setTimeout(tick, POLL_MS);
          }
        } catch (err: unknown) {
          toast.error(errorMessage(err));
          resolve();
        }
      };
      void tick();
    });

  const start = async (req: ImportRequest): Promise<void> => {
    if (!req.text.trim()) return;
    setLoading(true);
    setResult(null);
    setProgress({ processed: 0, total: 0, imported: 0, skipped: 0, failed: 0 });
    startedAtRef.current = Date.now();
    setElapsed(0);
    try {
      const job = await api.startEmailImport(req.text, {
        provider: req.provider,
        group_id: req.groupId,
        add_to_pool: req.addToPool,
        custom_imap_host: req.customImapHost,
        custom_imap_port: Number(req.customImapPort) || 993,
      });
      await poll(job.job_id, req.addToPool);
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  return { loading, result, setResult, progress, elapsed, start };
}
