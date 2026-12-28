import { DataTable } from "@hx/ui/data";
import { PaginationBar } from "@hx/ui/ui/pagination";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconFilter, IconServer } from "../components/icons";
import type { AuditLogEntry } from "../types";
import { AuditDetailSheet } from "./tools/audit-log/AuditDetailSheet";
import {
  ACTION_OPTIONS,
  auditColumns,
  RESOURCE_TYPE_OPTIONS,
} from "./tools/audit-log/auditColumns";
import { FilterSelect } from "./tools/shared/FilterSelect";
import { RefreshButton } from "./tools/shared/RefreshButton";
import { ToolPage } from "./tools/shared/ToolPage";
import { readPage, useQueryState } from "./tools/shared/useQueryState";
import { useRequestGuard } from "./tools/shared/useRequestGuard";

const PAGE_SIZE = 50;

/** 审计日志: 筛选/页码/详情在查询串
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export const AuditLog: React.FC = () => {
  const query = useQueryState();
  const action = query.get("action");
  const resourceType = query.get("resource");
  const page = readPage(query.get("page"));
  const openId = Number(query.get("log")) || null;

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const beginRequest = useRequestGuard();

  const offset = (page - 1) * PAGE_SIZE;
  const columns = useMemo(() => auditColumns(offset), [offset]);

  const loadLogs = useCallback(async () => {
    const isCurrent = beginRequest();
    setLoading(true);
    try {
      const params: Record<string, string | number> = { limit: PAGE_SIZE, offset };
      if (action) params.action = action;
      if (resourceType) params.resource_type = resourceType;
      const res = await api.getAuditLogs(params);
      if (!isCurrent()) return;
      setLogs(res.logs);
      setTotal(res.total);
    } catch (err: unknown) {
      if (isCurrent()) toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginRequest, offset, action, resourceType]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <ToolPage
      title="审计日志"
      subtitle="系统操作审计记录"
      actions={<RefreshButton loading={loading} onClick={() => void loadLogs()} />}
    >
      <DataTable
        aria-label="审计日志"
        data={logs}
        columns={columns}
        getRowId={(log) => String(log.id)}
        pageSize={PAGE_SIZE}
        loading={loading}
        density="compact"
        empty="暂无审计记录"
        onRowClick={(log) => query.update({ log: log.id })}
        toolbar={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <FilterSelect
              label="操作"
              allLabel="全部操作"
              value={action}
              options={ACTION_OPTIONS}
              icon={<IconFilter size={14} />}
              onChange={(value) => query.update({ action: value, page: null })}
            />
            <FilterSelect
              label="资源类型"
              allLabel="全部资源类型"
              value={resourceType}
              options={RESOURCE_TYPE_OPTIONS}
              icon={<IconServer size={14} />}
              onChange={(value) => query.update({ resource: value, page: null })}
            />
          </div>
        }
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
      <AuditDetailSheet
        log={logs.find((log) => log.id === openId)}
        onClose={() => query.update({ log: null })}
      />
    </ToolPage>
  );
};
