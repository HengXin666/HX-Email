import { Button } from "@hx/ui/ui/button";
import { Spin } from "@hx/ui/ui/spin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import {
  IconCheck,
  IconDatabase,
  IconMail,
  IconSettings,
  IconShield,
  IconUser,
  IconZap,
} from "../components/icons";
import { Topbar } from "../components/layout";
import { AutomationSettingsTab } from "../features/settings/automation/AutomationSettingsTab";
import { ApiSecuritySettingsTab } from "../features/settings/tabs/ApiSecuritySettingsTab";
import { BasicSettingsTab } from "../features/settings/tabs/BasicSettingsTab";
import { SyncSettingsTab } from "../features/settings/tabs/SyncSettingsTab";
import { TempMailSettingsTab } from "../features/settings/tabs/TempMailSettingsTab";
import { UserManagementSettingsTab } from "../features/settings/tabs/UserManagementSettingsTab";
import type { SettingsTabProps, Toast } from "../features/settings/types";
import { useApp } from "../store/AppContext";

const BASIC_TAB = { key: "basic", label: "基础", icon: IconSettings, component: BasicSettingsTab };

const ADMIN_TABS = [
  { key: "tempmail", label: "临时邮箱", icon: IconMail, component: TempMailSettingsTab },
  { key: "apisecurity", label: "API 安全", icon: IconShield, component: ApiSecuritySettingsTab },
  { key: "automation", label: "自动化", icon: IconZap, component: AutomationSettingsTab },
  { key: "sync", label: "主从同步", icon: IconDatabase, component: SyncSettingsTab },
  { key: "users", label: "用户管理", icon: IconUser, component: UserManagementSettingsTab },
] as const;

export const Settings: React.FC = () => {
  const { user, accounts } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(Boolean(user?.is_admin));
  const [isSaving, setIsSaving] = useState(false);

  const tabs = user?.is_admin ? [BASIC_TAB, ...ADMIN_TABS] : [BASIC_TAB];
  // 当前 tab 放在 ?tab=, 无效或无权限时回到基础
  const requestedTab: string = searchParams.get("tab") ?? BASIC_TAB.key;
  const activeTab: string = tabs.some((tab) => tab.key === requestedTab)
    ? requestedTab
    : BASIC_TAB.key;

  useEffect(() => {
    if (!user?.is_admin) {
      setIsLoading(false);
      return;
    }
    api
      .getSettings()
      .then(setSettings)
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "设置加载失败"),
      )
      .finally(() => setIsLoading(false));
  }, [user?.is_admin]);

  const setSetting = useCallback((key: string, value: string): void => {
    setSettings((current) => ({ ...current, [key]: value }));
  }, []);

  // 稳定引用: 子 tab 把 toast 放进 effect 依赖, 每次渲染换新会重复拉取
  const notify: Toast = useCallback((message, type = "info") => toast[type](message), []);

  const handleTabChange = (tab: string): void => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (tab === BASIC_TAB.key) next.delete("tab");
        else next.set("tab", tab);
        return next;
      },
      { preventScrollReset: true },
    );
  };

  const handleSave = async (): Promise<void> => {
    setIsSaving(true);
    try {
      const savedSettings = await api.updateSettings(settings);
      setSettings(savedSettings);
      toast.success("设置已保存");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "设置保存失败");
    } finally {
      setIsSaving(false);
    }
  };

  const tabProps: SettingsTabProps = { settings, setSetting, toast: notify, user, accounts };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="系统设置"
        subtitle="配置邮箱服务、通知与自动化"
        actions={
          user?.is_admin ? (
            <Button onClick={handleSave} disabled={isLoading || isSaving}>
              {isSaving ? <Spin size="sm" /> : <IconCheck size={14} />}
              保存设置
            </Button>
          ) : undefined
        }
      />

      <div className="flex-1 overflow-auto">
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="mx-auto max-w-3xl gap-5 p-4 sm:p-6"
        >
          <div className="-mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
            <TabsList variant="line" aria-label="设置分类">
              {tabs.map((tab) => (
                <TabsTrigger key={tab.key} value={tab.key} className="px-3">
                  <tab.icon size={13} />
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-20">
              <Spin label="加载中..." />
            </div>
          ) : (
            tabs.map(({ key, component: TabComponent }) => (
              <TabsContent key={key} value={key} className="flex flex-col gap-5">
                <TabComponent {...tabProps} />
              </TabsContent>
            ))
          )}
        </Tabs>
      </div>
    </div>
  );
};
