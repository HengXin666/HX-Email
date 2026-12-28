import { useEffect, useState } from "react";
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

/** /accounts: 分组栏 | 邮箱列表 | 详情 */
export function Accounts(): React.JSX.Element {
  const { emails, refreshAccounts, refreshEmails } = useApp();
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<UsableEmail | null>(null);
  const [showTemp, setShowTemp] = useState(false);
  const [bulkGroupOpen, setBulkGroupOpen] = useState(false);
  const bulk = useBulkSelection();
  const refresh = useAccountsRefresh(bulk.clear);

  // 页面可见时轮询分组 token 索引, 兜底外部变化
  useGroupTokenStatusPolling(20000);

  useEffect(() => {
    if (selectedEmail && !emails.some((e: UsableEmail) => e.id === selectedEmail.id))
      setSelectedEmail(null);
  }, [emails, selectedEmail]);

  const refreshAll = (): void => {
    refreshAccounts();
    refreshEmails();
  };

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
        <GroupSidebar
          className="w-44 shrink-0 border-r"
          selectedGroupId={selectedGroupId}
          onSelect={(id: number | null) => {
            setSelectedGroupId(id);
            setSelectedEmail(null);
          }}
          showTemp={showTemp}
        />
        <EmailList
          className="w-80 shrink-0 border-r"
          groupId={selectedGroupId}
          selectedEmailId={selectedEmail?.id ?? null}
          onSelect={setSelectedEmail}
          selectedEmailIds={bulk.selectedIds}
          onToggleEmailSelect={bulk.toggle}
          onRefreshAccount={refreshAll}
          onPoolChanged={bulk.refreshPoolIds}
          showTemp={showTemp}
          onToggleShowTemp={() => setShowTemp((v: boolean) => !v)}
        />
        <EmailDetail className="flex-1" email={selectedEmail} />
      </div>
    </div>
  );
}
