import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import {
  IconAlertTriangle,
  IconCheck,
  IconClock,
  IconDatabase,
  IconKey,
  IconMail,
  IconRefresh,
  IconX,
} from "../../components/icons";
import type { AccountStats } from "../../types";
import { formatRelativeTime } from "../../utils/time";
import { errorMessage } from "../accounts/model/errors";
import { AgePicker } from "../accounts/stats/AgePicker";
import {
  AgeBuckets,
  ErrorDistribution,
  GroupDistribution,
  StatCard,
  StatsCard,
} from "../accounts/stats/StatsDistributions";
import { PatrolPanel } from "./PatrolPanel";
import { type ChartSeries, StatChart } from "./StatChart";

const PROVIDER_DISPLAY: Record<string, string> = {
  microsoft: "Microsoft (Outlook)",
  google: "Google (Gmail)",
};

const ROUND_SCOPES: Record<string, string> = {
  all: "全量巡航",
  failed: "失败重刷",
  group: "分组巡航",
  ungrouped: "未分组巡航",
  selected: "选中刷新",
};

function formatRoundTime(iso: string): string {
  const d: Date = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 16).replace("T", " ");
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function roundScopeLabel(scope: string): string {
  return ROUND_SCOPES[scope.startsWith("group:") ? "group" : scope] ?? scope;
}

/** 每次巡航 (服务端已排除单刷) 的成功率序列 */
function useRoundSeries(stats: AccountStats | null) {
  return useMemo(() => {
    const rounds = stats?.refresh_rounds ?? [];
    if (rounds.length === 0) return { series: [] as ChartSeries[], summary: null };
    const series: ChartSeries[] = [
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
    const last = rounds[rounds.length - 1];
    const summary = last && {
      last,
      avg: rounds.reduce((sum, r) => sum + r.success_rate, 0) / rounds.length,
      totalSuccess: rounds.reduce((sum, r) => sum + r.success, 0),
      total: rounds.reduce((sum, r) => sum + r.total, 0),
      count: rounds.length,
    };
    return { series, summary };
  }, [stats]);
}

/** Token 工具页「账号统计」Tab: 只统计所选服务商的授权 Token 账号 */
export function AccountStatsTab({
  provider,
}: {
  provider: "microsoft" | "google";
}): React.JSX.Element {
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [loading, setLoading] = useState(true);
  const providerLabel: string = PROVIDER_DISPLAY[provider] ?? provider;

  const loadStats = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      setStats(await api.getAccountStats(provider));
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const dailyNewSeries: ChartSeries[] = useMemo(
    () =>
      stats
        ? [
            {
              key: "new",
              label: "每日新增账号",
              color: "var(--info)",
              fill: true,
              points: stats.daily_new.map((d) => ({ label: d.date.slice(5), value: d.count })),
            },
          ]
        : [],
    [stats],
  );
  const rounds = useRoundSeries(stats);

  if (!stats) {
    return (
      <Empty size="compact">
        <EmptyTitle as="p">{loading ? "加载中..." : "暂无数据"}</EmptyTitle>
      </Empty>
    );
  }

  const summary = rounds.summary;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          凭证概览
          <span className="ml-2 text-[11px] font-normal text-muted-foreground">
            {providerLabel} · 仅统计持有授权 Token 的账号
          </span>
        </h3>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void loadStats()}
          title="刷新统计"
          aria-label="刷新统计"
        >
          <IconRefresh size={14} className={loading ? "animate-spin" : ""} />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="总账号" value={stats.total} icon={<IconMail size={14} />} />
        <StatCard label="Microsoft" value={stats.microsoft} icon={<IconKey size={14} />} />
        <StatCard label="Google" value={stats.google} icon={<IconKey size={14} />} />
        <StatCard
          label="凭证有效"
          value={stats.valid}
          tone="success"
          icon={<IconCheck size={14} />}
        />
        <StatCard
          label="凭证失效"
          value={stats.invalid}
          tone="danger"
          icon={<IconAlertTriangle size={14} />}
        />
        <StatCard label="未验证" value={stats.unknown} tone="muted" icon={<IconX size={14} />} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <StatsCard title="每日新增账号（近 30 天）">
          <StatChart series={dailyNewSeries} />
        </StatsCard>
        <StatsCard title="每次巡航成功率（近 30 次巡航）">
          {summary ? (
            <div className="-mt-2 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span>
                最近一次{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {summary.last.success_rate}%
                </span>
                <span className="ml-1">
                  （成功 {summary.last.success} / {summary.last.total}）
                </span>
              </span>
              <span>
                平均成功率{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {summary.avg.toFixed(1)}%
                </span>
              </span>
              <span>
                共 {summary.count} 次 · 累计成功{" "}
                <span className="tabular-nums text-success">{summary.totalSuccess}</span>/{" "}
                <span className="tabular-nums text-foreground">{summary.total}</span>
              </span>
            </div>
          ) : (
            <div className="-mt-2 mb-3 text-[11px] text-muted-foreground">近 30 天暂无巡航记录</div>
          )}
          {rounds.series.length > 0 ? (
            <StatChart
              series={rounds.series}
              maxValue={100}
              valueFormatter={(v) => `${Math.round(v)}%`}
            />
          ) : (
            <div className="py-10 text-center text-sm text-muted-foreground">
              每次巡航为一次批量刷新；巡航后会在此展示该轮成功率趋势。
            </div>
          )}
        </StatsCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AgeBuckets buckets={stats.age_buckets} />
        <GroupDistribution stats={stats} />
      </div>

      <ErrorDistribution stats={stats} providerLabel={providerLabel} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AgePicker providerName={provider === "microsoft" ? "outlook" : "gmail"} />
        <StatsCard
          title={
            <>
              <IconDatabase size={14} /> 凭证刷新与巡检
            </>
          }
        >
          <PatrolPanel />
        </StatsCard>
      </div>

      {stats.last_refresh && (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <IconClock size={11} />
          最近一次凭证刷新: {formatRelativeTime(stats.last_refresh)} · 刷新失败账号
          {stats.failed_refresh} 个（可到「刷新日志」查看详情）
        </div>
      )}
    </div>
  );
}
