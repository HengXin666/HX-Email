import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyContent, EmptyTitle } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import { AnimatePresence, motion } from "framer-motion";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconPlus } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { Group, UsableEmail } from "../../../types";
import { AddEmailDialog } from "../add/AddEmailDialog";
import { EMAIL_PAGE_SIZE, UNGROUPED_GROUP_ID } from "../constants";
import { type EmailSortOrder, formatRefreshLabel } from "../model/emails";
import { EmailSettingsDialog } from "../settings/EmailSettingsDialog";
import { EmailCard } from "./EmailCard";
import { EmailListHeader } from "./EmailListHeader";
import { type CredFilter, useFilteredEmails } from "./useFilteredEmails";

interface EmailListProps {
  groupId: number | null;
  selectedEmailId: number | null;
  onSelect: (email: UsableEmail) => void;
  selectedEmailIds: Set<number>;
  onToggleEmailSelect: (emailId: number) => void;
  onRefreshAccount: () => void;
  onPoolChanged: () => void | Promise<void>;
  showTemp: boolean;
  onToggleShowTemp: () => void;
  className?: string;
  headerLeading?: React.ReactNode;
}

export function EmailList(props: EmailListProps): React.JSX.Element {
  const { groupId, showTemp } = props;
  const { groups, refreshEmails, refreshAccounts } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [settingsId, setSettingsId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<EmailSortOrder>("desc");
  const [credFilter, setCredFilter] = useState<CredFilter>("all");
  // 懒加载窗口: 先渲染 EMAIL_PAGE_SIZE 条, 滚到底再加
  const [visibleCount, setVisibleCount] = useState(EMAIL_PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { accountById, filtered, credFiltered, credCounts, latestSyncAt } = useFilteredEmails({
    groupId,
    query,
    sortOrder,
    showTemp,
    credFilter,
  });

  useEffect(() => {
    setVisibleCount(EMAIL_PAGE_SIZE);
  }, [groupId, query, sortOrder, showTemp, credFilter, credFiltered.length]);

  const visibleEmails = useMemo(
    () => credFiltered.slice(0, visibleCount),
    [credFiltered, visibleCount],
  );
  const hasMore: boolean = visibleCount < credFiltered.length;
  const loadMore = useCallback(() => {
    setVisibleCount((count: number) => Math.min(count + EMAIL_PAGE_SIZE, credFiltered.length));
  }, [credFiltered.length]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { root: null, rootMargin: "400px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadMore, visibleCount]);

  const group: Group | undefined = groups.find((g: Group) => g.id === groupId);
  const title: string =
    groupId === UNGROUPED_GROUP_ID ? "未分组邮箱" : group ? group.name : "全部邮箱";

  return (
    <section
      aria-label="邮箱列表"
      className={`flex min-h-0 flex-col overflow-hidden bg-background ${props.className ?? ""}`}
    >
      <EmailListHeader
        title={title}
        group={group}
        count={credFiltered.length}
        refreshLabel={formatRefreshLabel(latestSyncAt)}
        showTemp={showTemp}
        onToggleShowTemp={props.onToggleShowTemp}
        onRefresh={() => {
          refreshAccounts();
          refreshEmails();
        }}
        onAdd={() => setShowAdd(true)}
        query={query}
        onQueryChange={setQuery}
        sortOrder={sortOrder}
        onSortChange={setSortOrder}
        credFilter={credFilter}
        onCredFilterChange={setCredFilter}
        credCounts={credCounts}
        leading={props.headerLeading}
      />

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        <AnimatePresence>
          {visibleEmails.map((e: UsableEmail) => (
            <motion.div
              key={e.id}
              layout
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <EmailCard
                email={e}
                account={accountById.get(e.email_account_id ?? -1)}
                selected={props.selectedEmailId === e.id}
                onClick={() => props.onSelect(e)}
                onSettings={() => setSettingsId(e.id)}
                selectedForBulk={props.selectedEmailIds.has(e.id)}
                onToggleBulkSelect={() => props.onToggleEmailSelect(e.id)}
                onRefreshAccount={props.onRefreshAccount}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        {credFiltered.length === 0 && (
          <Empty size="compact">
            <EmptyTitle as="p">
              {filtered.length === 0 ? "暂无邮箱" : "没有符合筛选条件的邮箱"}
            </EmptyTitle>
            {filtered.length === 0 && (
              <EmptyContent>
                <Button variant="ghost" size="sm" onClick={() => setShowAdd(true)}>
                  <IconPlus size={12} /> 添加
                </Button>
              </EmptyContent>
            )}
          </Empty>
        )}
        {hasMore && (
          <div
            ref={sentinelRef}
            className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground"
          >
            <Spin size="sm" />
            正在加载更多…
          </div>
        )}
        {!hasMore && credFiltered.length > 0 && (
          <div className="py-3 text-center text-[11px] text-muted-foreground">
            共 {credFiltered.length} 个邮箱
          </div>
        )}
      </div>

      <AddEmailDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        defaultGroupId={groupId === UNGROUPED_GROUP_ID ? null : groupId}
        onPoolChanged={props.onPoolChanged}
      />
      <EmailSettingsDialog
        emailId={settingsId}
        onClose={() => setSettingsId(null)}
        onPoolChanged={props.onPoolChanged}
      />
    </section>
  );
}
