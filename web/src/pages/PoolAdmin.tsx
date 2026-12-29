import { DataTable } from "@hx/ui/data";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Input } from "@hx/ui/ui/input";
import { PaginationBar } from "@hx/ui/ui/pagination";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconFilter, IconSearch } from "../components/icons";
import type { PoolAdminAccount } from "../types";
import { poolColumns } from "./tools/pool-admin/poolColumns";
import {
  DANGER_ACTIONS,
  getActionLabel,
  getActionTargetId,
  POOL_STATUS_OPTIONS,
  PROVIDER_OPTIONS,
} from "./tools/pool-admin/poolModel";
import { FilterSelect } from "./tools/shared/FilterSelect";
import { RefreshButton } from "./tools/shared/RefreshButton";
import { ToolPage } from "./tools/shared/ToolPage";
import { readPage, useDebouncedQueryParam, useQueryState } from "./tools/shared/useQueryState";
import { useRequestGuard } from "./tools/shared/useRequestGuard";

const PAGE_SIZE = 20;

interface PendingAction {
  account: PoolAdminAccount;
  action: string;
}

export const PoolAdmin: React.FC = () => {
  const query = useQueryState();
  const poolStatus = query.get("status");
  const provider = query.get("provider");
  const groupId = query.get("group");
  const search = query.get("q");
  const page = readPage(query.get("page"));
  const [groupDraft, setGroupDraft] = useDebouncedQueryParam(query, "group");
  const [searchDraft, setSearchDraft] = useDebouncedQueryParam(query, "q");

  const [accounts, setAccounts] = useState<PoolAdminAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const beginRequest = useRequestGuard();

  const loadAccounts = useCallback(async () => {
    const isCurrent = beginRequest();
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, page_size: PAGE_SIZE };
      if (poolStatus) params.pool_status = poolStatus;
      if (provider) params.provider = provider;
      if (groupId) params.group_id = groupId;
      if (search) params.search = search;
      const res = await api.listPoolAdminAccounts(params);
      if (!isCurrent()) return;
      setAccounts(res.accounts);
      setTotal(res.pagination?.total_count ?? 0);
    } catch (err: unknown) {
      if (isCurrent()) toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginRequest, page, poolStatus, provider, groupId, search]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const runAction = useCallback(
    async (account: PoolAdminAccount, action: string): Promise<void> => {
      const targetId = getActionTargetId(account, action);
      if (targetId === null) {
        toast.error("该邮箱没有对应的号池条目，不能执行此操作");
        return;
      }
      setBusyId(account.id);
      try {
        const res = await api.executePoolAction(targetId, action);
        toast.success(res.message || `${getActionLabel(account, action)} 成功`);
        await loadAccounts();
      } catch (err: unknown) {
        toast.error((err as { message?: string }).message || "操作失败");
      } finally {
        setBusyId(null);
      }
    },
    [loadAccounts],
  );

  const columns = useMemo(
    () =>
      poolColumns({
        offset: (page - 1) * PAGE_SIZE,
        busyId,
        onAction: (account, action) => {
          if (DANGER_ACTIONS.has(action)) setPending({ account, action });
          else void runAction(account, action);
        },
      }),
    [page, busyId, runAction],
  );

  return (
    <ToolPage
      title="邮箱池"
      subtitle="管理邮箱池中的可用邮箱状态"
      actions={<RefreshButton loading={loading} onClick={() => void loadAccounts()} />}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="号池状态"
          allLabel="全部状态"
          value={poolStatus}
          options={POOL_STATUS_OPTIONS}
          icon={<IconFilter size={14} />}
          onChange={(value) => query.update({ status: value, page: null })}
        />
        <FilterSelect
          label="服务商"
          allLabel="全部服务商"
          value={provider}
          options={PROVIDER_OPTIONS}
          icon={<IconFilter size={14} />}
          onChange={(value) => query.update({ provider: value, page: null })}
        />
        <Input
          aria-label="分组 ID"
          value={groupDraft}
          inputMode="numeric"
          onChange={(event) => setGroupDraft(event.target.value)}
          placeholder="分组 ID"
          className="w-full sm:w-28"
        />
        <Input
          aria-label="搜索邮箱"
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
          placeholder="搜索邮箱..."
          leading={<IconSearch size={14} />}
          className="w-full sm:max-w-sm sm:flex-1"
        />
      </div>

      <DataTable
        aria-label="号池账号"
        data={accounts}
        columns={columns}
        getRowId={(account) => String(account.id)}
        pageSize={PAGE_SIZE}
        loading={loading}
        density="compact"
        empty="暂无号池账号"
      />
      {total > PAGE_SIZE && (
        <PaginationBar
          page={page}
          total={total}
          pageSize={PAGE_SIZE}
          showRange
          onPageChange={(next) => query.update({ page: next === 1 ? null : next })}
        />
      )}

      <ConfirmDialog
        open={!!pending}
        title="确认操作"
        tone="destructive"
        description={
          pending
            ? `确定要对账号 #${pending.account.id} 执行 ${getActionLabel(pending.account, pending.action)} 操作吗？`
            : ""
        }
        confirmLabel="确认"
        onConfirm={async () => {
          if (pending) await runAction(pending.account, pending.action);
          setPending(null);
        }}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
      />
    </ToolPage>
  );
};
