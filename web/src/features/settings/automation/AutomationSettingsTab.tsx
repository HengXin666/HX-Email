import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import type React from "react";
import { IconClock, IconFolder } from "../../../components/icons";
import { DeliveryRuntimeCard } from "../DeliveryRuntimeCard";
import { ScriptPipelineCard } from "../ScriptPipelineCard";
import { SettingsSection, ToggleRow } from "../SettingsControls";
import type { SettingsTabProps } from "../types";
import { BrowserNotificationCard } from "./BrowserNotificationCard";
import { EmailForwardingCard } from "./EmailForwardingCard";
import { MessageForwardingCards } from "./MessageForwardingCards";

/**
 * 自动化 tab: 运行状态, 轮询, 分组默认, 通知与转发
 * .agents/notes/implemented/feature/2026-12-29-web-settings-hx-ui.md
 */
export const AutomationSettingsTab: React.FC<SettingsTabProps> = (props) => {
  const { settings, setSetting, toast, user } = props;
  return (
    <>
      <DeliveryRuntimeCard />
      <SettingsSection title="自动轮询" icon={<IconClock size={14} />}>
        <ToggleRow
          label="定期检查新邮件"
          description="按设定间隔轮询已启用分组中的邮箱"
          enabled={settings.enable_auto_polling === "true"}
          onChange={(value) => setSetting("enable_auto_polling", value ? "true" : "false")}
        />
        <div className="max-w-xs">
          <Field label="轮询间隔 (秒)">
            <Input
              type="number"
              min="3"
              max="86400"
              value={settings.polling_interval || "30"}
              onChange={(event) => setSetting("polling_interval", event.target.value)}
            />
          </Field>
        </div>
      </SettingsSection>
      <SettingsSection title="新建分组默认选项" icon={<IconFolder size={14} />}>
        <div className="max-w-xs">
          <Field label="默认代理地址（可选）">
            <Input
              placeholder="例如: 127.0.0.1:7890 或 http://host:port"
              value={settings.group_default_proxy_url || ""}
              onChange={(event) => setSetting("group_default_proxy_url", event.target.value)}
            />
          </Field>
        </div>
        <ToggleRow
          label="自动轮询组内邮箱"
          description="新建分组时默认勾选「自动轮询组内邮箱」；导入分组未指定时也按此配置"
          enabled={settings.group_default_polling_enabled !== "false"}
          onChange={(value) =>
            setSetting("group_default_polling_enabled", value ? "true" : "false")
          }
        />
        <ToggleRow
          label="发送新邮件通知与转发"
          description="新建分组时默认勾选「发送新邮件通知与转发」；导入分组未指定时也按此配置"
          enabled={settings.group_default_notify_enabled !== "false"}
          onChange={(value) => setSetting("group_default_notify_enabled", value ? "true" : "false")}
        />
      </SettingsSection>
      <BrowserNotificationCard toast={toast} />
      <EmailForwardingCard {...props} />
      <MessageForwardingCards {...props} />
      <ScriptPipelineCard
        settings={settings}
        setSetting={setSetting}
        isAdmin={Boolean(user?.is_admin)}
      />
    </>
  );
};
