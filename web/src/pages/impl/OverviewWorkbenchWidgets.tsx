import { StatTile } from "@hx/ui/data";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@hx/ui/ui/empty";
import React from "react";
import {
  IconActivity,
  IconClock,
  IconCode,
  IconDatabase,
  IconKey,
  IconLink,
  IconMail,
  IconServer,
  IconShield,
} from "../../components/icons";
import type { ActivityStats, Group, Overview, Platform, UsableEmail } from "../../types";
import { tint } from "../../utils/tint";
import { getEmailKindLabel } from "./OverviewEmailList";

type WorkbenchIcon = React.FC<{ size?: number; className?: string }>;

interface OverviewMetricsProps {
  overview: Overview | null;
  visibleEmailCount: number;
  tempEmailCount: number;
  accountCount: number;
}

export const OverviewMetrics: React.FC<OverviewMetricsProps> = ({
  overview,
  visibleEmailCount,
  tempEmailCount,
  accountCount,
}) => {
  const tiles: Array<{ label: string; value: number; icon: WorkbenchIcon; color: string }> = [
    {
      label: "可用邮箱",
      value: overview?.usable_email_count ?? visibleEmailCount,
      icon: IconMail,
      color: "var(--info)",
    },
    {
      label: "平台绑定",
      value: overview?.binding_count ?? 0,
      icon: IconLink,
      color: "var(--success)",
    },
    {
      label: "邮箱池可用",
      value: overview?.pool_available_count ?? 0,
      icon: IconDatabase,
      color: "var(--chart-1)",
    },
    {
      label: "验证码记录",
      value: overview?.verification_count ?? 0,
      icon: IconKey,
      color: "var(--warning)",
    },
    {
      label: "临时邮箱",
      value: overview?.temp_email_count ?? tempEmailCount,
      icon: IconClock,
      color: "var(--chart-3)",
    },
    {
      label: "活跃源",
      value: overview?.account_count ?? accountCount,
      icon: IconShield,
      color: "var(--chart-4)",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      {tiles.map(({ label, value, icon: Icon, color }) => (
        <StatTile
          key={label}
          label={label}
          value={value}
          icon={<Icon size={14} />}
          color={color}
          className="px-4 py-3.5"
        />
      ))}
    </div>
  );
};

export const PaneHeader: React.FC<{ title: string; children?: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="flex min-h-12 items-center justify-between border-b px-5 py-2">
    <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
      {title}
    </h2>
    {children}
  </div>
);

interface OperationPanelProps {
  selectedEmail: UsableEmail | null;
  groups: Group[];
  platforms: Platform[];
  activityStats: ActivityStats | null;
  onNavigate: (path: string) => void;
}

const ACTIONS: Array<{ label: string; path: string; icon: WorkbenchIcon }> = [
  { label: "验证码", path: "/accounts", icon: IconKey },
  { label: "绑定平台", path: "/platforms", icon: IconLink },
  { label: "邮箱池", path: "/pool-admin", icon: IconDatabase },
  { label: "API", path: "/api", icon: IconCode },
];

export const OperationPanel: React.FC<OperationPanelProps> = ({
  selectedEmail,
  groups,
  platforms,
  activityStats,
  onNavigate,
}) => (
  <aside className="flex min-h-[320px] shrink-0 flex-col border-t lg:w-80 lg:border-t-0 lg:border-l">
    <PaneHeader title="详情与操作" />
    <div className="flex-1 space-y-5 overflow-auto p-5">
      {selectedEmail ? (
        <>
          <div>
            <div className="mb-2 flex items-center gap-2">
              <IconMail size={15} className="shrink-0 text-brand" />
              <h3 className="truncate text-sm font-semibold">
                {selectedEmail.label || selectedEmail.address}
              </h3>
            </div>
            <div className="font-mono text-xs break-all text-muted-foreground">
              {selectedEmail.address}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge
                variant="outline"
                dot={selectedEmail.status === "active" ? "success" : "muted"}
              >
                {selectedEmail.status === "active" ? "活跃" : selectedEmail.status}
              </Badge>
              <Badge variant="outline" style={tint(selectedEmail.group?.color)}>
                {selectedEmail.group?.name ?? "未分组"}
              </Badge>
              <Badge variant="secondary">{getEmailKindLabel(selectedEmail.kind)}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {ACTIONS.map(({ label, path, icon: Icon }) => (
              <Button key={label} variant="outline" size="sm" onClick={() => onNavigate(path)}>
                <Icon size={13} /> {label}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Empty size="compact">
          <EmptyMedia variant="icon">
            <IconMail size={18} />
          </EmptyMedia>
          <EmptyDescription>选择一个可用邮箱查看操作入口</EmptyDescription>
        </Empty>
      )}

      <div className="border-t pt-5">
        <h4 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          资源概况
        </h4>
        <div className="grid grid-cols-3 gap-3 text-center">
          <MiniCount icon={IconServer} label="平台" value={platforms.length} />
          <MiniCount icon={IconDatabase} label="分组" value={groups.length} />
          <MiniCount icon={IconActivity} label="今日" value={activityStats?.today_actions ?? 0} />
        </div>
      </div>
    </div>
  </aside>
);

const MiniCount: React.FC<{ icon: WorkbenchIcon; label: string; value: number }> = ({
  icon: Icon,
  label,
  value,
}) => (
  <div className="rounded-md bg-muted px-2 py-2">
    <Icon size={13} className="mx-auto text-muted-foreground" />
    <div className="mt-1 text-base font-semibold tabular-nums">{value}</div>
    <div className="text-xs text-muted-foreground">{label}</div>
  </div>
);
