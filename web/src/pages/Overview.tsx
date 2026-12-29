import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import { Topbar } from "../components/layout";
import { useVisiblePolling } from "../hooks/useVisiblePolling";
import { useApp } from "../store/AppContext";
import type { ActivityStats, LatestMailMessage, PoolStats, VerificationStats } from "../types";
import { OverviewWorkbench } from "./impl/OverviewWorkbench";

const LATEST_MAIL_REFRESH_MS = 30_000;

/**
 * 冷启动不重复拉 overview, 最新邮件只在可见时轮询
 * .agents/notes/implemented/bug-fix/2026-12-29-overview-single-fetch-visible-polling.md
 */
export const Overview: React.FC = () => {
  const { overview, emails, groups, platforms, accounts, refreshOverview } = useApp();
  const navigate = useNavigate();

  const [verificationStats, setVerificationStats] = useState<VerificationStats | null>(null);
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);
  const [activityStats, setActivityStats] = useState<ActivityStats | null>(null);
  const [latestMessages, setLatestMessages] = useState<LatestMailMessage[]>([]);
  const [statsLoading, setStatsLoading] = useState(false);

  const loadExtraStats = useCallback(async (): Promise<void> => {
    setStatsLoading(true);
    try {
      const [verificationResult, poolResult, activityResult, latestResult] = await Promise.all([
        api.getVerificationStats(),
        api.getPoolStats(),
        api.getActivityStats(),
        api.getLatestMessages(20),
      ]);
      setVerificationStats(verificationResult);
      setPoolStats(poolResult);
      setActivityStats(activityResult);
      setLatestMessages(latestResult);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "加载工作台统计失败");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const refreshLatestMessages = useCallback((): void => {
    void api
      .getLatestMessages(20)
      .then(setLatestMessages)
      .catch(() => undefined);
  }, []);

  const handleRefresh = useCallback(async (): Promise<void> => {
    await Promise.all([loadExtraStats(), refreshOverview()]);
  }, [loadExtraStats, refreshOverview]);

  // 上下文启动时不拉 overview, 每次挂载由本页拉一次 (F-PF-08)
  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  useEffect(() => {
    void loadExtraStats();
  }, [loadExtraStats]);

  useVisiblePolling(refreshLatestMessages, { intervalMs: LATEST_MAIL_REFRESH_MS });

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      <Topbar title="邮箱工作台" subtitle="可用邮箱、验证码、平台绑定、邮箱池与 API 接入" />
      <OverviewWorkbench
        overview={overview}
        emails={emails}
        groups={groups}
        platforms={platforms}
        accounts={accounts}
        verificationStats={verificationStats}
        poolStats={poolStats}
        activityStats={activityStats}
        latestMessages={latestMessages}
        statsLoading={statsLoading}
        onRefreshStats={handleRefresh}
        onNavigate={navigate}
      />
    </div>
  );
};
