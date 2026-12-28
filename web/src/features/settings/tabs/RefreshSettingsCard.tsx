import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import type React from "react";
import { IconRefresh } from "../../../components/icons";
import type { EmailAccount } from "../../../types";
import { formatRelativeTime } from "../../../utils/time";
import { SettingsSection, ToggleRow } from "../SettingsControls";
import type { SettingsTabProps } from "../types";
import { GlobalRefreshCard } from "./GlobalRefreshCard";

interface RefreshSettingsCardProps
  extends Pick<SettingsTabProps, "settings" | "setSetting" | "toast" | "accounts"> {
  isAdmin: boolean;
}

const refreshedAt = (account: EmailAccount): string =>
  account.last_refresh_at || account.refresh_failed_at || "";

const RecentRefreshList: React.FC<{ accounts: EmailAccount[] }> = ({ accounts }) => {
  const recent: EmailAccount[] = accounts
    .filter((account) => refreshedAt(account))
    .sort((left, right) => refreshedAt(right).localeCompare(refreshedAt(left)))
    .slice(0, 12);
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">最近刷新时间（按最近刷新排序）</div>
      {recent.length === 0 ? (
        <div className="rounded-md border px-3 py-2 text-xs text-muted-foreground">
          暂无刷新记录
        </div>
      ) : (
        <ul className="max-h-60 divide-y overflow-y-auto rounded-md border">
          {recent.map((account) => (
            <li
              key={account.id}
              className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
            >
              <span className="truncate font-mono">{account.primary_address}</span>
              {account.refresh_failed_at ? (
                <span className="shrink-0 text-warning">
                  失败于 {formatRelativeTime(account.refresh_failed_at)}
                </span>
              ) : (
                <span className="shrink-0 text-success">
                  刷新于 {formatRelativeTime(account.last_refresh_at || "")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const RefreshSettingsCard: React.FC<RefreshSettingsCardProps> = ({
  settings,
  setSetting,
  toast,
  accounts,
  isAdmin,
}) => (
  <SettingsSection title="凭证刷新（OAuth token）" icon={<IconRefresh size={14} />}>
    <Alert variant="info">
      <AlertDescription className="text-xs">
        <p>
          批量刷新（全部/失败/分组/快速巡查）按账号<b>随机错峰</b>：每账号随机延迟 1..N
          秒后再刷新，避免同批秒级连刷被微软风控引擎聚类标记为 compromised（security interrupt for
          collecting proof，20260823 实测： 4 个账号同一刷新批次 3 秒内同时被标）。
        </p>
      </AlertDescription>
    </Alert>
    {/* 系统级设置只有管理员能保存 */}
    {isAdmin && (
      <>
        <Field label="批量刷新错峰上限（秒，0 = 关闭错峰）">
          <Input
            type="number"
            value={settings.refresh_stagger_max_seconds ?? "20"}
            onChange={(event) => setSetting("refresh_stagger_max_seconds", event.target.value)}
          />
        </Field>
        <Field label="全局刷新并发数（1..64，默认 8）">
          <Input
            type="number"
            min="1"
            max="64"
            value={settings.refresh_concurrent_workers ?? "8"}
            onChange={(event) => setSetting("refresh_concurrent_workers", event.target.value)}
          />
        </Field>
      </>
    )}
    <GlobalRefreshCard toast={toast} />
    {isAdmin && (
      <>
        <ToggleRow
          label="后台定时随机刷新"
          description="平台按周期自动刷新全部账号 token（错峰执行），巡检只读状态"
          enabled={settings.refresh_schedule_enabled === "true"}
          onChange={(value) => setSetting("refresh_schedule_enabled", value ? "true" : "false")}
        />
        <Field label="定时刷新间隔（秒，60..86400，默认 3600）">
          <Input
            type="number"
            value={settings.refresh_schedule_interval_seconds ?? "3600"}
            onChange={(event) =>
              setSetting("refresh_schedule_interval_seconds", event.target.value)
            }
          />
        </Field>
      </>
    )}
    <RecentRefreshList accounts={accounts || []} />
  </SettingsSection>
);
