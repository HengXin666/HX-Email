import { Button } from "@hx/ui/ui/button";
import { useCallback, useMemo, useState } from "react";
import { IconChevronLeft, IconFolder } from "../components/icons";
import { Topbar } from "../components/layout";
import { useGroupTokenStatusPolling } from "../hooks/useGroupTokenStatusPolling";
import { useApp } from "../store/AppContext";
import type { UsableEmail } from "../types";
import { AccountsToolbar } from "./accounts/AccountsToolbar";
import { BulkGroupDialog } from "./accounts/bulk/BulkGroupDialog";
import { useBulkSelection } from "./accounts/bulk/useBulkSelection";
import { UNGROUPED_GROUP_ID } from "./accounts/constants";
import { EmailDetail } from "./accounts/detail/EmailDetail";
import { EmailList } from "./accounts/list/EmailList";
import { RefreshConfirmDialog } from "./accounts/refresh/RefreshConfirmDialog";
import { RefreshProgress } from "./accounts/refresh/RefreshProgress";
import { useAccountsRefresh } from "./accounts/refresh/useAccountsRefresh";
import { GroupSidebar } from "./accounts/sidebar/GroupSidebar";

/** 窄屏 (< lg) 单栏时当前显示哪一栏 */
type MobilePane = "groups" | "list" | "detail";

function paneClass(active: boolean, desktop: string): string {
  return `${active ? "flex" : "hidden"} min-h-0 w-full min-w-0 lg:flex ${desktop}`;
}

function PaneButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="shrink-0 lg:hidden"
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {icon}
    </Button>
  );
}

/**
 * /accounts: 分组栏 | 邮箱列表 | 详情
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function Accounts(): React.JSX.Element {
  const { emails, refreshAccounts, refreshEmails } = useApp();
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  // 只存 id, 详情读 context 里的最新行, 设置里改的名称/分组/状态即时反映
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(null);
  const [pane, setPane] = useState<MobilePane>("list");
  const [showTemp, setShowTemp] = useState(false);
  const [bulkGroupOpen, setBulkGroupOpen] = useState(false);
  const bulk = useBulkSelection();
  const refresh = useAccountsRefresh(bulk.clear);
  const selectedEmail: UsableEmail | null = useMemo(
    () => emails.find((e: UsableEmail) => e.id === selectedEmailId) ?? null,
    [emails, selectedEmailId],
  );

  // 选中的邮箱被删掉时窄屏退回列表
  const shownPane: MobilePane = pane === "detail" && !selectedEmail ? "list" : pane;

  // 页面可见时轮询分组 token 索引, 兜底外部变化
  useGroupTokenStatusPolling(20000);

  // 稳定引用: 列表卡片是 memo 的
  const refreshAll = useCallback((): void => {
    refreshAccounts();
    refreshEmails();
  }, [refreshAccounts, refreshEmails]);
  const selectEmail = useCallback((e: UsableEmail): void => {
    setSelectedEmailId(e.id);
    setPane("detail");
  }, []);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="可用邮箱"
        subtitle="按分组管理可用邮箱、验证码读取、平台绑定和邮箱池操作"
        actions={
          <AccountsToolbar
            refreshRunning={refresh.running}
            bulkLoading={bulk.bulkLoading}
            selectedCount={bulk.selectedIds.size}
            selectedAccountCount={bulk.selectedAccountIds.length}
            onRefreshAll={() => void refresh.openConfirm("all")}
            onRefreshFailed={() => void refresh.openConfirm("failed")}
            onBulkGroup={() => setBulkGroupOpen(true)}
            onBulkPool={() => void bulk.addToPool()}
            onRefreshSelected={() => void refresh.refreshSelected(bulk.selectedAccountIds)}
          />
        }
      />
      <RefreshProgress
        progress={refresh.progress}
        running={refresh.running}
        onClose={refresh.close}
      />
      <RefreshConfirmDialog
        mode={refresh.confirmMode}
        accounts={refresh.preview}
        loading={refresh.previewLoading}
        onConfirm={() => void refresh.confirm()}
        onCancel={refresh.cancelConfirm}
      />
      <BulkGroupDialog
        open={bulkGroupOpen}
        count={bulk.selectedIds.size}
        initialGroupId={
          selectedGroupId === UNGROUPED_GROUP_ID || selectedGroupId == null ? "" : selectedGroupId
        }
        loading={bulk.bulkLoading}
        onClose={() => setBulkGroupOpen(false)}
        onConfirm={(groupId: number | null) =>
          void bulk.moveToGroup(groupId).then((ok: boolean) => ok && setBulkGroupOpen(false))
        }
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className={paneClass(shownPane === "groups", "lg:w-44 lg:shrink-0 lg:border-r")}>
          <GroupSidebar
            className="min-w-0 flex-1"
            selectedGroupId={selectedGroupId}
            onSelect={(id: number | null) => {
              setSelectedGroupId(id);
              setSelectedEmailId(null);
              setPane("list");
            }}
            showTemp={showTemp}
            headerLeading={
              <PaneButton
                label="返回邮箱列表"
                icon={<IconChevronLeft size={16} />}
                onClick={() => setPane("list")}
              />
            }
          />
        </div>
        <div className={paneClass(shownPane === "list", "lg:w-80 lg:shrink-0 lg:border-r")}>
          <EmailList
            className="min-w-0 flex-1"
            groupId={selectedGroupId}
            selectedEmailId={selectedEmailId}
            onSelect={(e: UsableEmail) => {
              setSelectedEmailId(e.id);
              setPane("detail");
            }}
            selectedEmailIds={bulk.selectedIds}
            onToggleEmailSelect={bulk.toggle}
            onRefreshAccount={refreshAll}
            onPoolChanged={bulk.refreshPoolIds}
            showTemp={showTemp}
            onToggleShowTemp={() => setShowTemp((v: boolean) => !v)}
            headerLeading={
              <PaneButton
                label="选择分组"
                icon={<IconFolder size={15} />}
                onClick={() => setPane("groups")}
              />
            }
          />
        </div>
        <div className={paneClass(shownPane === "detail", "lg:flex-1")}>
          <EmailDetail
            className="min-w-0 flex-1"
            email={selectedEmail}
            headerLeading={
              <PaneButton
                label="返回邮箱列表"
                icon={<IconChevronLeft size={16} />}
                onClick={() => setPane("list")}
              />
            }
          />
        </div>
      </div>
    </div>
  );
}
