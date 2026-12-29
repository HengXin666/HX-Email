import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Textarea } from "@hx/ui/ui/textarea";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { IconCheck } from "../../../components/icons";
import type { UsableEmail } from "../../../types";
import { GoogleOAuthControls } from "../../impl/GoogleOAuthControls";
import type { EmailSettingsState } from "./useEmailSettings";

const STATUS_OPTIONS = [
  { value: "active", label: "正常" },
  { value: "inactive", label: "停用" },
];

function SavedHint({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-success">
      <IconCheck size={11} /> {children}
    </span>
  );
}

export function SettingsCredentialsTab({
  state,
  email,
}: {
  state: EmailSettingsState;
  email: UsableEmail;
}): React.JSX.Element {
  const [showPwd, setShowPwd] = useState(false);
  const { form, patch, account } = state;
  if (!email.email_account_id) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        该邮箱没有关联的账户，无法管理凭证
      </div>
    );
  }
  const isOutlook: boolean = account?.provider === "outlook";
  const isGmail: boolean = account?.provider === "gmail";
  const hasRefreshToken: boolean = !!(account?.has_refresh_token || account?.refresh_token);

  return (
    <div className="space-y-4">
      {isGmail && (
        <GoogleOAuthControls
          accountId={email.email_account_id}
          email={email.address}
          onAuthorized={state.onGoogleAuthorized}
        />
      )}
      <Field label="状态">
        <OptionSelect
          value={form.status}
          onValueChange={(status) => patch({ status })}
          options={STATUS_OPTIONS}
        />
      </Field>
      <fieldset className="space-y-3 border-t pt-4">
        <legend className="sr-only">凭证信息</legend>
        <div className="text-xs font-semibold text-muted-foreground">凭证信息</div>
        <Field
          label={isOutlook ? "密码" : "IMAP 授权码 / 应用密码"}
          description={
            isGmail &&
            "Gmail 应用专用密码为 16 位（如 abcd efgh ijkl mnop），粘贴时可带空格，无需手动去空格；它不会像 OAuth Token 一样过期。"
          }
        >
          <Input
            type={showPwd ? "text" : "password"}
            value={form.password}
            onChange={(e) => patch({ password: e.target.value })}
            placeholder={isOutlook ? "Outlook 密码" : "IMAP 授权码或应用密码"}
            className="font-mono"
            trailing={
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setShowPwd((v: boolean) => !v)}
                title={showPwd ? "隐藏密码" : "显示密码"}
                aria-label={showPwd ? "隐藏密码" : "显示密码"}
              >
                {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </Button>
            }
          />
        </Field>
        {isOutlook && (
          <>
            <Field label="Client ID">
              <Input
                value={form.clientId}
                onChange={(e) => patch({ clientId: e.target.value })}
                placeholder="OAuth Client ID"
              />
            </Field>
            <Field
              label="Refresh Token（不填写则不更新）"
              description={
                hasRefreshToken && <SavedHint>Refresh Token 已安全保存，页面不会回显</SavedHint>
              }
            >
              <Textarea
                value={form.refreshToken}
                onChange={(e) => patch({ refreshToken: e.target.value })}
                placeholder="OAuth Refresh Token"
                rows={3}
                className="font-mono"
              />
            </Field>
          </>
        )}
      </fieldset>
    </div>
  );
}
