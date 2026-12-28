import type { ColumnDef } from "@hx/ui/data";
import { Badge } from "@hx/ui/ui/badge";
import type React from "react";
import type { RefreshLog } from "../../../types";
import { formatRelativeTime } from "../../../utils/time";

const STATUS: Record<string, { label: string; tone: "success" | "destructive" | "warning" }> = {
  success: { label: "成功", tone: "success" },
  failed: { label: "失败", tone: "destructive" },
  pending: { label: "进行中", tone: "warning" },
};

export const RefreshStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <Badge variant="outline" dot={STATUS[status]?.tone ?? "muted"}>
    {STATUS[status]?.label ?? status}
  </Badge>
);

/**
 * 服务端分页, 状态筛选只作用于当前页 (与旧版一致)
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export function refreshColumns(offset: number): ColumnDef<RefreshLog>[] {
  return [
    {
      id: "index",
      header: "#",
      enableSorting: false,
      meta: { width: 48 },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">{offset + row.index + 1}</span>
      ),
    },
    {
      id: "email",
      header: "邮箱",
      enableSorting: false,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.email}</span>,
    },
    {
      id: "status",
      header: "状态",
      enableSorting: false,
      meta: { align: "center" },
      cell: ({ row }) => <RefreshStatusBadge status={row.original.status} />,
    },
    {
      id: "message",
      header: "消息",
      enableSorting: false,
      meta: { hideBelow: "md", className: "max-w-80" },
      cell: ({ row }) => (
        <span className="block truncate text-xs text-muted-foreground">
          {row.original.message || "—"}
        </span>
      ),
    },
    {
      id: "time",
      header: "时间",
      enableSorting: false,
      meta: { align: "right", hideBelow: "sm" },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {formatRelativeTime(row.original.started_at || row.original.created_at)}
        </span>
      ),
    },
  ];
}
