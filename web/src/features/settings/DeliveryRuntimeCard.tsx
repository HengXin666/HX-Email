import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { IconActivity, IconDatabase, IconRefresh } from "../../components/icons";
import { SettingsSection, type StatusTone } from "./SettingsControls";

interface RuntimeStatus {
  polling: {
    running: boolean;
    enabled: boolean;
    interval_seconds: number;
    last_run: string;
    next_run: string;
    last_error: string;
  };
  deliveries: {
    pending: number;
    sending: number;
    sent: number;
    failed: number;
    skipped: number;
    last_error: string;
    last_error_at: string;
  };
  pool: {
    enabled: boolean;
    api_key_configured: boolean;
    total: number;
    available: number;
    claimed: number;
  };
}

interface StatusItemProps {
  label: string;
  value: string;
  tone?: StatusTone;
}

const TONE_DOT = { success: "success", destructive: "destructive" } as const;

const StatusItem: React.FC<StatusItemProps> = ({ label, value, tone = "default" }) => (
  <div className="min-w-0 border-b px-3 py-2.5 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0">
    <dt className="text-[11px] text-muted-foreground">{label}</dt>
    <dd className="mt-1 truncate text-sm font-medium">
      {tone === "success" || tone === "destructive" ? (
        <Badge variant="outline" dot={TONE_DOT[tone]}>
          {value}
        </Badge>
      ) : (
        value
      )}
    </dd>
  </div>
);

export const DeliveryRuntimeCard: React.FC = () => {
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadStatus = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError("");
    try {
      setStatus(await api.getRuntimeStatus());
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : "运行状态加载失败");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const pollingTone: StatusTone = status?.polling.enabled ? "success" : "default";
  const deliveryTone: StatusTone = status?.deliveries.failed ? "destructive" : "success";
  const poolTone: StatusTone = status?.pool.enabled ? "success" : "default";

  return (
    <SettingsSection
      title="运行状态"
      icon={<IconActivity size={14} />}
      description="轮询、消息投递和外部邮箱池"
      contentClassName="space-y-3"
      action={
        <Button disabled={isLoading} variant="ghost" size="sm" onClick={() => void loadStatus()}>
          {isLoading ? <Spin size="sm" /> : <IconRefresh size={13} />}
          刷新
        </Button>
      }
    >
      <dl className="grid grid-cols-1 overflow-hidden rounded-md border bg-muted/40 sm:grid-cols-3">
        <StatusItem
          label="邮件轮询"
          value={
            status?.polling.enabled ? `运行中 · ${status.polling.interval_seconds}s` : "已暂停"
          }
          tone={pollingTone}
        />
        <StatusItem
          label="消息投递"
          value={
            status
              ? `${status.deliveries.sent} 已发送 · ${status.deliveries.failed} 失败`
              : "加载中"
          }
          tone={deliveryTone}
        />
        <StatusItem
          label="外部邮箱池"
          value={
            status?.pool.enabled ? `${status.pool.available}/${status.pool.total} 可领取` : "已关闭"
          }
          tone={poolTone}
        />
      </dl>
      {(error || status?.polling.last_error || status?.deliveries.last_error) && (
        <Alert variant="destructive">
          <IconActivity size={13} />
          <AlertDescription className="break-all text-xs">
            {error || status?.polling.last_error || status?.deliveries.last_error}
          </AlertDescription>
        </Alert>
      )}
      {status?.pool.enabled && !status.pool.api_key_configured && (
        <Alert variant="warning">
          <IconDatabase size={13} />
          <AlertDescription className="text-xs">请先在 API 安全中生成外部 API Key</AlertDescription>
        </Alert>
      )}
    </SettingsSection>
  );
};
