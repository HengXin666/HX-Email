import { Card, CardContent } from "@hx/ui/ui/card";
import { Field } from "@hx/ui/ui/field";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import type React from "react";
import { useMemo } from "react";
import { IconActivity, IconCode, IconKey, IconLink } from "../components/icons";
import { useApp } from "../store/AppContext";
import { ToolPage } from "./tools/shared/ToolPage";
import { useQueryState } from "./tools/shared/useQueryState";
import { AccountStatsTab } from "./tools/token-tool/account-stats/AccountStatsTab";
import { GoogleTokenApiGuide, GoogleTokenGuide } from "./tools/token-tool/GoogleDocs";
import { GoogleTokenWorkspace } from "./tools/token-tool/GoogleTokenWorkspace";
import { MicrosoftCallbackCard } from "./tools/token-tool/MicrosoftCallbackCard";
import { MicrosoftConfigCard } from "./tools/token-tool/MicrosoftConfigCard";
import { MicrosoftApiGuide, MicrosoftGuide } from "./tools/token-tool/MicrosoftDocs";
import {
  rememberProvider,
  rememberTab,
  resolveProvider,
  resolveTab,
  type TokenProvider,
  type TokenToolTab,
} from "./tools/token-tool/tokenModel";
import { useMicrosoftToken } from "./tools/token-tool/useMicrosoftToken";

const TABS: Array<{
  id: TokenToolTab;
  label: string;
  description: string;
  icon: React.FC<{ size?: number }>;
}> = [
  { id: "guide", label: "说明", description: "使用流程与注意事项", icon: IconKey },
  {
    id: "page-token",
    label: "页面 Token",
    description: "通过页面生成和保存 token",
    icon: IconLink,
  },
  {
    id: "api-doc",
    label: "API 说明",
    description: "通过 API 换取 token 并添加账号",
    icon: IconCode,
  },
  {
    id: "account-stats",
    label: "账号统计",
    description: "凭证状态、存活分布与刷新巡检",
    icon: IconActivity,
  },
];

/**
 * Token 工具: 页签 ?tab=, 服务商 ?provider=; 无参数时回到上次停留
 */
export const TokenTool: React.FC = () => {
  const { refreshAccounts, refreshEmails } = useApp();
  const query = useQueryState();
  const activeTab = resolveTab(query.get("tab"));
  const provider = resolveProvider(query.get("provider"));
  const ms = useMicrosoftToken(() => Promise.all([refreshAccounts(), refreshEmails()]));
  const outlookAccounts = useMemo(
    () => ms.accounts.filter((account) => account.provider === "outlook"),
    [ms.accounts],
  );
  const gmailAccounts = useMemo(
    () => ms.accounts.filter((account) => account.provider === "gmail"),
    [ms.accounts],
  );

  const handleTabChange = (value: string): void => {
    const tab = resolveTab(value);
    rememberTab(tab);
    query.update({ tab });
  };
  const handleProviderChange = (next: TokenProvider): void => {
    rememberProvider(next);
    ms.resetFlow();
    query.update({ provider: next });
  };
  const handleGoogleChanged = async (): Promise<void> => {
    await Promise.all([refreshAccounts(), refreshEmails(), ms.reload()]);
  };
  const isGoogle = provider === "google";

  return (
    <ToolPage
      title="Token 工具"
      subtitle={isGoogle ? "Google OAuth 一键授权与持久化" : "Microsoft Token 获取与写入"}
    >
      <div className="mx-auto max-w-5xl space-y-5">
        <Card>
          <CardContent>
            <Field label="OAuth 服务商">
              <OptionSelect
                value={provider}
                onValueChange={handleProviderChange}
                options={[
                  { value: "microsoft", label: "Microsoft Outlook" },
                  { value: "google", label: "Google Gmail" },
                ]}
              />
            </Field>
          </CardContent>
        </Card>

        <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-4">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 group-data-[orientation=horizontal]/tabs:h-auto">
            {TABS.map(({ id, label, icon: Icon, description }) => (
              <TabsTrigger key={id} value={id} title={description} className="py-1.5">
                <Icon size={14} />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <p className="text-xs text-muted-foreground">
            {TABS.find((tab) => tab.id === activeTab)?.description}
          </p>

          <TabsContent value="guide">
            {isGoogle ? <GoogleTokenGuide /> : <MicrosoftGuide />}
          </TabsContent>
          <TabsContent value="page-token">
            {isGoogle ? (
              <GoogleTokenWorkspace accounts={gmailAccounts} onChanged={handleGoogleChanged} />
            ) : (
              <div className="space-y-5">
                <MicrosoftConfigCard
                  config={ms.config}
                  onConfigChange={ms.setConfig}
                  prepared={ms.prepared}
                  busy={ms.busy}
                  onReload={() => void ms.reload()}
                  onSave={() => void ms.saveConfig()}
                  onPrepare={() => void ms.prepare()}
                />
                <MicrosoftCallbackCard
                  callbackUrl={ms.callbackUrl}
                  onCallbackUrlChange={ms.setCallbackUrl}
                  target={ms.target}
                  onTargetChange={ms.setTarget}
                  tokens={ms.tokens}
                  outlookAccounts={outlookAccounts}
                  busy={ms.busy}
                  onExchange={() => void ms.exchange()}
                  onSave={() => void ms.saveToken()}
                />
              </div>
            )}
          </TabsContent>
          <TabsContent value="api-doc">
            {isGoogle ? <GoogleTokenApiGuide /> : <MicrosoftApiGuide />}
          </TabsContent>
          <TabsContent value="account-stats">
            <AccountStatsTab provider={provider} />
          </TabsContent>
        </Tabs>
      </div>
    </ToolPage>
  );
};
