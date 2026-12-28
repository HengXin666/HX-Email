import { type ColumnDef, DataTable } from "@hx/ui/data";
import { Avatar, AvatarFallback } from "@hx/ui/ui/avatar";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../../api/client";
import { IconRefresh, IconUser } from "../../../components/icons";
import { SettingsSection, ToggleRow } from "../SettingsControls";
import type { SettingsTabProps } from "../types";
import { InstanceBackupCard } from "./InstanceBackupCard";

interface AdminUserSummary {
  id: number;
  username: string;
  is_admin: boolean;
  email_account_count: number;
  usable_email_count: number;
}

const USER_COLUMNS: ColumnDef<AdminUserSummary>[] = [
  {
    accessorKey: "id",
    header: "ID",
    meta: { width: 70 },
    cell: ({ row }) => (
      <span className="text-xs tabular-nums text-muted-foreground">#{row.original.id}</span>
    ),
  },
  {
    accessorKey: "username",
    header: "用户名",
    cell: ({ row }) => (
      <span className="flex min-w-0 items-center gap-2">
        <Avatar size="sm">
          <AvatarFallback>{row.original.username.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className="truncate">{row.original.username}</span>
      </span>
    ),
  },
  {
    accessorKey: "is_admin",
    header: "角色",
    meta: { align: "center" },
    cell: ({ row }) => (
      <Badge variant={row.original.is_admin ? "secondary" : "outline"}>
        {row.original.is_admin ? "管理员" : "普通用户"}
      </Badge>
    ),
  },
  {
    accessorKey: "email_account_count",
    header: "邮箱账号",
    meta: { align: "right" },
  },
  {
    accessorKey: "usable_email_count",
    header: "可用邮箱",
    meta: { align: "right" },
  },
];

export const UserManagementSettingsTab: React.FC<SettingsTabProps> = ({ toast, user }) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [isRegistrationEnabled, setIsRegistrationEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingRegistration, setIsSavingRegistration] = useState(false);

  const loadUsers = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const [registration, userRows] = await Promise.all([
        api.getRegistrationSetting(),
        api.listAdminUsers(),
      ]);
      setIsRegistrationEnabled(registration.registration_enabled);
      setUsers(userRows);
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "加载用户管理数据失败", "error");
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (user?.is_admin) void loadUsers();
  }, [loadUsers, user?.is_admin]);

  const handleRegistrationChange = async (isEnabled: boolean): Promise<void> => {
    setIsSavingRegistration(true);
    try {
      const result = await api.updateRegistrationSetting(isEnabled);
      setIsRegistrationEnabled(result.registration_enabled);
      toast(result.registration_enabled ? "已开启系统注册" : "已关闭系统注册", "success");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "更新注册开关失败", "error");
    } finally {
      setIsSavingRegistration(false);
    }
  };

  if (!user?.is_admin) return null;

  return (
    <>
      <SettingsSection title="系统注册" icon={<IconUser size={14} />}>
        <ToggleRow
          label="允许新用户注册"
          description="关闭后仅已有用户可以登录"
          enabled={isRegistrationEnabled}
          onChange={(value) => void handleRegistrationChange(value)}
          disabled={isLoading || isSavingRegistration}
        />
      </SettingsSection>

      <InstanceBackupCard toast={toast} />

      <SettingsSection
        title="注册用户"
        description="账号和邮箱资源概览"
        contentClassName=""
        action={
          <Button disabled={isLoading} variant="outline" size="sm" onClick={() => void loadUsers()}>
            {isLoading ? <Spin size="sm" /> : <IconRefresh size={13} />}
            刷新
          </Button>
        }
      >
        <DataTable
          data={users}
          columns={USER_COLUMNS}
          getRowId={(row) => String(row.id)}
          loading={isLoading}
          empty="暂无用户"
          density="compact"
          aria-label="注册用户"
        />
      </SettingsSection>
    </>
  );
};
