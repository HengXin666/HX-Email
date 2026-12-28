import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Spin } from "@hx/ui/ui/spin";
import { CircleCheck, CircleMinus } from "lucide-react";
import type React from "react";
import {
  IconClock,
  IconCode,
  IconRefresh,
  IconSettings,
  IconTrash,
} from "../../../components/icons";
import type { UsableEmail } from "../../../types";
import { formatDateTimeFull, formatRelativeTime } from "../../../utils/time";
import type { useEmailStatusActions } from "./useEmailStatusActions";
import { useVerificationCode } from "./useVerificationCode";

interface IconActionProps {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

function IconAction({
  title,
  onClick,
  disabled,
  className,
  children,
}: IconActionProps): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`relative z-10 text-muted-foreground ${className ?? "hover:text-brand"}`}
    >
      {children}
    </Button>
  );
}

interface EmailCardFooterProps {
  email: UsableEmail;
  lastSyncAt: string | null;
  canRefresh: boolean;
  actions: ReturnType<typeof useEmailStatusActions>;
  onSettings: () => void;
}

export function EmailCardFooter({
  email,
  lastSyncAt,
  canRefresh,
  actions,
  onSettings,
}: EmailCardFooterProps): React.JSX.Element {
  const { loadingCode, getCode } = useVerificationCode(email);
  const created: string = email.created_at ? formatDateTimeFull(email.created_at) : "未记录";
  const isInactive: boolean = email.status === "inactive";
  const { actionMode, setActionMode } = actions;
  const closeOn = (open: boolean): void => {
    if (!open) setActionMode(null);
  };

  return (
    <div className="mt-3 flex items-center justify-between border-t pt-2">
      <div className="min-w-0 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1 truncate" title={`添加时间：${created}`}>
          <IconClock size={10} /> 添加于 {created}
        </span>
        <span className="block truncate pl-3.5 text-[10px]">
          刷新 {lastSyncAt ? formatRelativeTime(lastSyncAt) : "—"}
        </span>
      </div>
      <div className="flex items-center gap-0.5">
        <IconAction
          title={loadingCode ? "正在等待新邮件..." : "获取验证码"}
          onClick={() => void getCode()}
          disabled={loadingCode}
        >
          {loadingCode ? <Spin size="sm" /> : <IconCode size={13} />}
        </IconAction>
        {canRefresh && (
          <IconAction
            title="刷新 Token"
            onClick={() => void actions.refreshToken()}
            disabled={actions.refreshing}
          >
            {actions.refreshing ? <Spin size="sm" /> : <IconRefresh size={13} />}
          </IconAction>
        )}
        <IconAction title="设置" onClick={onSettings} className="hover:text-foreground">
          <IconSettings size={13} />
        </IconAction>
        {isInactive ? (
          <IconAction
            title="启用 — 恢复为活跃状态"
            onClick={() => setActionMode("activate")}
            className="hover:text-success"
          >
            <CircleCheck size={14} />
          </IconAction>
        ) : (
          <>
            <IconAction
              title="停用 — 保留数据，可重新启用"
              onClick={() => setActionMode("deactivate")}
              className="hover:text-warning"
            >
              <CircleMinus size={14} />
            </IconAction>
            <IconAction
              title="删除 — 彻底清除所有关联数据，不可恢复"
              onClick={() => setActionMode("delete")}
              className="hover:text-destructive"
            >
              <IconTrash size={13} />
            </IconAction>
          </>
        )}
      </div>

      <ConfirmDialog
        open={actionMode === "activate"}
        title="启用邮箱"
        description={`确定启用邮箱「${email.address}」吗？将恢复为活跃状态。`}
        confirmLabel="启用"
        onConfirm={actions.activate}
        onOpenChange={closeOn}
      />
      <ConfirmDialog
        open={actionMode === "deactivate"}
        title="停用邮箱"
        description={`确定停用邮箱「${email.address}」吗？\n\n数据将保留在数据库中，可随时重新启用。关联别名、绑定等不会丢失。`}
        confirmLabel="停用"
        onConfirm={actions.deactivate}
        onOpenChange={closeOn}
      />
      <ConfirmDialog
        open={actionMode === "delete"}
        title="彻底删除邮箱"
        tone="destructive"
        description={`确定要彻底删除「${email.address}」吗？\n\n警告：此操作不可撤销！将强制删除以下所有关联数据：\n邮箱账户及所有别名\n平台绑定记录\n邮箱池条目\n验证码读取记录\n刷新日志\n标签关联`}
        confirmLabel="彻底删除"
        onConfirm={actions.remove}
        onOpenChange={closeOn}
      />
    </div>
  );
}
