import { DataTable, StatTile } from "@hx/ui/data";
import { Button } from "@hx/ui/ui/button";
import { Chip, ChipGroup } from "@hx/ui/ui/chip-group";
import { PaginationBar } from "@hx/ui/ui/pagination";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconActivity, IconAlertTriangle, IconCheck, IconX } from "../components/icons";
import type { RefreshLog, RefreshStats } from "../types";
import { InvalidTokenDialog } from "./tools/refresh-log/InvalidTokenDialog";
import { RefreshDetailDialog } from "./tools/refresh-log/RefreshDetailDialog";
import { refreshColumns } from "./tools/refresh-log/refreshColumns";
import { RefreshButton } from "./tools/shared/RefreshButton";
import { ToolPage } from "./tools/shared/ToolPage";
import { readPage, useQueryState } from "./tools/shared/useQueryState";
import { useRequestGuard } from "./tools/shared/useRequestGuard";

const PAGE_SIZE = 20;

const STAT_ITEMS = [
  { key: "total", label: "总刷新次数", icon: IconActivity, color: "var(--brand)" },
  { key: "success", label: "成功", icon: IconCheck, color: "var(--success)" },
  { key: "failed", label: "失败", icon: IconX, color: "var(--destructive)" },
  { key: "pending", label: "疑似失效 Token", icon: IconAlertTriangle, color: "var(--warning)" },
] as const;

const STATUS_FILTERS = [
  { value: "success", label: "成功" },
  { value: "failed", label: "失败" },
] as const;

export const RefreshLogPage: React.FC = () => {
  const query = useQueryState();
  const status = query.get("status");
  const page = readPage(query.get("page"));
  const openId = Number(query.get("log")) || null;
  const showInvalid = query.get("view") === "invalid";

  const [logs, setLogs] = useState<RefreshLog[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<RefreshStats | null>(null);
  const [loading, setLoading] = useState(true);
  const beginRequest = useRequestGuard();

  const offset = (page - 1) * PAGE_SIZE;
  const columns = useMemo(() => refreshColumns(offset), [offset]);
  const visible = useMemo(
    () => (status ? logs.filter((log) => log.status === status) : logs),
    [logs, status],
  );

  const loadLogs = useCallback(async () => {
    const isCurrent = beginRequest();
    setLoading(true);
    try {
      const [logRes, statsRes] = await Promise.all([
        api.getRefreshLogs(PAGE_SIZE, offset),
        api.getRefreshStats(),
      ]);
      if (!isCurrent()) return;
      setLogs(logRes.logs);
      setTotal(logRes.total);
      setStats(statsRes);
    } catch (err: unknown) {
      if (isCurrent()) toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginRequest, offset]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <ToolPage
      title="刷新日志"
      subtitle="Token 刷新历史记录"
      actions={<RefreshButton loading={loading} onClick={() => void loadLogs()} />}
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {STAT_ITEMS.map(({ key, label, icon: Icon, color }) => (
          <StatTile
            key={key}
            label={label}
            value={stats?.[key] ?? 0}
            color={color}
            icon={<Icon size={16} />}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipGroup
          aria-label="状态筛选"
          all
          value={status || null}
          onValueChange={(value) => query.update({ status: value, page: null })}
        >
          {STATUS_FILTERS.map((filter) => (
            <Chip key={filter.value} value={filter.value}>
              {filter.label}
            </Chip>
          ))}
        </ChipGroup>
        <Button variant="outline" onClick={() => query.update({ view: "invalid" })}>
          <IconAlertTriangle size={14} /> 查看失效 Token
        </Button>
      </div>

      <DataTable
        aria-label="刷新日志"
        data={visible}
        columns={columns}
        getRowId={(log) => String(log.id)}
        pageSize={PAGE_SIZE}
        loading={loading}
        density="compact"
        empty="暂无刷新记录"
        onRowClick={(log) => query.update({ log: log.id })}
      />
      {total > PAGE_SIZE && (
        <PaginationBar
          page={page}
          total={total}
          pageSize={PAGE_SIZE}
          showRange
          onPageChange={(next) => query.update({ page: next === 1 ? null : next })}
        />
      )}

      <RefreshDetailDialog
        log={logs.find((log) => log.id === openId)}
        onClose={() => query.update({ log: null })}
      />
      <InvalidTokenDialog open={showInvalid} onClose={() => query.update({ view: null })} />
    </ToolPage>
  );
};
