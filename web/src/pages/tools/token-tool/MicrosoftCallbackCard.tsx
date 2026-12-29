import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import type React from "react";
import { toast } from "sonner";
import type { TokenExchangeResult, TokenToolAccount } from "../../../types";

export interface SaveTokenTarget {
  mode: "update" | "create";
  accountId: string;
  email: string;
}

interface MicrosoftCallbackCardProps {
  callbackUrl: string;
  onCallbackUrlChange: (value: string) => void;
  target: SaveTokenTarget;
  onTargetChange: (next: SaveTokenTarget) => void;
  tokens: TokenExchangeResult | null;
  outlookAccounts: TokenToolAccount[];
  busy: string | null;
  onExchange: () => void;
  onSave: () => void;
}

export const MicrosoftCallbackCard: React.FC<MicrosoftCallbackCardProps> = ({
  callbackUrl,
  onCallbackUrlChange,
  target,
  onTargetChange,
  tokens,
  outlookAccounts,
  busy,
  onExchange,
  onSave,
}) => {
  const { mode, accountId, email } = target;
  const patch = (next: Partial<SaveTokenTarget>): void => onTargetChange({ ...target, ...next });
  const missingTarget = mode === "update" ? !accountId : !email;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">回调与保存</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field label="回调 URL">
          <Textarea
            value={callbackUrl}
            onChange={(e) => onCallbackUrlChange(e.target.value)}
            className="min-h-24 font-mono"
            placeholder="粘贴 /token-tool/callback?code=...&state=... 的完整回调 URL"
          />
        </Field>
        <Button disabled={busy === "exchange"} variant="outline" onClick={onExchange}>
          {busy === "exchange" && <Spin size="sm" />}
          换取 refresh_token
        </Button>

        {tokens && (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <CopyField
              label="Refresh Token"
              value={tokens.refresh_token}
              showLabel
              onCopy={() => toast.success("Refresh Token已复制")}
            />
            <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[180px_1fr_auto]">
              <Field label="写入方式">
                <OptionSelect
                  value={mode}
                  onValueChange={(v) => patch({ mode: v })}
                  options={[
                    { value: "update", label: "更新已有账号" },
                    { value: "create", label: "新建 Outlook 账号" },
                  ]}
                />
              </Field>
              {mode === "update" ? (
                <Field label="Outlook 账号">
                  <OptionSelect
                    value={accountId}
                    onValueChange={(v) => patch({ accountId: v })}
                    options={[
                      { value: "", label: "选择账号" },
                      ...outlookAccounts.map((account) => ({
                        value: String(account.id),
                        label: account.email,
                      })),
                    ]}
                  />
                </Field>
              ) : (
                <Field label="邮箱地址">
                  <Input value={email} onChange={(e) => patch({ email: e.target.value })} />
                </Field>
              )}
              <Button onClick={onSave} disabled={missingTarget || busy === "save"}>
                {busy === "save" && <Spin size="sm" />}
                保存 refresh_token
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
