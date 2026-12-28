import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Empty, EmptyDescription, EmptyMedia } from "@hx/ui/ui/empty";
import { PaginationBar } from "@hx/ui/ui/pagination";
import { Spin } from "@hx/ui/ui/spin";
import { AnimatePresence, motion } from "framer-motion";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import {
  IconActivity,
  IconAlertTriangle,
  IconCheck,
  IconClock,
  IconKey,
  IconMail,
  IconRefresh,
  IconX,
} from "../components/icons";
import { Topbar } from "../components/layout";
import { usePagination } from "../hooks/usePagination";
import type { InvalidTokenCandidate, RefreshLog, RefreshStats } from "../types";
import { formatRelativeTime } from "../utils/time";
import { tint } from "../utils/tint";

const PAGE_SIZE = 20;

const STAT_ITEMS = [
  { key: "total", label: "总刷新次数", icon: IconActivity, tone: "bg-brand-soft text-brand" },
  { key: "success", label: "成功", icon: IconCheck, tone: "bg-success/10 text-success" },
  { key: "failed", label: "失败", icon: IconX, tone: "bg-destructive/10 text-destructive" },
  {
    key: "pending",
    label: "疑似失效 Token",
    icon: IconAlertTriangle,
    tone: "bg-warning/10 text-warning",
  },
] as const;

const STATUS_COLORS: Record<string, string> = {
  success: "#3fb950",
  failed: "#f85149",
  pending: "#d29922",
};

const STATUS_LABELS: Record<string, string> = {
  success: "成功",
  failed: "失败",
  pending: "进行中",
};

const STATUS_ICONS: Record<string, React.FC<{ size?: number }>> = {
  success: IconCheck,
  failed: IconX,
  pending: IconClock,
};

