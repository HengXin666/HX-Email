import type { ColumnDef } from "@hx/ui/data";
import { Badge } from "@hx/ui/ui/badge";
import type { AuditLogEntry } from "../../../types";
import { formatDateTimeFull } from "../../../utils/time";

type Tone = "success" | "warning" | "destructive" | "info" | "muted";

const ACTION_TONES: Record<string, Tone> = {
  create: "success",
  update: "info",
  delete: "destructive",
  claim: "info",
  release: "warning",
  complete: "success",
  freeze: "warning",
  unfreeze: "success",
  retire: "muted",
  login: "info",
  logout: "muted",
  add_to_pool: "success",
  remove_from_pool: "destructive",
  cooldown: "info",
};

const ACTIONS = [
  "create",
  "update",
  "delete",
  "claim",
  "release",
  "complete",
  "freeze",
  "unfreeze",
  "retire",
  "login",
  "logout",
];

const RESOURCE_TYPES = [
  "account",
  "pool_entry",
  "email",
  "platform",
  "binding",
  "token",
  "user",
  "setting",
];

export const ACTION_OPTIONS = ACTIONS.map((value) => ({ value, label: value }));
export const RESOURCE_TYPE_OPTIONS = RESOURCE_TYPES.map((value) => ({ value, label: value }));

export const ActionBadge: React.FC<{ action: string }> = ({ action }) => (
  <Badge variant="outline" dot={ACTION_TONES[action] ?? "muted"}>
    {action}
  </Badge>
);

const idText = (id: number | null): string => (id === null ? "--" : `#${id}`);

/**
 * 服务端分页, 列不排序
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export function auditColumns(offset: number): ColumnDef<AuditLogEntry>[] {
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
      id: "time",
      header: "时间",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-xs tabular-nums">{formatDateTimeFull(row.original.created_at)}</span>
      ),
    },
    {
      id: "user",
      header: "用户",
      enableSorting: false,
      meta: { align: "center" },
      cell: ({ row }) => (
        <span className="text-xs tabular-nums">{idText(row.original.user_id)}</span>
      ),
    },
    {
      id: "action",
      header: "操作",
      enableSorting: false,
      meta: { align: "center" },
      cell: ({ row }) => <ActionBadge action={row.original.action} />,
    },
    {
      id: "resource_type",
      header: "资源类型",
      enableSorting: false,
      meta: { align: "center", hideBelow: "md" },
      cell: ({ row }) => <span className="text-xs">{row.original.resource_type}</span>,
    },
    {
      id: "resource_id",
      header: "资源ID",
      enableSorting: false,
      meta: { align: "center", hideBelow: "md" },
      cell: ({ row }) => (
        <span className="text-xs tabular-nums">{idText(row.original.resource_id)}</span>
      ),
    },
    {
      id: "detail",
      header: "详情",
      enableSorting: false,
      meta: { hideBelow: "md", className: "max-w-64" },
      cell: ({ row }) => (
        <span className="block truncate text-xs text-muted-foreground">
          {row.original.detail || "--"}
        </span>
      ),
    },
    {
      id: "ip",
      header: "IP",
      enableSorting: false,
      meta: { align: "right", hideBelow: "sm" },
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.ip_address || "--"}
        </span>
      ),
    },
  ];
}
