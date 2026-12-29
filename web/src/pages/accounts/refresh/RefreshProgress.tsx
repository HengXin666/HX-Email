import { Button } from "@hx/ui/ui/button";
import { Progress } from "@hx/ui/ui/progress";
import { Spin } from "@hx/ui/ui/spin";
import { useEffect, useState } from "react";
import { IconX } from "../../../components/icons";
import type { SSERefreshEvent } from "../../../types";

interface RecentItem {
  email: string;
  success: boolean;
}

interface RefreshProgressProps {
  progress: SSERefreshEvent | null;
  running: boolean;
  onClose: () => void;
}

/** SSE 刷新进度: 实时成功/失败计数 + 最近 5 个账号 */
export function RefreshProgress({
  progress,
  running,
  onClose,
}: RefreshProgressProps): React.JSX.Element | null {
  const [recent, setRecent] = useState<RecentItem[]>([]);

  useEffect(() => {
    if (progress?.type !== "progress" || !progress.email) return;
    const item: RecentItem = { email: progress.email, success: !!progress.success };
    setRecent((prev: RecentItem[]) => [item, ...prev].slice(0, 5));
  }, [progress]);

  useEffect(() => {
    if (running) setRecent([]);
  }, [running]);

  if (!running) return null;
  const current: number = progress?.current ?? 0;
  const total: number = progress?.total ?? 1;
  const pct: number = total > 0 ? Math.round((current / total) * 100) : 0;
  const successCount: number = recent.filter((x: RecentItem) => x.success).length;

  return (
    <div className="border-b bg-card px-4 py-3 sm:px-6" role="status" aria-live="polite">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Spin size="sm" />
          <span className="text-sm font-semibold">正在刷新 Token...</span>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="flex items-center gap-1 text-success">
              <span className="inline-block size-1.5 rounded-full bg-success" />
              {successCount}
            </span>
            <span className="flex items-center gap-1 text-destructive">
              <span className="inline-block size-1.5 rounded-full bg-destructive" />
              {recent.length - successCount}
            </span>
            <span className="text-muted-foreground">
              {current}/{total}
            </span>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {progress?.email && (
            <span
              className="max-w-56 truncate font-mono text-xs text-muted-foreground"
              title={progress.email}
            >
              {progress.email}
            </span>
          )}
          <Button variant="ghost" size="icon-xs" onClick={onClose} aria-label="关闭进度">
            <IconX size={14} />
          </Button>
        </div>
      </div>
      <Progress value={pct} size="sm" className="mb-2" aria-label="刷新进度" />
      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {recent.map((item: RecentItem, i: number) => (
            <span
              key={`${item.email}-${i}`}
              title={item.email}
              className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[11px] ${
                item.success
                  ? "border-success/20 bg-success/10 text-success"
                  : "border-destructive/20 bg-destructive/10 text-destructive"
              }`}
            >
              {item.email.length > 28 ? `${item.email.slice(0, 28)}…` : item.email}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
