import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import type React from "react";
import { useState } from "react";
import { api } from "../../../api/client";
import {
  IconAlertTriangle,
  IconDatabase,
  IconKey,
  IconRefresh,
  IconShield,
} from "../../../components/icons";
import { maskValue } from "../../../pages/impl/settings_api";
import { SettingsSection, ToggleRow } from "../SettingsControls";
import type { SettingsTabProps } from "../types";

const POOL_ENDPOINTS = [
  "POST /api/external/pool/claim-random",
  "POST /api/external/pool/claim-release",
  "POST /api/external/pool/claim-complete",
  "GET /api/external/pool/stats",
];

/**
 * 外部 API Key, 额外 Keys, 访问限制, 外部邮箱池
 * .agents/notes/implemented/feature/2026-12-29-web-settings-hx-ui.md
 */
export const ApiSecuritySettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  setSetting,
  toast,
}) => {
  const [plaintextKey, setPlaintextKey] = useState<string | null>(null);
  const [isPlaintextVisible, setIsPlaintextVisible] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const externalAPIKey: string = settings.external_api_key || "";

  const handleReveal = async (): Promise<void> => {
    setIsRevealing(true);
    try {
      const result = await api.getAPIKeyPlaintext();
      setPlaintextKey(result.external_api_key);
      setIsPlaintextVisible(true);
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "读取 API Key 失败", "error");
    } finally {
      setIsRevealing(false);
    }
  };

  const handleRotate = async (): Promise<void> => {
    setIsRotating(true);
    try {
      const result = await api.rotateExternalAPIKey();
      setSetting("external_api_key", result.external_api_key);
      setPlaintextKey(result.external_api_key);
      setIsPlaintextVisible(true);
      toast(externalAPIKey ? "外部 API Key 已轮换" : "外部 API Key 已生成", "success");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "生成 API Key 失败", "error");
    } finally {
      setIsRotating(false);
    }
  };

  const visibleKey: string =
    isPlaintextVisible && plaintextKey ? plaintextKey : maskValue(externalAPIKey, 6);

  const keyActions: React.ReactNode = (
    <>
      <Button disabled={isRevealing} variant="ghost" size="sm" onClick={() => void handleReveal()}>
        {isRevealing ? <Spin size="sm" /> : <IconKey size={13} />}
        查看
      </Button>
      <Button disabled={isRotating} variant="ghost" size="sm" onClick={() => void handleRotate()}>
        {isRotating ? <Spin size="sm" /> : <IconRefresh size={13} />}
        {externalAPIKey ? "轮换" : "生成"}
      </Button>
    </>
  );

  return (
    <>
      <SettingsSection
        title="外部 API Key"
        icon={<IconKey size={14} />}
        contentClassName="max-w-2xl space-y-3"
      >
        {externalAPIKey ? (
          <CopyField
            aria-label="外部 API Key"
            copyLabel="复制 API Key"
            value={visibleKey}
            copyValue={plaintextKey || externalAPIKey}
            onCopy={() => toast("已复制到剪贴板", "success")}
            onCopyError={() => toast("复制失败，请手动复制", "error")}
            actions={keyActions}
          />
        ) : (
          // 没有 Key 时不用 CopyField: 它 disabled 会连带让 "生成" 点不到
          <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-1">
            <span className="text-sm text-muted-foreground">尚未生成</span>
            <div className="flex items-center gap-1">{keyActions}</div>
          </div>
        )}
        {isPlaintextVisible && plaintextKey && (
          <Alert variant="warning">
            <IconAlertTriangle size={14} />
            <AlertDescription className="text-xs">
              此 Key 具有邮箱池访问权限，请仅提供给受信任的调用方。
            </AlertDescription>
          </Alert>
        )}
      </SettingsSection>

      <SettingsSection title="额外 API Keys" icon={<IconKey size={14} />}>
        <Field label="JSON 字符串数组">
          <Textarea
            value={settings.external_api_keys || "[]"}
            onChange={(event) => setSetting("external_api_keys", event.target.value)}
            rows={4}
            className="font-mono"
            placeholder={'["key-one", "key-two"]'}
          />
        </Field>
      </SettingsSection>

      <SettingsSection title="访问限制" icon={<IconShield size={14} />}>
        <Field label="每个 API Key 每分钟最大请求数" description="设为 0 表示不限制">
          <Input
            type="number"
            min="0"
            value={settings.external_api_rate_limit_per_minute || "60"}
            onChange={(event) =>
              setSetting("external_api_rate_limit_per_minute", event.target.value)
            }
          />
        </Field>
        <ToggleRow
          label="隐藏原始邮件内容"
          description="外部 API 响应中不返回原始正文"
          enabled={settings.external_api_disable_raw_content === "true"}
          onChange={(value) =>
            setSetting("external_api_disable_raw_content", value ? "true" : "false")
          }
        />
        <ToggleRow
          label="禁用等待邮件接口"
          description="关闭外部调用方的等待新邮件能力"
          enabled={settings.external_api_disable_wait_message === "true"}
          onChange={(value) =>
            setSetting("external_api_disable_wait_message", value ? "true" : "false")
          }
        />
      </SettingsSection>

      <SettingsSection title="外部邮箱池 API" icon={<IconDatabase size={14} />}>
        <ToggleRow
          label="启用外部邮箱池"
          description="允许携带 Authorization: Bearer (外部 API Key) 的服务领取、释放和完成邮箱任务"
          enabled={settings.pool_external_enabled === "true"}
          onChange={(value) => setSetting("pool_external_enabled", value ? "true" : "false")}
        />
        <ul className="grid gap-1 rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs text-muted-foreground">
          {POOL_ENDPOINTS.map((endpoint) => (
            <li key={endpoint}>{endpoint}</li>
          ))}
        </ul>
      </SettingsSection>
    </>
  );
};
