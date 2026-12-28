import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useState } from "react";
import { IconKey } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import { SettingsSection } from "../SettingsControls";
import type { SettingsTabProps } from "../types";
import { GoogleVerificationCard } from "./GoogleVerificationCard";
import { RefreshSettingsCard } from "./RefreshSettingsCard";
import { SystemStatusCard } from "./SystemStatusCard";
import { VerificationAICard } from "./VerificationAICard";

export const BasicSettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  setSetting,
  toast,
  user,
  accounts,
}) => {
  const { updateCredentials } = useApp();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const handlePasswordSave = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!newPassword || newPassword !== confirmPassword || !user) {
      toast(!newPassword ? "请输入新密码" : "两次密码不一致", "error");
      return;
    }
    setIsSavingPassword(true);
    try {
      await updateCredentials(user.username, newPassword);
      setNewPassword("");
      setConfirmPassword("");
      toast("密码已更新", "success");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "密码更新失败", "error");
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <>
      <SettingsSection title="登录密码" icon={<IconKey size={14} />}>
        <form className="max-w-md space-y-4" onSubmit={(event) => void handlePasswordSave(event)}>
          <Field label="新密码">
            <Input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </Field>
          <Field label="确认密码">
            <Input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={isSavingPassword}>
            {isSavingPassword && <Spin size="sm" />}
            更新密码
          </Button>
        </form>
      </SettingsSection>

      {user?.is_admin && <GoogleVerificationCard toast={toast} />}
      {user?.is_admin && <VerificationAICard settings={settings} setSetting={setSetting} />}
      <RefreshSettingsCard
        settings={settings}
        setSetting={setSetting}
        toast={toast}
        accounts={accounts}
        isAdmin={Boolean(user?.is_admin)}
      />
      <SystemStatusCard toast={toast} />
    </>
  );
};
