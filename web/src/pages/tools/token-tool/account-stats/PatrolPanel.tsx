import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Progress } from "@hx/ui/ui/progress";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, subscribePatrol } from "../../../../api/client";
import { IconPause, IconPlay, IconRefresh, IconSquare } from "../../../../components/icons";
import type { PatrolSnapshot, PatrolStreamEvent } from "../../../../types";
import { formatRelativeTime } from "../../../../utils/time";
import { errorMessage } from "../tokenModel";

const RUNNING_STATES = new Set(["starting", "running", "paused", "stopping"]);

const STATUS_LABELS: Record<string, string> = {
  idle: "空闲",
  starting: "启动中",
  running: "进行中",
  paused: "已暂停",
  stopping: "终止中",
  done: "已完成",
  error: "出错",
  stopped: "已终止",
};

/**
 * 持久化巡检面板: 刷新/切换页面不丢失状态, 支持暂停/恢复/终止。
 *
 * 巡检在服务端后台线程执行; 本组件挂载时先查状态, 若进行中则订阅 SSE 事件流
 * (自动重连 + 服务端回放缓冲事件补全进度), 终态后订阅自动结束。
 */
export const PatrolPanel: React.FC = () => {
  const [snapshot, setSnapshot] = useState<PatrolSnapshot | null>(null);
  const [starting, setStarting] = useState(false);
  const [acting, setActing] = useState(false);
  const subscribingRef = useRef(false);

  const refreshStatus = useCallback(async (): Promise<void> => {
    try {
      setSnapshot(await api.patrolStatus());
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    }
  }, []);

  const handleStreamEvent = useCallback((event: PatrolStreamEvent): void => {
    if (event.type === "status") {
      setSnapshot(event as PatrolSnapshot);
    } else if (event.type === "start") {
      setSnapshot((prev) =>
        prev ? { ...prev, status: "running", total: event.total ?? prev.total } : prev,
      );
    } else if (event.type === "progress") {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              status: "running",
              current: event.current ?? prev.current,
              total: event.total ?? prev.total,
              email: event.email ?? prev.email,
            }
          : prev,
      );
    } else if (event.type === "complete") {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              status: event.error ? "error" : event.stopped ? "stopped" : "done",
              current: event.total ?? prev.current,
              total: event.total ?? prev.total,
              success: typeof event.success === "number" ? event.success : prev.success,
              failed: event.failed ?? prev.failed,
            }
          : prev,
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void refreshStatus().then(() => {
      if (cancelled || subscribingRef.current) return;
      // 挂载时若已有巡检进行中, 立即订阅补全进度
      void subscribePatrol((event) => {
        if (!cancelled) handleStreamEvent(event);
      }).catch(() => {
        /* 订阅失败不阻塞页面 */
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startPatrol = async (): Promise<void> => {
    setStarting(true);
    try {
      const result = await api.patrolStart({ mode: "all" });
      setSnapshot(result.snapshot);
      subscribingRef.current = true;
      void subscribePatrol(handleStreamEvent).catch(() => {
        /* 重连逻辑在 subscribePatrol 内部 */
      });
    } catch (err: unknown) {
      toast.error(errorMessage(err));
      await refreshStatus();
    } finally {
      setStarting(false);
    }
  };

  const runAction = async (
    action: "pause" | "resume" | "stop",
    successMessage: string,
  ): Promise<void> => {
    setActing(true);
    try {
      const result =
        action === "pause"
          ? await api.patrolPause()
          : action === "resume"
            ? await api.patrolResume()
            : await api.patrolStop();
      setSnapshot(result.snapshot);
      if (result.success) toast.success(successMessage);
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const running = snapshot !== null && RUNNING_STATES.has(snapshot.status);
  const paused = snapshot?.status === "paused";
  const pct =
    snapshot && snapshot.total > 0
      ? Math.min(100, Math.round((snapshot.current / snapshot.total) * 100))
      : 0;

  const failedRun = snapshot?.status === "error" || snapshot?.status === "stopped";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold" aria-live="polite">
          <Badge
            variant="outline"
            dot={running ? "info" : failedRun ? "destructive" : "muted"}
            live={running && !paused}
          >
            {snapshot ? (STATUS_LABELS[snapshot.status] ?? snapshot.status) : "查询中..."}
          </Badge>
          {snapshot?.mode_label ? (
            <span className="text-xs font-normal text-muted-foreground">
              ({snapshot.mode_label})
            </span>
          ) : null}
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="刷新巡检状态"
          title="刷新状态"
          onClick={() => void refreshStatus()}
        >
          <IconRefresh size={13} />
        </Button>
      </div>

      {snapshot && snapshot.status !== "idle" && (
        <div className="space-y-1.5 rounded-md border bg-muted/40 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="tabular-nums text-muted-foreground">
              {snapshot.current}/{snapshot.total}
              {snapshot.email ? ` · ${snapshot.email}` : ""}
            </span>
            <span className="flex items-center gap-2 tabular-nums">
              <span className="text-success">成功 {snapshot.success}</span>
              <span className="text-destructive">失败 {snapshot.failed}</span>
            </span>
          </div>
          <Progress
            aria-label="巡检进度"
            value={pct}
            size="sm"
            tone={failedRun ? "destructive" : "success"}
          />
          {snapshot.started_at && (
            <div className="text-[10px] text-muted-foreground">
              开始于 {formatRelativeTime(snapshot.started_at)}
              {snapshot.finished_at ? ` · 结束于 ${formatRelativeTime(snapshot.finished_at)}` : ""}
            </div>
          )}
          {snapshot.error && (
            <div className="break-all text-[11px] text-destructive">{snapshot.error}</div>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={() => void startPatrol()}
          disabled={running || starting}
          title="批量刷新全部 OAuth 账号 Token"
        >
          {starting ? <Spin size="sm" /> : <IconRefresh size={13} />}
          巡查全部
        </Button>
        {running && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void runAction(paused ? "resume" : "pause", paused ? "已恢复" : "已暂停")
            }
            disabled={acting}
            title={paused ? "恢复巡检" : "暂停巡检"}
          >
            {paused ? <IconPlay size={13} /> : <IconPause size={13} />}
            {paused ? "恢复" : "暂停"}
          </Button>
        )}
        {running && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => void runAction("stop", "已终止巡检")}
            disabled={acting}
            title="终止巡检"
          >
            <IconSquare size={12} />
            终止
          </Button>
        )}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        巡检在后台执行, 刷新页面或切换页面不会中断; 可随时回到本页查看进度、暂停或终止。
      </p>
    </div>
  );
};
