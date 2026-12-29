import type { ColumnDef } from "@hx/ui/data";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import type { PoolAdminAccount } from "../../../types";
import { formatDateTime } from "../../../utils/time";
import { DANGER_ACTIONS, getAccountActions, getActionLabel, POOL_STATUS } from "./poolModel";

interface PoolColumnsOptions {
  offset: number;
  busyId: number | null;
  onAction: (account: PoolAdminAccount, action: string) => void;
}

/**
 * 行内操作按状态给出, 危险操作由页面二次确认
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export function poolColumns({
  offset,
  busyId,
  onAction,
}: PoolColumnsOptions): ColumnDef<PoolAdminAccount>[] {
  return [
    {
      id: "index",
      header: "#",
      enableSorting: false,
      meta: { width: 48, hideBelow: "sm" },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">{offset + row.index + 1}</span>
      ),
    },
    {
      id: "email",
      header: "邮箱",
      enableSorting: false,
      cell: ({ row }) => <span className="font-mono text-xs break-all">{row.original.email}</span>,
    },
    {
      id: "provider",
      header: "服务商",
      enableSorting: false,
      meta: { align: "center", hideBelow: "md" },
      cell: ({ row }) => <span className="text-xs">{row.original.provider}</span>,
    },
    {
      id: "status",
      header: "状态",
      enableSorting: false,
      meta: { align: "center" },
      cell: ({ row }) => {
        const status = POOL_STATUS[row.original.pool_status];
        return row.original.pool_status ? (
          <Badge variant="outline" dot={status?.tone ?? "muted"}>
            {status?.label ?? row.original.pool_status}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">未入池</span>
        );
      },
    },
    {
      id: "group",
      header: "分组",
      enableSorting: false,
      meta: { hideBelow: "md" },
      cell: ({ row }) => <span className="text-xs">{row.original.group_name || "--"}</span>,
    },
    {
      id: "claimed_by",
      header: "领取者",
      enableSorting: false,
      meta: { hideBelow: "md" },
      cell: ({ row }) => <span className="text-xs">{row.original.claimed_by || "--"}</span>,
    },
    {
      id: "claimed_at",
      header: "领取时间",
      enableSorting: false,
      meta: { align: "right", hideBelow: "md" },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.claimed_at ? formatDateTime(row.original.claimed_at) : "--"}
        </span>
      ),
    },
    {
      id: "actions",
      header: "操作",
      enableSorting: false,
      meta: { align: "right" },
      cell: ({ row }) => (
        <div className="flex flex-wrap justify-end gap-1">
          {getAccountActions(row.original).map((action) => (
            <Button
              key={action}
              size="xs"
              variant={DANGER_ACTIONS.has(action) ? "destructive" : "outline"}
              disabled={busyId === row.original.id}
              onClick={() => onAction(row.original, action)}
            >
              {getActionLabel(row.original, action)}
            </Button>
          ))}
        </div>
      ),
    },
  ];
}
