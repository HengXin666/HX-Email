import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import type React from "react";
import { useMemo, useState } from "react";
import { OptionSelect } from "../../../components/OptionSelect";
import type { TokenToolAccount } from "../../../types";
import { GoogleOAuthControls } from "../../impl/GoogleOAuthControls";
import { GoogleOAuthCreatePath } from "../../impl/GoogleOAuthCreatePath";

interface GoogleTokenWorkspaceProps {
  accounts: TokenToolAccount[];
  onChanged: () => void | Promise<void>;
}

export const GoogleTokenWorkspace: React.FC<GoogleTokenWorkspaceProps> = ({
  accounts,
  onChanged,
}) => {
  const [mode, setMode] = useState<"existing" | "create">(
    accounts.length > 0 ? "existing" : "create",
  );
  const [accountId, setAccountId] = useState(accounts[0] ? String(accounts[0].id) : "");
  const selected = useMemo(
    () => accounts.find((account) => String(account.id) === accountId),
    [accountId, accounts],
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Google OAuth 一键授权</CardTitle>
          <CardDescription>
            授权成功后，Refresh Token 会直接加密写入 Gmail 账号，不需要手动复制 Token。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <OptionSelect
            label="账号操作"
            value={mode}
            onChange={(value) => setMode(value as "existing" | "create")}
            options={[
              { value: "existing", label: "授权已有 Gmail 账号", disabled: accounts.length === 0 },
              { value: "create", label: "新建 Gmail 账号并授权" },
            ]}
          />
          {mode === "existing" ? (
            <OptionSelect
              label="Gmail 账号"
              value={accountId}
              onChange={setAccountId}
              options={accounts.map((account) => ({ value: account.id, label: account.email }))}
            />
          ) : (
            <GoogleOAuthCreatePath onChanged={onChanged} />
          )}
        </CardContent>
      </Card>

      {mode === "existing" && selected && (
        <GoogleOAuthControls
          accountId={selected.id}
          email={selected.email}
          onAuthorized={onChanged}
        />
      )}
    </div>
  );
};
