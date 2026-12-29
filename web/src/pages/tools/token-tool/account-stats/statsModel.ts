import type { AccountStats } from "../../../../types";
import type { ChartSeries } from "./StatChart";

export type StatsProvider = "microsoft" | "google";

export const PROVIDER_DISPLAY: Record<StatsProvider, string> = {
  microsoft: "Microsoft (Outlook)",
  google: "Google (Gmail)",
};

export const ERROR_CATEGORY_COLORS: Record<string, string> = {
  token_expired: "var(--destructive)",
  app_config: "var(--warning)",
  account_access: "var(--chart-3)",
  network: "var(--chart-4)",
  other: "var(--muted-foreground)",
};

const formatRoundTime = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 16).replace("T", " ");
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const ROUND_SCOPE_LABELS: Record<string, string> = {
  all: "全量巡航",
  failed: "失败重刷",
  group: "分组巡航",
  ungrouped: "未分组巡航",
  selected: "选中刷新",
};

const roundScopeLabel = (scope: string): string =>
  ROUND_SCOPE_LABELS[scope.startsWith("group:") ? "group" : scope] ?? scope;

export const dailyNewSeries = (stats: AccountStats): ChartSeries[] => [
  {
    key: "new",
    label: "每日新增账号",
    color: "var(--info)",
    fill: true,
    points: stats.daily_new.map((d) => ({ label: d.date.slice(5), value: d.count })),
  },
];

/** 横轴是每次巡航 (服务端已排除单号手刷), 纵轴是该轮成功率 */
export const roundSuccessSeries = (stats: AccountStats): ChartSeries[] => {
  const rounds = stats.refresh_rounds ?? [];
  if (rounds.length === 0) return [];
  return [
    {
      key: "rate",
      label: "成功率",
      color: "var(--success)",
      fill: true,
      points: rounds.map((r) => ({
        label: formatRoundTime(r.started_at),
        value: r.success_rate,
        detail: `${roundScopeLabel(r.scope)} · 成功 ${r.success} / 总数 ${r.total}（失败 ${r.failed}）`,
      })),
    },
  ];
};

export interface RoundSummary {
  lastRate: number;
  lastSuccess: number;
  lastTotal: number;
  avg: number;
  totalSuccess: number;
  total: number;
  count: number;
}

export const summarizeRounds = (stats: AccountStats): RoundSummary | null => {
  const rounds = stats.refresh_rounds ?? [];
  const last = rounds[rounds.length - 1];
  if (!last) return null;
  return {
    lastRate: last.success_rate,
    lastSuccess: last.success,
    lastTotal: last.total,
    avg: rounds.reduce((sum, r) => sum + r.success_rate, 0) / rounds.length,
    totalSuccess: rounds.reduce((sum, r) => sum + r.success, 0),
    total: rounds.reduce((sum, r) => sum + r.total, 0),
    count: rounds.length,
  };
};
