import { useMemo } from "react";
import { useApp } from "../../../store/AppContext";
import type { EmailAccount, UsableEmail } from "../../../types";
import { accountCredentialState, type CredentialState } from "../../../utils/credential";
import {
  accountSyncTime,
  compareEmailCreatedAt,
  type EmailSortOrder,
  inGroup,
  isCardVisible,
  matchesQuery,
} from "../model/emails";

export type CredFilter = "all" | CredentialState;

export interface EmailFilters {
  groupId: number | null;
  query: string;
  sortOrder: EmailSortOrder;
  showTemp: boolean;
  credFilter: CredFilter;
}

export interface FilteredEmails {
  accountById: Map<number, EmailAccount>;
  /** 分组/搜索后, 未叠加凭证筛选 */
  filtered: UsableEmail[];
  credFiltered: UsableEmail[];
  credCounts: { valid: number; invalid: number };
  latestSyncAt: string | null;
}

export function useFilteredEmails({
  groupId,
  query,
  sortOrder,
  showTemp,
  credFilter,
}: EmailFilters): FilteredEmails {
  const { emails, accounts } = useApp();

  // Map 索引: 5000 级账号时 accounts.find 是 O(n²)
  const accountById = useMemo(() => {
    const map: Map<number, EmailAccount> = new Map();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const filtered = useMemo(() => {
    const normalized: string = query.trim().toLowerCase();
    return emails
      .filter(
        (e: UsableEmail) =>
          isCardVisible(e, showTemp) &&
          inGroup(e, groupId) &&
          matchesQuery(e, accountById.get(e.email_account_id ?? -1), normalized),
      )
      .sort((a: UsableEmail, b: UsableEmail) => compareEmailCreatedAt(a, b, sortOrder));
  }, [accountById, emails, groupId, query, showTemp, sortOrder]);

  const { credFiltered, credCounts } = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    const kept: UsableEmail[] = [];
    for (const e of filtered) {
      const state: CredentialState = accountCredentialState(
        accountById.get(e.email_account_id ?? -1),
      );
      if (state === "valid") valid += 1;
      else if (state === "invalid") invalid += 1;
      if (credFilter === "all" || state === credFilter) kept.push(e);
    }
    return { credFiltered: credFilter === "all" ? filtered : kept, credCounts: { valid, invalid } };
  }, [accountById, credFilter, filtered]);

  // 当前视图里最近一次同步 (拉信 / 刷新 token)
  const latestSyncAt = useMemo(() => {
    let latest: string | null = null;
    const seen: Set<number> = new Set();
    for (const e of credFiltered) {
      const id: number | null | undefined = e.email_account_id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const syncTime: string | null = accountSyncTime(accountById.get(id));
      if (syncTime && (!latest || syncTime > latest)) latest = syncTime;
    }
    return latest;
  }, [accountById, credFiltered]);

  return { accountById, filtered, credFiltered, credCounts, latestSyncAt };
}
