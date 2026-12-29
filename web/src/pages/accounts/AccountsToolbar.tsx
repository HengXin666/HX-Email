import { Button } from "@hx/ui/ui/button";
import type React from "react";
import { IconAlertTriangle, IconFolderPlus, IconRefresh, IconTag } from "../../components/icons";

interface ToolbarButtonProps {
  label: string;
  icon: React.ReactNode;
  title?: string;
  variant?: "outline" | "default";
  disabled?: boolean;
  onClick: () => void;
}

function ToolbarButton({
  label,
  icon,
  title,
  variant = "outline",
  disabled,
  onClick,
}: ToolbarButtonProps): React.JSX.Element {
  return (
    <Button
      variant={variant}
      size="sm"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}

interface AccountsToolbarProps {
  refreshRunning: boolean;
  bulkLoading: boolean;
  selectedCount: number;
  selectedAccountCount: number;
  onRefreshAll: () => void;
  onRefreshFailed: () => void;
  onBulkGroup: () => void;
  onBulkPool: () => void;
  onRefreshSelected: () => void;
}

/**
 * 顶栏操作; 窄屏只显示图标
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function AccountsToolbar(props: AccountsToolbarProps): React.JSX.Element {
  const { selectedCount, selectedAccountCount } = props;
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <ToolbarButton
        label="刷新全部"
        icon={<IconRefresh size={14} />}
        title="查看并确认刷新全部活跃账户的 Token"
        onClick={props.onRefreshAll}
        disabled={props.refreshRunning}
      />
      <ToolbarButton
        label="刷新失败"
        icon={<IconAlertTriangle size={14} />}
        title="查看并确认刷新上次失败的账户"
        onClick={props.onRefreshFailed}
        disabled={props.refreshRunning}
      />
      {selectedCount > 0 && (
        <>
          <ToolbarButton
            label={`分组选中 (${selectedCount})`}
            icon={<IconTag size={14} />}
            onClick={props.onBulkGroup}
            disabled={props.bulkLoading}
          />
          <ToolbarButton
            label={`加入邮箱池 (${selectedCount})`}
            icon={<IconFolderPlus size={14} />}
            onClick={props.onBulkPool}
            disabled={props.bulkLoading}
          />
          {selectedAccountCount > 0 && (
            <ToolbarButton
              label={`刷新选中源 (${selectedAccountCount})`}
              icon={<IconRefresh size={14} />}
              variant="default"
              onClick={props.onRefreshSelected}
              disabled={props.refreshRunning}
            />
          )}
        </>
      )}
    </div>
  );
}