export const RefreshLogPage: React.FC = () => {
  const [logs, setLogs] = useState<RefreshLog[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<RefreshStats | null>(null);
  const [candidates, setCandidates] = useState<InvalidTokenCandidate[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed">("all");
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<RefreshLog | null>(null);
  const [showCandidates, setShowCandidates] = useState(false);
  const [candidatesLoading, setCandidatesLoading] = useState(false);

  const pagination = usePagination({ pageSize: PAGE_SIZE, total });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const [logRes, statsRes] = await Promise.all([
        api.getRefreshLogs(PAGE_SIZE, pagination.offset),
        api.getRefreshStats(),
      ]);
      setLogs(logRes.logs);
      setTotal(logRes.total);
      setStats(statsRes);
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      setLoading(false);
    }
  }, [pagination.offset]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleLoadCandidates = async () => {
    setShowCandidates(true);
    setCandidatesLoading(true);
    try {
      const res = await api.getInvalidTokenCandidates(200, 0);
      setCandidates(res.candidates);
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      setCandidatesLoading(false);
    }
  };

  const filteredLogs = useMemo(() => {
    if (statusFilter === "all") return logs;
    return logs.filter((l) => l.status === statusFilter);
  }, [logs, statusFilter]);

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      <Topbar
        title="刷新日志"
        subtitle="Token 刷新历史记录"
        actions={
          <Button disabled={loading} variant="outline" onClick={loadLogs}>
            {loading && <Spin size="sm" />}
            <IconRefresh size={14} /> 刷新
          </Button>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="max-w-7xl mx-auto space-y-5"
        >
          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {STAT_ITEMS.map(({ key, label, icon: Icon, tone }) => (
              <Card key={key} className="flex-row items-start justify-between gap-3 p-4">
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">{label}</div>
                  <div className="text-2xl font-bold tabular-nums">{stats?.[key] ?? 0}</div>
                </div>
                <span className={`flex size-9 items-center justify-center rounded-lg ${tone}`}>
                  <Icon size={18} />
                </span>
              </Card>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 bg-gh-canvas-subtle border border-gh-border rounded-lg p-1">
              {(["all", "success", "failed"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    setStatusFilter(f);
                    pagination.reset();
                  }}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${
                    statusFilter === f
                      ? "bg-gh-canvas-inset text-gh-text shadow-xs"
                      : "text-gh-text-muted hover:text-gh-text"
                  }`}
                >
                  {f === "all" ? "全部" : f === "success" ? "成功" : "失败"}
                </button>
              ))}
            </div>
            <Button variant="outline" onClick={handleLoadCandidates}>
              <IconAlertTriangle size={14} /> 查看失效 Token
            </Button>
          </div>

          {/* Log Table */}
          <div className="rounded-xl border border-gh-border bg-gh-canvas-subtle overflow-hidden">
            <div className="flex items-center px-4 py-2.5 border-b border-gh-border bg-gh-canvas-inset text-xs font-semibold text-gh-text-muted uppercase tracking-wider">
              <div className="w-8 shrink-0">#</div>
              <div className="flex-1 min-w-0">邮箱</div>
              <div className="w-20 shrink-0 text-center">状态</div>
              <div className="flex-1 min-w-0 hidden md:block">消息</div>
              <div className="w-32 shrink-0 text-right hidden sm:block">时间</div>
            </div>

            <div className="divide-y divide-gh-border/50">
              <AnimatePresence mode="wait">
                {loading ? (
                  <Empty size="compact" aria-busy="true">
                    <EmptyMedia>
                      <Spin size="md" />
                    </EmptyMedia>
                    <EmptyDescription>加载中...</EmptyDescription>
                  </Empty>
                ) : filteredLogs.length === 0 ? (
                  <Empty size="compact">
                    <EmptyDescription>暂无刷新记录</EmptyDescription>
                  </Empty>
                ) : (
                  filteredLogs.map((log, i) => {
                    const StatusIcon = STATUS_ICONS[log.status] || IconClock;
                    const color = STATUS_COLORS[log.status] || "#6e7681";
                    return (
                      <motion.div
                        key={log.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.02 }}
                        onClick={() => {
                          if (log.status === "failed" && log.error_detail) {
                            setSelectedLog(log);
                          }
                        }}
                        className={`flex items-center px-4 py-3 text-sm hover:bg-gh-border/20 transition-colors ${
                          log.status === "failed" && log.error_detail ? "cursor-pointer" : ""
                        }`}
                      >
                        <div className="w-8 shrink-0 text-gh-text-secondary text-xs tabular-nums">
                          {pagination.offset + i + 1}
                        </div>
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <IconMail size={13} className="text-gh-text-muted shrink-0" />
                          <span className="text-gh-text truncate font-mono text-xs">
                            {log.email}
                          </span>
                        </div>
                        <div className="w-20 shrink-0 flex justify-center">
                          <Badge variant="outline" style={tint(color)}>
                            <StatusIcon size={10} />
                            <span>{STATUS_LABELS[log.status] || log.status}</span>
                          </Badge>
                        </div>
                        <div className="flex-1 min-w-0 hidden md:block">
                          <span className="text-gh-text-secondary text-xs truncate block">
                            {log.message || "—"}
                          </span>
                        </div>
                        <div className="w-32 shrink-0 text-right hidden sm:block">
                          <span className="text-xs text-gh-text-secondary flex items-center justify-end gap-1">
                            <IconClock size={10} />
                            {formatRelativeTime(log.started_at || log.created_at)}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </AnimatePresence>
            </div>
          </div>

          {pagination.totalPages > 1 && (
            <PaginationBar
              page={pagination.page}
              total={pagination.totalPages}
              pageSize={1}
              onPageChange={pagination.goTo}
            />
          )}
        </motion.div>
      </div>

      {/* Error Detail Modal */}
      <Dialog
        open={!!selectedLog}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>刷新失败详情</DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-3">
              <div className="rounded-md border border-gh-border bg-gh-canvas-inset p-3">
                <div className="text-xs text-gh-text-secondary mb-1">邮箱地址</div>
                <div className="text-sm font-mono text-gh-text">{selectedLog.email}</div>
              </div>
              <div className="rounded-md border border-gh-border bg-gh-canvas-inset p-3">
                <div className="text-xs text-gh-text-secondary mb-1">失败原因</div>
                <div className="text-sm text-gh-text">{selectedLog.message || "未知错误"}</div>
              </div>
              {selectedLog.error_detail && (
                <div className="rounded-md border border-gh-danger/30 bg-gh-danger/5 p-3">
                  <div className="text-xs text-gh-danger mb-1 font-medium flex items-center gap-1">
                    <IconAlertTriangle size={12} /> 错误详情
                  </div>
                  <pre className="text-xs text-gh-danger whitespace-pre-wrap break-all font-mono">
                    {selectedLog.error_detail}
                  </pre>
                </div>
              )}
              <div className="flex items-center gap-4 text-xs text-gh-text-secondary">
                <span>开始: {formatRelativeTime(selectedLog.started_at)}</span>
                <span>结束: {formatRelativeTime(selectedLog.completed_at)}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Invalid Token Candidates Modal */}
      <Dialog
        open={showCandidates}
        onOpenChange={(open) => {
          if (!open) setShowCandidates(false);
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>疑似失效 Token 账户</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {candidatesLoading ? (
              <Empty size="compact" aria-busy="true">
                <EmptyMedia>
                  <Spin size="md" />
                </EmptyMedia>
                <EmptyDescription>加载中...</EmptyDescription>
              </Empty>
            ) : candidates.length === 0 ? (
              <Empty size="compact">
                <EmptyDescription>暂无疑似失效 Token</EmptyDescription>
              </Empty>
            ) : (
              candidates.map((c, i) => (
                <motion.div
                  key={c.account_id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="rounded-lg border border-gh-border bg-gh-canvas-inset p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-md bg-gh-danger/10 text-gh-danger flex items-center justify-center shrink-0">
                      <IconKey size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gh-text font-mono">{c.email}</div>
                      <div className="text-xs text-gh-text-secondary mt-0.5">
                        Account ID: {c.account_id}
                      </div>
                      {c.error_detail && (
                        <pre className="mt-2 text-xs text-gh-danger whitespace-pre-wrap break-all font-mono bg-gh-danger/5 border border-gh-danger/20 rounded-sm p-2">
                          {c.error_detail}
                        </pre>
                      )}
                      <div className="mt-1.5 text-xs text-gh-text-secondary flex items-center gap-1">
                        <IconClock size={10} />
                        最后失败: {formatRelativeTime(c.last_failed_at)}
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
