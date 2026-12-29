import { StatTile } from "@hx/ui/data";
import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import { Skeleton } from "@hx/ui/ui/skeleton";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../../api/client";
import {
  IconAlertTriangle,
  IconCheck,
  IconClock,
  IconDatabase,
  IconKey,
  IconMail,
  IconX,
} from "../../../../components/icons";
import type { AccountStats } from "../../../../types";
import { formatRelativeTime } from "../../../../utils/time";
import { RefreshButton } from "../../shared/RefreshButton";
import { useRequestGuard } from "../../shared/useRequestGuard";
import { errorMessage } from "../tokenModel";
import { AgeDistributionCard, ErrorCategoryCard, GroupDistributionCard } from "./DistributionCards";
import { PatrolPanel } from "./PatrolPanel";
import { PickByAgeCard } from "./PickByAgeCard";
import { StatChart } from "./StatChart";
import {
  dailyNewSeries,
  PROVIDER_DISPLAY,
  roundSuccessSeries,
  type StatsProvider,
  summarizeRounds,
} from "./statsModel";

const TILES: Array<{
  key: "total" | "microsoft" | "google" | "valid" | "invalid" | "unknown";
  label: string;
  color?: string;
  icon: React.ReactNode;
}> = [
  { key: "total", label: "总账号", icon: <IconMail size={14} /> },
  { key: "microsoft", label: "Microsoft", icon: <IconKey size={14} /> },
  { key: "google", label: "Google", icon: <IconKey size={14} /> },
  { key: "valid", label: "凭证有效", color: "var(--success)", icon: <IconCheck size={14} /> },
  {
    key: "invalid",
    label: "凭证失效",
    color: "var(--destructive)",
    icon: <IconAlertTriangle size={14} />,
  },
  { key: "unknown", label: "未验证", color: "var(--muted-foreground)", icon: <IconX size={14} /> },
];

/** 账号统计: 跟随服务商下拉, 只统计该服务商持有授权 Token 的账号 */
export const AccountStatsTab: React.FC<{ provider: StatsProvider }> = ({ provider }) => {
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [loading, setLoading] = useState(true);
  const beginRequest = useRequestGuard();

  const loadStats = useCallback(async (): Promise<void> => {
    const isCurrent = beginRequest();
    setLoading(true);
    try {
      const next = await api.getAccountStats(provider);
      if (isCurrent()) setStats(next);
    } catch (err: unknown) {
      if (isCurrent()) toast.error(errorMessage(err, "加载失败"));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginRequest, provider]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const newSeries = useMemo(() => (stats ? dailyNewSeries(stats) : []), [stats]);
  const rateSeries = useMemo(() => (stats ? roundSuccessSeries(stats) : []), [stats]);
  const summary = useMemo(() => (stats ? summarizeRounds(stats) : null), [stats]);

  if (!stats) {
    return loading ? (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" aria-busy="true">
        {TILES.map((tile) => (
          <Skeleton key={tile.key} className="h-20" />
        ))}
      </div>
    ) : (
      <Empty size="compact">
        <EmptyDescription>暂无数据</EmptyDescription>
      </Empty>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          凭证概览
          <span className="ml-2 text-[11px] font-normal text-muted-foreground">
            {PROVIDER_DISPLAY[provider]} · 仅统计持有授权 Token 的账号
          </span>
        </h3>
        <RefreshButton loading={loading} onClick={() => void loadStats()} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {TILES.map((tile) => (
          <StatTile
            key={tile.key}
            label={tile.label}
            value={stats[tile.key]}
            color={tile.color}
            icon={tile.icon}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">每日新增账号（近 30 天）</CardTitle>
          </CardHeader>
          <CardContent>
            <StatChart series={newSeries} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">每次巡航成功率（近 30 次巡航）</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span>
                  最近一次{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {summary.lastRate}%
                  </span>
                  <span className="ml-1">
                    （成功 {summary.lastSuccess} / {summary.lastTotal}）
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
              <div className="text-[11px] text-muted-foreground">近 30 天暂无巡航记录</div>
            )}
            {rateSeries.length > 0 ? (
              <StatChart
                series={rateSeries}
                maxValue={100}
                valueFormatter={(value) => `${Math.round(value)}%`}
              />
            ) : (
              <div className="py-10 text-center text-sm text-muted-foreground">
                每次巡航为一次批量刷新；巡航后会在此展示该轮成功率趋势。
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AgeDistributionCard buckets={stats.age_buckets} />
        <GroupDistributionCard groups={stats.by_group} ungrouped={stats.ungrouped} />
      </div>

      <ErrorCategoryCard provider={provider} categories={stats.error_categories} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PickByAgeCard key={provider} provider={provider} />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <IconDatabase size={14} /> 凭证刷新与巡检
            </CardTitle>
          </CardHeader>
          <CardContent>
            <PatrolPanel />
          </CardContent>
        </Card>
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
};
