import { Alert, AlertAction, AlertDescription, AlertTitle } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useEffect, useState } from "react";
import { api } from "../../../api/client";
import {
  IconActivity,
  IconCheck,
  IconCode,
  IconDownload,
  IconGlobe,
  IconServer,
} from "../../../components/icons";
import { SettingsSection, StatusRow } from "../SettingsControls";
import type { Toast } from "../types";

interface Announcement {
  title: string;
  body: string;
  html_url: string;
  current_version: string;
  latest_version: string;
  has_update: boolean;
}

interface UpdateStatus {
  enabled: boolean;
  available: boolean;
  available_reason: string;
  running: boolean;
  phase: string;
  success: boolean | null;
  message: string;
  output: string;
  target_version: string;
  started_at: string;
  finished_at: string;
  last_update: { success?: boolean; version?: string; finished_at?: string };
}

const displayVersion = (value: string): string => `v${value.replace(/^v/i, "")}`;

export const SystemStatusCard: React.FC<{ toast: Toast }> = ({ toast }) => {
  const [version, setVersion] = useState("");
  const [pythonVersion, setPythonVersion] = useState("");
  const [platform, setPlatform] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [isLoadingAnnouncement, setIsLoadingAnnouncement] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    void api
      .getVersionCheck()
      .then((result) => {
        setVersion(result.current_version || result.version || "");
        setRepositoryUrl(result.repository_url || "");
        setAnnouncement({
          title: result.title || result.latest_version || result.current_version,
          body: result.body || "",
          html_url: result.html_url || "",
          current_version: result.current_version,
          latest_version: result.latest_version || result.current_version,
          has_update: result.has_update,
        });
      })
      .catch(() => undefined);
    void api
      .getDeploymentInfo()
      .then((result) => {
        setPythonVersion(result.python_version);
        setPlatform(result.platform);
      })
      .catch(() => undefined);
    void api
      .getUpdateStatus()
      .then(setUpdateStatus)
      .catch(() => undefined);
  }, []);

  const handleAnnouncement = async (): Promise<void> => {
    setIsLoadingAnnouncement(true);
    try {
      const result = await api.getUpdateAnnouncement();
      setAnnouncement(result);
      toast(result.success ? "已获取最新公告" : result.title, result.success ? "success" : "info");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "获取更新公告失败", "error");
    } finally {
      setIsLoadingAnnouncement(false);
    }
  };

  const pollUpdateStatus = (): void => {
    window.setTimeout(async () => {
      try {
        const status = await api.getUpdateStatus();
        setUpdateStatus(status);
        if (status.running) {
          pollUpdateStatus();
          return;
        }
        setIsUpdating(false);
        if (status.success) {
          toast("更新完成，页面即将刷新", "success");
          window.setTimeout(() => window.location.reload(), 1500);
        } else {
          toast(status.message || "更新失败", "error");
        }
      } catch {
        // 容器重建期间连接中断: 等服务恢复后重载
        window.setTimeout(() => window.location.reload(), 5000);
      }
    }, 2000);
  };

  const startUpdate = async (): Promise<void> => {
    if (!announcement) return;
    setIsUpdateDialogOpen(false);
    setIsUpdating(true);
    try {
      await api.applyUpdate(announcement.latest_version);
      toast("更新已启动，正在拉取新镜像…", "info");
      pollUpdateStatus();
    } catch (error: unknown) {
      setIsUpdating(false);
      toast(error instanceof Error ? error.message : "启动更新失败", "error");
    }
  };

  return (
    <SettingsSection
      title="系统状态"
      icon={<IconServer size={14} />}
      contentClassName="max-w-md space-y-3"
    >
      <dl className="space-y-2">
        <StatusRow icon={IconActivity} label="应用版本" value={version || "..."} />
        <StatusRow icon={IconServer} label="Python" value={pythonVersion || "..."} />
        <StatusRow icon={IconGlobe} label="平台" value={platform || "..."} />
        <StatusRow
          icon={IconDownload}
          label="版本更新"
          value={announcement?.has_update ? "有可用更新" : "已是最新"}
          tone={announcement?.has_update ? "warning" : "success"}
        />
        {updateStatus?.last_update?.success && (
          <StatusRow
            icon={IconCheck}
            label="上次更新"
            value={`${displayVersion(updateStatus.last_update.version || "")} ${
              updateStatus.last_update.finished_at || ""
            }`}
            tone="success"
          />
        )}
        {repositoryUrl && (
          <StatusRow
            icon={IconCode}
            label="项目仓库"
            value={repositoryUrl.replace("https://github.com/", "")}
          />
        )}
      </dl>
      {announcement?.has_update && (
        <Alert variant="warning">
          <AlertTitle>发现新版本 {displayVersion(announcement.latest_version)}</AlertTitle>
          <AlertDescription className="text-xs">
            <p>
              当前版本 v{announcement.current_version || version} · {announcement.title}
            </p>
            {updateStatus && !updateStatus.available && <p>{updateStatus.available_reason}</p>}
            {isUpdating && (
              <p className="flex items-center gap-2" aria-live="polite">
                <Spin size="sm" />
                {updateStatus?.phase ? `正在更新（${updateStatus.phase}）…` : "正在更新…"}
              </p>
            )}
          </AlertDescription>
          {!isUpdating && updateStatus?.available && (
            <AlertAction>
              <Button size="sm" onClick={() => setIsUpdateDialogOpen(true)}>
                <IconDownload size={13} /> 立即更新
              </Button>
            </AlertAction>
          )}
        </Alert>
      )}
      <Button
        disabled={isLoadingAnnouncement}
        variant="outline"
        size="sm"
        onClick={() => void handleAnnouncement()}
      >
        {isLoadingAnnouncement ? <Spin size="sm" /> : <IconDownload size={13} />}
        获取更新公告
      </Button>
      {announcement && (
        <div className="rounded-md border bg-muted/40 p-3 text-sm">
          <div className="font-medium">{announcement.title || announcement.latest_version}</div>
          {announcement.body && (
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-sans text-xs text-muted-foreground">
              {announcement.body}
            </pre>
          )}
          {announcement.html_url && (
            <Button variant="link" size="sm" className="mt-1 h-auto px-0" asChild>
              <a href={announcement.html_url} target="_blank" rel="noreferrer">
                查看发布页
              </a>
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={isUpdateDialogOpen}
        title={`更新到 ${displayVersion(announcement?.latest_version ?? "")}`}
        description="将自动拉取最新镜像并重建容器，服务会短暂中断（约 10~60 秒），更新期间请勿关闭页面。是否继续？"
        confirmLabel="确认更新"
        onConfirm={startUpdate}
        onOpenChange={(open) => {
          if (!open) setIsUpdateDialogOpen(false);
        }}
      />
    </SettingsSection>
  );
};
