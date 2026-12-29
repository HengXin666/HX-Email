import { Progress } from "@hx/ui/ui/progress";
import type React from "react";
import type { AccountImportResult } from "../../../types";
import type { ImportProgress } from "./useImportJob";

function Panel({
  title,
  aside,
  children,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="overflow-hidden rounded-lg border bg-muted/40">
      <div className="flex items-center justify-between gap-2 border-b bg-card px-4 py-3">
        <span className="text-sm font-semibold">{title}</span>
        {aside}
      </div>
      <div className="space-y-2 px-4 py-3">{children}</div>
    </div>
  );
}

const STAT_TONES = {
  success: "border-success/20 bg-success/10 text-success",
  warning: "border-warning/20 bg-warning/10 text-warning",
  destructive: "border-destructive/20 bg-destructive/10 text-destructive",
} as const;

function Stat({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone: keyof typeof STAT_TONES;
}): React.JSX.Element {
  return (
    <div className={`rounded-md border p-2 text-center ${STAT_TONES[tone]}`}>
      <div className="text-lg font-bold tabular-nums">{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

export function ImportResultPanel({ result }: { result: AccountImportResult }): React.JSX.Element {
  const total: number = result.imported + result.skipped + result.failed;
  const errors = result.errors ?? [];
  return (
    <Panel
      title="导入结果"
      aside={
        <span className="mr-auto ml-2 text-xs text-muted-foreground">共处理 {total} 个账户</span>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        <Stat value={result.imported} label="成功导入" tone="success" />
        <Stat value={result.skipped} label="跳过（重复）" tone="warning" />
        <Stat value={result.failed} label="失败" tone="destructive" />
      </div>
      {errors.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            查看 {errors.length} 条错误详情（含 {result.errors_total ?? errors.length} 条）
          </summary>
          <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
            {errors.map((err, i) => (
              <div
                key={`${err.line}-${i}`}
                className="rounded-sm border border-destructive/10 bg-destructive/5 px-2 py-1 font-mono text-xs"
              >
                <span className="text-muted-foreground">#{err.line}</span>
                {err.email && <span className="ml-2 text-muted-foreground">{err.email}</span>}
                <span className="ml-2 text-destructive">{err.error}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {result.errors_total > errors.length && (
        <p className="text-xs text-muted-foreground">
          仅显示前 {errors.length} 条，共 {result.errors_total} 条错误
        </p>
      )}
    </Panel>
  );
}

interface ImportProgressPanelProps {
  lineCount: number;
  elapsed: number;
  progress: ImportProgress | null;
}

export function ImportProgressPanel({
  lineCount,
  elapsed,
  progress,
}: ImportProgressPanelProps): React.JSX.Element {
  const total: number = progress?.total || lineCount;
  const processed: number = progress?.processed ?? 0;
  const pct: number = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  return (
    <Panel
      title={`正在导入 ${lineCount} 条凭证…`}
      aside={<span className="text-xs tabular-nums text-muted-foreground">已等待 {elapsed}s</span>}
    >
      <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>
          已处理 {processed} / {total}
        </span>
        <span>{pct}%</span>
      </div>
      <Progress value={pct} aria-label="导入进度" />
      <div className="text-xs tabular-nums text-muted-foreground">
        成功 {progress?.imported ?? 0} · 跳过 {progress?.skipped ?? 0} · 失败{" "}
        {progress?.failed ?? 0}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        导入在后台逐条写入：进度条持续前进说明一切正常；关闭弹窗不会中断导入。
      </p>
    </Panel>
  );
}
