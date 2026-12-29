import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useEffect, useState } from "react";
import { api } from "../../../api/client";
import {
  IconAlertTriangle,
  IconDatabase,
  IconRefresh,
  IconServer,
  IconUpload,
} from "../../../components/icons";
import { SettingsSection, StatusRow } from "../SettingsControls";
import type { SettingsTabProps } from "../types";

interface SyncStatus {
  running: boolean;
  enabled: boolean;
  interval_seconds: number;
  last_run: string;
  next_run: string;
  last_error: string;
  last_summary: Record<string, unknown>;
}

export const SyncSettingsTab: React.FC<SettingsTabProps> = ({ settings, setSetting, toast }) => {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshStatus = (): void => {
    void api
      .getSyncStatus()
      .then(setStatus)
      .catch(() => undefined);
  };

  useEffect(() => {
    refreshStatus();
    const timer = window.setInterval(refreshStatus, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSyncNow = async (): Promise<void> => {
    setIsSyncing(true);
    try {
      const report = await api.runSyncNow();
      if (report.error) {
        toast(`同步出错：${report.error}`, "error");
      } else {
        toast("同步完成", "success");
      }
      refreshStatus();
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "同步失败", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      <SettingsSection
        title="主从同步配置"
        icon={<IconServer size={14} />}
        description="主从同步用于上下游备份：从主实例拉取快照 + 将本地变更推回主实例（双向收敛，两端只增不删）。配置后需点击右上角「保存设置」生效。"
      >
        <Field label="主实例地址">
          <Input
            value={settings.sync_url || ""}
            onChange={(event) => setSetting("sync_url", event.target.value)}
            placeholder="http://vps.example.com:8080"
          />
        </Field>
        <Field label="同步 Token">
          <Input
            type="password"
            value={settings.sync_token || ""}
            onChange={(event) => setSetting("sync_token", event.target.value)}
            placeholder="主实例管理员 token 或外部 API Key"
          />
        </Field>
        <Field label="同步间隔 (秒)">
          <Input
            type="number"
            min="0"
            max="86400"
            value={settings.sync_interval_seconds || "300"}
            onChange={(event) => setSetting("sync_interval_seconds", event.target.value)}
          />
        </Field>
        <Field label="全量同步间隔 (秒)">
          <Input
            type="number"
            min="0"
            max="2592000"
            value={settings.sync_full_interval_seconds || "86400"}
            onChange={(event) => setSetting("sync_full_interval_seconds", event.target.value)}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          常规同步按变更日志增量传输（仅交换自上次以来的变更，不整库打包）；超过「全量同步
          间隔」才做一次全量快照作为基线纠偏，默认 24 小时。间隔为 0 表示仅启动时同步一次； Token
          使用主实例管理员登录 token 或主实例外部 API Key，加密存储，环境变量中的初始值
          会在首次启动时自动写入设置。
        </p>
      </SettingsSection>

      <SettingsSection
        title="同步状态"
        icon={<IconRefresh size={14} />}
        contentClassName="max-w-md space-y-3"
      >
        <dl className="space-y-2">
          <StatusRow
            icon={IconServer}
            label="启用状态"
            value={status?.enabled ? "已启用" : "未配置"}
            tone={status?.enabled ? "success" : "muted"}
          />
          <StatusRow icon={IconRefresh} label="上次同步" value={status?.last_run || "从未同步"} />
          <StatusRow icon={IconDatabase} label="下次同步" value={status?.next_run || "—"} />
        </dl>
        {status?.last_error && (
          <Alert variant="destructive">
            <IconAlertTriangle size={14} />
            <AlertDescription className="break-all text-xs">{status.last_error}</AlertDescription>
          </Alert>
        )}
        <Button disabled={isSyncing} size="sm" onClick={() => void handleSyncNow()}>
          {isSyncing ? <Spin size="sm" /> : <IconUpload size={13} />}
          立即同步
        </Button>
      </SettingsSection>
    </>
  );
};
