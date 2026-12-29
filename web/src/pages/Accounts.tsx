import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Topbar } from "../components/layout";

// Email body HTML rendering styles
const EMAIL_BODY_STYLE = {
  wordBreak: "break-word" as const,
  overflowWrap: "break-word" as const,
  maxWidth: "100%",
} as React.CSSProperties;
const OUTLOOK_ALIAS_MANAGE_URL = "https://account.live.com/names/manage";

import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { toast } from "sonner";
import { api, streamRefresh } from "../api/client";
import {
  IconAlertTriangle,
  IconCheck,
  IconCheckSquare,
  IconClock,
  IconCode,
  IconCopy,
  IconEdit,
  IconFolderPlus,
  IconGripVertical,
  IconKey,
  IconLink,
  IconMail,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconShield,
  IconStar,
  IconTag,
  IconTrash,
  IconUser,
  IconX,
} from "../components/icons";
import { OptionSelect } from "../components/OptionSelect";
import { useGroupTokenStatusPolling } from "../hooks/useGroupTokenStatusPolling";
import { useApp } from "../store/AppContext";
import type {
  AccountImportResult,
  EmailAccount,
  EmailMessagesPage,
  Group,
  GroupTokenStatus,
  SSERefreshEvent,
  StoredEmailMessage,
  Tag,
  UsableEmail,
  VerificationMatch,
} from "../types";
import { copyToClipboard } from "../utils/clipboard";
import { accountCredentialState, type CredentialState } from "../utils/credential";
import { looksLikeHtml, sanitizeHtml } from "../utils/html";
import { formatDateTimeFull, formatRelativeTime } from "../utils/time";
import { tint } from "../utils/tint";
import { mergeCodeBaseline, waitForFreshCode } from "../utils/verification";
import { GoogleOAuthControls } from "./impl/GoogleOAuthControls";
import { GoogleOAuthCreatePath } from "./impl/GoogleOAuthCreatePath";
import { PlatformLogo } from "./impl/PlatformLogo";

const COLORS = [
  "#58a6ff",
  "#3fb950",
  "#a371f7",
  "#f0883e",
  "#f85149",
  "#d29922",
  "#db61a2",
  "#6e7681",
];

const PROVIDER_CHANNEL_OPTIONS = [
  { value: "", label: "不限渠道" },
  { value: "gmail", label: "Google Gmail" },
  { value: "outlook", label: "Microsoft Outlook" },
  { value: "qq", label: "QQ 邮箱" },
  { value: "163", label: "163 邮箱" },
  { value: "126", label: "126 邮箱" },
  { value: "aliyun", label: "阿里邮箱" },
  { value: "yahoo", label: "Yahoo" },
  { value: "custom", label: "自定义 IMAP" },
  { value: "temp_mail", label: "临时邮箱" },
];

const MESSAGE_PAGE_SIZE = 30;
type EmailSortOrder = "asc" | "desc";

function compareEmailCreatedAt(
  left: UsableEmail,
  right: UsableEmail,
  order: EmailSortOrder,
): number {
  const leftTime: number = Date.parse(left.created_at || "") || 0;
  const rightTime: number = Date.parse(right.created_at || "") || 0;
  if (leftTime !== rightTime) {
    return order === "asc" ? leftTime - rightTime : rightTime - leftTime;
  }
  return order === "asc" ? left.id - right.id : right.id - left.id;
}

const EmailProviderIcon: React.FC<{
  provider?: string;
  address?: string;
  kind?: UsableEmail["kind"];
  size?: "sm" | "md";
}> = ({ provider, address, kind, size = "md" }) => {
  const normalizedProvider = (provider || "").toLowerCase();
  const knownProvider = ["gmail", "google", "outlook", "hotmail", "microsoft"].includes(
    normalizedProvider,
  );
  const providerName = knownProvider
    ? normalizedProvider
    : address || (kind === "temp" ? "temp-mail" : "email");
  return (
    <PlatformLogo
      name={providerName}
      size={size === "sm" ? "sm" : "md"}
      className="w-full h-full border-0 rounded-lg"
    />
  );
};

// ========== 左侧：分组栏 ==========
const UNGROUPED_GROUP_ID = 0;
const EMAIL_PAGE_SIZE = 100;

const GroupSidebar: React.FC<{
  selectedGroupId: number | null;
  onSelect: (id: number | null) => void;
  showTemp: boolean;
}> = ({ selectedGroupId, onSelect, showTemp }) => {
  const {
    groups,
    emails,
    groupTokenStatus,
    createGroup,
    updateGroup,
    deleteGroup,
    deleteGroups,
    reorderGroups,
    refreshAccounts,
    refreshEmails,
    refreshGroupTokenStatus,
    user,
  } = useApp();

  const [editingGroup, setEditingGroup] = useState<number | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(COLORS[0]);
  const [newNotify, setNewNotify] = useState(true);
  const [newPolling, setNewPolling] = useState(true);
  const [newProxy, setNewProxy] = useState("");
  const [newProvider, setNewProvider] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  // 多选删除
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<number>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);
  // 巡查 (批量刷新 token): 进行中的分组 id, "ungrouped" 表示未分组
  const [patrollingTarget, setPatrollingTarget] = useState<number | "ungrouped" | null>(null);
  // 拖拽排序: 本地顺序, 拖拽期间不被 context 刷新覆盖;
  // 仅在顺序真实变化时同步, 避免上游数组引用不稳定时反复 setState
  const [orderedGroups, setOrderedGroups] = useState<Group[]>(groups);
  const draggingRef = React.useRef(false);

  useEffect(() => {
    if (draggingRef.current) return;
    setOrderedGroups((prev) => {
      const sameOrder =
        prev.length === groups.length &&
        prev.every((g: Group, index: number) => g.id === groups[index]?.id);
      return sameOrder ? prev : groups;
    });
  }, [groups]);

  // 创建分组弹窗的默认选项: 管理员从系统设置读取, 普通用户回落为默认勾选/空代理
  const groupDefaultsRef = React.useRef({ notify: true, polling: true, proxy: "" });
  useEffect(() => {
    if (!user?.is_admin) return;
    api
      .getSettings()
      .then((settings) => {
        groupDefaultsRef.current = {
          notify: settings.group_default_notify_enabled !== "false",
          polling: settings.group_default_polling_enabled !== "false",
          proxy: settings.group_default_proxy_url || "",
        };
      })
      .catch(() => {
        /* 保留默认值 */
      });
  }, [user?.is_admin]);

  const openCreateDialog = () => {
    setNewName("");
    setNewColor(COLORS[0]);
    setNewNotify(groupDefaultsRef.current.notify);
    setNewPolling(groupDefaultsRef.current.polling);
    setNewProxy(groupDefaultsRef.current.proxy);
    setNewProvider("");
    setShowNew(true);
  };

  const counts = useMemo(() => {
    // 与中间列表的默认可见性保持一致: 别名永远隐藏, 临时邮箱仅在 showTemp 时计数
    const cardEmails: UsableEmail[] = emails.filter(
      (email: UsableEmail) => email.kind !== "alias" && (showTemp || email.kind !== "temp"),
    );
    const map: Record<number | "all" | "ungrouped", number> = {
      all: cardEmails.length,
      ungrouped: cardEmails.filter((e: UsableEmail) => e.group == null).length,
    };
    groups.forEach((g) => {
      map[g.id] = cardEmails.filter((e: UsableEmail) => e.group?.id === g.id).length;
    });
    return map;
  }, [groups, emails, showTemp]);

  // token 索引: 每个分组的总账号数 + 有效 token 数; 未分组单列
  const tokenCounts = useMemo(() => {
    const byGroup: Record<number, { total: number; valid: number }> = {};
    (groupTokenStatus?.groups ?? []).forEach((g) => {
      byGroup[g.id] = { total: g.account_count, valid: g.valid_token_count };
    });
    const ungrouped = groupTokenStatus?.ungrouped ?? {
      account_count: 0,
      valid_token_count: 0,
    };
    return {
      byGroup,
      ungrouped: { total: ungrouped.account_count, valid: ungrouped.valid_token_count },
    };
  }, [groupTokenStatus]);

  // 巡查: 按分组批量刷新 token (SSE 流式), 完成后刷新索引与列表
  const runPatrol = async (target: number | "ungrouped"): Promise<void> => {
    setPatrollingTarget(target);
    try {
      const url =
        target === "ungrouped"
          ? "/email-accounts/refresh/ungrouped"
          : `/email-accounts/refresh/group/${target}`;
      await streamRefresh(url, {}, (e: SSERefreshEvent) => {
        if (e.type === "complete") {
          toast[(e.failed ?? 0) > 0 ? "error" : "success"](
            `巡查完成: 成功 ${e.success ?? 0}, 失败 ${e.failed ?? 0}`,
          );
        }
      });
      await Promise.all([refreshAccounts(), refreshEmails(), refreshGroupTokenStatus()]);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setPatrollingTarget(null);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await createGroup(newName.trim(), newColor, newProxy, newNotify, newPolling, newProvider);
      toast.success("分组已创建");
      setNewName("");
      setShowNew(false);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (id: number) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    const id = deleteConfirmId;
    if (!id) return;
    try {
      await deleteGroup(id);
      if (selectedGroupId === id) onSelect(null);
      toast.success("分组已删除");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeleteConfirmId(null);
    }
  };

  // 拖拽排序: 先乐观更新本地顺序, 再持久化; 失败回滚
  const handleReorder = async (next: Group[]): Promise<void> => {
    setOrderedGroups(next);
    draggingRef.current = true;
    try {
      await reorderGroups(next.map((g: Group) => g.id));
    } catch (err: any) {
      toast.error(err.message);
      setOrderedGroups(groups);
    } finally {
      draggingRef.current = false;
    }
  };

  const toggleSelectGroup = (id: number): void => {
    setSelectedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const exitSelectionMode = (): void => {
    setSelectionMode(false);
    setSelectedGroupIds(new Set());
  };

  const confirmBulkDelete = async (): Promise<void> => {
    const ids = Array.from(selectedGroupIds);
    if (ids.length === 0) return;
    setBulkDeleteLoading(true);
    try {
      await deleteGroups(ids);
      toast.success(`已删除 ${ids.length} 个分组`);
      if (selectedGroupId !== null && ids.includes(selectedGroupId)) onSelect(null);
      setSelectedGroupIds(new Set());
      setBulkDeleteOpen(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBulkDeleteLoading(false);
    }
  };

  return (
    <div className="w-44 shrink-0 min-h-0 border-r border-gh-border bg-gh-canvas-subtle/50 flex flex-col overflow-hidden">
      <div className="h-12 px-3 flex items-center justify-between border-b border-gh-border">
        <span className="text-xs font-semibold text-gh-text-muted uppercase tracking-wider">
          分组
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => {
              setSelectionMode((v) => !v);
              setSelectedGroupIds(new Set());
            }}
            className={`p-1 rounded-md transition-colors ${
              selectionMode
                ? "text-gh-accent bg-gh-accent/10"
                : "text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10"
            }`}
            title={selectionMode ? "退出多选" : "多选删除"}
          >
            <IconCheckSquare size={14} />
          </button>
          <button
            onClick={openCreateDialog}
            className="p-1 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors"
          >
            <IconFolderPlus size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        <button
          onClick={() => onSelect(null)}
          className={`w-full flex items-center gap-2 px-1.5 py-1.5 rounded-md text-sm transition-colors ${
            selectedGroupId === null
              ? "bg-gh-accent/10 text-gh-accent"
              : "text-gh-text-muted hover:text-gh-text hover:bg-gh-border/40"
          }`}
        >
          <IconMail size={13} className="shrink-0" />
          <span className="flex-1 text-left truncate">全部</span>
          <span className="text-xs tabular-nums shrink-0">{counts.all}</span>
        </button>

        <Reorder.Group
          axis="y"
          values={orderedGroups}
          onReorder={handleReorder}
          className="space-y-0.5"
        >
          {orderedGroups.map((g) => (
            <GroupItem
              key={g.id}
              group={g}
              count={counts[g.id] || 0}
              tokenCount={tokenCounts.byGroup[g.id]}
              patrolling={patrollingTarget === g.id}
              selected={selectedGroupId === g.id}
              selectionMode={selectionMode}
              isSelected={selectedGroupIds.has(g.id)}
              onClick={() => (selectionMode ? toggleSelectGroup(g.id) : onSelect(g.id))}
              onToggleSelect={() => toggleSelectGroup(g.id)}
              onEdit={() => setEditingGroup(g.id)}
              onDelete={() => handleDelete(g.id)}
              onPatrol={() => void runPatrol(g.id)}
            />
          ))}
        </Reorder.Group>

        {/* 未分组: 不属于任何分组的账号 */}
        <div
          className={`group w-full flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm transition-colors ${
            selectedGroupId === UNGROUPED_GROUP_ID
              ? "bg-gh-accent/10 text-gh-accent"
              : "text-gh-text-muted hover:text-gh-text hover:bg-gh-border/40"
          }`}
        >
          <IconTag size={13} className="shrink-0 ml-0.5" />
          <button onClick={() => onSelect(UNGROUPED_GROUP_ID)} className="flex-1 min-w-0 text-left">
            <span className="block truncate">未分组</span>
          </button>
          {/* 计数: 悬浮时淡出收起, 让位给操作按钮 */}
          <span className="flex items-center gap-1 shrink-0 overflow-hidden max-w-[48px] transition-all duration-200 group-hover:max-w-0 group-hover:opacity-0">
            <span className="text-xs tabular-nums">{counts.ungrouped}</span>
            {tokenCounts.ungrouped.valid > 0 && (
              <span className="text-[10px] text-gh-success tabular-nums">
                {tokenCounts.ungrouped.valid}✓
              </span>
            )}
          </span>
          {/* 悬浮操作: 巡查按钮 */}
          <span
            className={`flex items-center shrink-0 overflow-hidden transition-all duration-200 ${
              patrollingTarget === "ungrouped"
                ? "max-w-[20px] opacity-100"
                : "max-w-0 opacity-0 group-hover:max-w-[20px] group-hover:opacity-100"
            }`}
          >
            {patrollingTarget === "ungrouped" ? (
              <IconRefresh size={12} className="text-gh-accent animate-spin shrink-0" />
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void runPatrol("ungrouped");
                }}
                className="p-0.5 rounded-sm text-gh-text-muted/60 hover:text-gh-accent transition-colors shrink-0"
                title="巡查未分组账号的 Token"
              >
                <IconRefresh size={12} />
              </button>
            )}
          </span>
        </div>
      </div>

      {/* 多选操作栏 */}
      {selectionMode && (
        <div className="shrink-0 border-t border-gh-border p-2 space-y-1.5">
          <div className="text-xs text-gh-text-secondary">
            已选{" "}
            <span className="text-gh-accent tabular-nums font-medium">{selectedGroupIds.size}</span>{" "}
            个分组
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="destructive"
              size="sm"
              className="flex-1"
              disabled={selectedGroupIds.size === 0}
              onClick={() => setBulkDeleteOpen(true)}
            >
              <IconTrash size={12} /> 删除
            </Button>
            <Button variant="ghost" size="sm" className="flex-1" onClick={exitSelectionMode}>
              <IconX size={12} /> 取消
            </Button>
          </div>
        </div>
      )}

      {/* 创建分组 */}
      <Dialog
        open={showNew}
        onOpenChange={(open) => {
          if (!open) setShowNew(false);
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>创建分组</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="分组名称">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：工作"
              />
            </Field>
            <div>
              <label className="text-xs font-medium text-gh-text-muted block mb-1.5">颜色</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setNewColor(c)}
                    className={`w-7 h-7 rounded-full transition-all ${
                      newColor === c
                        ? "ring-2 ring-gh-text ring-offset-2 ring-offset-gh-canvas-subtle scale-110"
                        : ""
                    }`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
            <Field label="代理地址（可选）">
              <Input
                value={newProxy}
                onChange={(e) => setNewProxy(e.target.value)}
                placeholder="例如: 127.0.0.1:7890 或 http://host:port"
              />
            </Field>
            <OptionSelect
              label="限定渠道（可选）"
              value={newProvider}
              onChange={(v) => setNewProvider(v)}
              options={PROVIDER_CHANNEL_OPTIONS}
            />
            <Field orientation="horizontal" label="自动轮询组内邮箱">
              <Checkbox
                checked={newPolling}
                onCheckedChange={(state) => setNewPolling(state === true)}
              />
            </Field>
            <Field orientation="horizontal" label="发送新邮件通知与转发">
              <Checkbox
                checked={newNotify}
                onCheckedChange={(state) => setNewNotify(state === true)}
              />
            </Field>
          </div>
          <DialogFooter>
            {
              <>
                <Button variant="ghost" onClick={() => setShowNew(false)}>
                  取消
                </Button>
                <Button variant="default" onClick={handleCreate}>
                  创建
                </Button>
              </>
            }
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 编辑分组 — key 确保切换分组时状态完全重置 */}
      <EditGroupModal
        key={editingGroup ?? "new"}
        groupId={editingGroup}
        onClose={() => setEditingGroup(null)}
        onUpdate={updateGroup}
        onDelete={deleteGroup}
      />

      <ConfirmDialog
        open={deleteConfirmId !== null}
        title="删除分组"
        description={`确定删除该分组吗？此操作不可撤销。`}
        confirmLabel="删除"
        onConfirm={confirmDelete}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirmId(null);
        }}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title="删除分组"
        description={`确定删除选中的 ${selectedGroupIds.size} 个分组吗？此操作不可撤销。`}
        confirmLabel="删除"
        onConfirm={confirmBulkDelete}
        onOpenChange={(open) => {
          if (!open) setBulkDeleteOpen(false);
        }}
      />
    </div>
  );
};

const GroupItem: React.FC<{
  group: Group;
  count: number;
  tokenCount?: { total: number; valid: number };
  patrolling?: boolean;
  selected: boolean;
  selectionMode: boolean;
  isSelected: boolean;
  onClick: () => void;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPatrol: () => void;
}> = ({
  group,
  count,
  tokenCount,
  patrolling = false,
  selected,
  selectionMode,
  isSelected,
  onClick,
  onToggleSelect,
  onEdit,
  onDelete,
  onPatrol,
}) => {
  const dragControls = useDragControls();
  const validCount = tokenCount?.valid ?? 0;
  return (
    <Reorder.Item
      value={group}
      dragListener={false}
      dragControls={dragControls}
      className="relative"
    >
      <div
        className={`group flex items-center gap-0.5 rounded-md px-1.5 py-1.5 transition-colors ${
          selected
            ? "bg-gh-accent/10 text-gh-accent"
            : "text-gh-text-muted hover:text-gh-text hover:bg-gh-border/40"
        }`}
      >
        {/* 拖拽手柄 — 仅从此处可拖动排序 */}
        <button
          type="button"
          onPointerDown={(e) => dragControls.start(e)}
          className="shrink-0 p-0.5 rounded-sm text-gh-text-muted/40 hover:text-gh-text cursor-grab active:cursor-grabbing transition-colors"
          title="拖拽排序"
        >
          <IconGripVertical size={12} />
        </button>
        {selectionMode && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect();
            }}
            className={`shrink-0 w-4 h-4 rounded-sm border flex items-center justify-center transition-colors ${
              isSelected
                ? "bg-gh-accent border-gh-accent shadow-[0_0_0_3px_rgba(88,166,255,0.14)]"
                : "border-gh-border bg-gh-canvas-inset hover:border-gh-text-muted"
            }`}
            title={isSelected ? "取消选择" : "选择此分组"}
            aria-pressed={isSelected}
          >
            {isSelected && (
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="white"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </button>
        )}
        <button
          onClick={onClick}
          className="flex-1 min-w-0 flex items-center gap-2 text-left text-sm"
        >
          <div
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{
              background: group.color,
              boxShadow: selected ? `0 0 6px ${group.color}` : "none",
            }}
          />
          <span className="flex-1 text-left truncate">{group.name}</span>
        </button>
        {/* 计数徽章: 悬浮时淡出收起, 让位给操作按钮 (不再重叠) */}
        <span
          className={`flex items-center gap-1 shrink-0 overflow-hidden transition-all duration-200 ${
            selectionMode ? "" : "max-w-[56px] group-hover:max-w-0 group-hover:opacity-0"
          }`}
        >
          <span className="text-xs tabular-nums">{count}</span>
          {validCount > 0 && (
            <span
              className="text-[10px] text-gh-success tabular-nums"
              title={`${tokenCount?.total ?? count} 个账号, ${validCount} 个 token 有效`}
            >
              {validCount}✓
            </span>
          )}
        </span>
        {/* 编辑 / 删除 / 巡查 — 悬浮时展开淡入, 与计数徽章交叉过渡 */}
        {!selectionMode && (
          <span
            className={`flex items-center gap-0.5 shrink-0 overflow-hidden transition-all duration-200 ${
              patrolling
                ? "max-w-[20px] opacity-100"
                : "max-w-0 opacity-0 group-hover:max-w-[56px] group-hover:opacity-100"
            }`}
          >
            {patrolling ? (
              <IconRefresh size={12} className="text-gh-accent animate-spin shrink-0" />
            ) : (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onPatrol();
                  }}
                  disabled={patrolling}
                  className="p-0.5 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors disabled:opacity-50 shrink-0"
                  title="巡查本组账号 Token（批量刷新）"
                >
                  <IconRefresh size={12} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  className="p-0.5 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors shrink-0"
                  title="编辑分组"
                >
                  <IconEdit size={12} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  className="p-0.5 rounded-md text-gh-text-muted hover:text-red-400 hover:bg-red-400/10 transition-colors shrink-0"
                  title="删除分组"
                >
                  <IconTrash size={12} />
                </button>
              </>
            )}
          </span>
        )}
      </div>
    </Reorder.Item>
  );
};

const EditGroupModal: React.FC<{
  groupId: number | null;
  onClose: () => void;
  onUpdate: (
    id: number,
    name: string,
    color: string,
    proxy_url?: string,
    notify_enabled?: boolean,
    polling_enabled?: boolean,
    allowed_provider?: string,
  ) => Promise<any>;
  onDelete: (id: number) => Promise<any>;
}> = ({ groupId, onClose, onUpdate, onDelete }) => {
  const { groups, refreshGroups } = useApp();

  const g = groups.find((x) => x.id === groupId);
  const [name, setName] = useState(g?.name || "");
  const [color, setColor] = useState(g?.color || COLORS[0]);
  const [proxyUrl, setProxyUrl] = useState(g?.proxy_url || "");
  const [notifyEnabled, setNotifyEnabled] = useState(g?.notify_enabled !== false);
  const [pollingEnabled, setPollingEnabled] = useState(g?.polling_enabled !== false);
  const [allowedProvider, setAllowedProvider] = useState(g?.allowed_provider || "");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // 仅在 groupId 变化（切换编辑目标）时同步表单；依赖原始值而非对象引用，
  // 避免因 context 中 groups 数组引用更新而不断重置用户正在编辑的内容。
  useEffect(() => {
    const current = groups.find((x) => x.id === groupId);
    if (current) {
      setName(current.name);
      setColor(current.color);
      setProxyUrl(current.proxy_url || "");
      setNotifyEnabled(current.notify_enabled !== false);
      setPollingEnabled(current.polling_enabled !== false);
      setAllowedProvider(current.allowed_provider || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  const handleSave = async () => {
    if (!g || !name.trim()) return;
    try {
      await onUpdate(
        g.id,
        name.trim(),
        color,
        proxyUrl,
        notifyEnabled,
        pollingEnabled,
        allowedProvider,
      );
      toast.success("分组已更新");
      onClose();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!g) return;
    setDeleting(true);
    try {
      await onDelete(g.id);
      toast.success("分组已删除");
      onClose();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleGroupNotifyToggle = async (value: boolean): Promise<void> => {
    if (!g) return;
    setNotifyEnabled(value);
    try {
      await api.toggleGroupNotify(g.id, value);
      await refreshGroups();
      toast.success(value ? "该分组的通知与转发已开启" : "该分组的通知与转发已暂停");
    } catch (err: any) {
      setNotifyEnabled(!value);
      toast.error(err.message);
    }
  };

  const handleGroupPollingToggle = async (value: boolean): Promise<void> => {
    if (!g) return;
    setPollingEnabled(value);
    try {
      await api.toggleGroupPolling(g.id, value);
      await refreshGroups();
      toast.success(value ? "该分组已加入自动轮询" : "该分组已暂停自动轮询");
    } catch (error: unknown) {
      setPollingEnabled(!value);
      toast.error(error instanceof Error ? error.message : "更新分组轮询失败");
    }
  };

  const handleTestProxy = async () => {
    if (!proxyUrl.trim()) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await api.testProxy(proxyUrl.trim());
      setTestResult({ success: res.success, message: res.message });
    } catch (err: any) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <>
      <Dialog
        open={!!groupId}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>编辑分组</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="分组名称">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div>
              <label className="text-xs font-medium text-gh-text-muted block mb-1.5">颜色</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-all ${
                      color === c
                        ? "ring-2 ring-gh-text ring-offset-2 ring-offset-gh-canvas-subtle scale-110"
                        : ""
                    }`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-gh-text-muted block mb-1.5">
                代理地址（可选）
              </label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Input
                    value={proxyUrl}
                    onChange={(e) => {
                      setProxyUrl(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder="例如: 127.0.0.1:7890 或 http://host:port"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleTestProxy}
                  disabled={!proxyUrl.trim() || testLoading}
                >
                  {testLoading && <Spin size="sm" />}
                  测试
                </Button>
              </div>
              {testResult && (
                <div
                  className={`mt-1 text-xs ${testResult.success ? "text-green-400" : "text-red-400"}`}
                >
                  {testResult.message}
                </div>
              )}
            </div>
            <OptionSelect
              label="限定渠道（可选）"
              value={allowedProvider}
              onChange={(value) => setAllowedProvider(value)}
              options={PROVIDER_CHANNEL_OPTIONS}
            />
            <Field orientation="horizontal" label="自动轮询组内邮箱">
              <Checkbox
                checked={pollingEnabled}
                onCheckedChange={(state) => void handleGroupPollingToggle(state === true)}
              />
            </Field>
            <Field orientation="horizontal" label="发送新邮件通知与转发">
              <Checkbox
                checked={notifyEnabled}
                onCheckedChange={(state) => void handleGroupNotifyToggle(state === true)}
              />
            </Field>
          </div>
          <DialogFooter>
            {
              <>
                <Button variant="destructive" onClick={() => setShowDeleteConfirm(true)}>
                  删除
                </Button>
                <Button variant="ghost" onClick={onClose}>
                  取消
                </Button>
                <Button variant="default" onClick={handleSave}>
                  保存
                </Button>
              </>
            }
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="删除分组"
        description={`确定删除分组「${g?.name || ""}」吗？此操作不可撤销。`}
        confirmLabel="删除"
        onConfirm={handleDelete}
        onOpenChange={(open) => {
          if (!open) setShowDeleteConfirm(false);
        }}
      />
    </>
  );
};

// ========== 中间：邮箱卡片列表 ==========
const getAccountAliases = (account: EmailAccount | undefined): UsableEmail[] => {
  return account?.usable_emails.filter((email: UsableEmail) => email.kind === "alias") || [];
};

const copyText = async (
  text: string,
  onCopied: () => void,
  onFailed?: () => void,
): Promise<void> => {
  const copied = await copyToClipboard(text);
  if (copied) {
    onCopied();
    return;
  }
  onFailed?.();
};

const CredFilterChip: React.FC<{
  active: boolean;
  onClick: () => void;
  tone?: "neutral" | "success" | "danger";
  children: React.ReactNode;
}> = ({ active, onClick, tone = "neutral", children }) => {
  const toneClasses =
    tone === "success"
      ? active
        ? "text-gh-success border-gh-success/60 bg-gh-success/10"
        : "text-gh-text-muted border-gh-border hover:text-gh-success hover:border-gh-success/40"
      : tone === "danger"
        ? active
          ? "text-gh-danger border-gh-danger/60 bg-gh-danger/10"
          : "text-gh-text-muted border-gh-border hover:text-gh-danger hover:border-gh-danger/40"
        : active
          ? "text-gh-accent border-gh-accent/60 bg-gh-accent/10"
          : "text-gh-text-muted border-gh-border hover:text-gh-text hover:border-gh-text-muted";
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] tabular-nums transition-all duration-150 ${toneClasses}`}
    >
      {children}
    </button>
  );
};

const EmailList: React.FC<{
  groupId: number | null;
  selectedEmailId: number | null;
  onSelect: (e: UsableEmail) => void;
  selectedEmailIds: Set<number>;
  poolEmailIds: Set<number>;
  onToggleEmailSelect: (emailId: number) => void;
  onRefreshAccount: () => void;
  onPoolChanged: () => void | Promise<void>;
  showTemp: boolean;
  onToggleShowTemp: () => void;
}> = ({
  groupId,
  selectedEmailId,
  onSelect,
  selectedEmailIds,
  poolEmailIds,
  onToggleEmailSelect,
  onRefreshAccount,
  onPoolChanged,
  showTemp,
  onToggleShowTemp,
}) => {
  const { emails, groups, accounts, refreshEmails, refreshAccounts } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [showSettings, setShowSettings] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<EmailSortOrder>("desc");
  // 凭证状态筛选: all=不筛选, valid=仅凭证有效, invalid=仅凭证失效
  const [credFilter, setCredFilter] = useState<"all" | CredentialState>("all");
  // 懒加载窗口: 默认只渲染前 EMAIL_PAGE_SIZE 条, 滚动到底部时再加载更多
  const [visibleCount, setVisibleCount] = useState(EMAIL_PAGE_SIZE);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  // 账号索引: 5000 级邮箱/账号时 accounts.find 是 O(n²), 页面会卡死;
  // 改为 Map 一次构建、O(1) 查询。
  const accountById = useMemo(() => {
    const map = new Map<number, EmailAccount>();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const filtered = useMemo(() => {
    let list: UsableEmail[] = emails.filter((email: UsableEmail) => email.kind !== "alias");
    if (!showTemp) list = list.filter((email: UsableEmail) => email.kind !== "temp");
    const normalizedQuery: string = query.trim().toLowerCase();
    if (groupId === UNGROUPED_GROUP_ID) {
      // 未分组: 不属于任何分组的邮箱
      list = list.filter((e) => e.group == null);
    } else if (groupId !== null) {
      list = list.filter((e) => e.group?.id === groupId);
    }
    if (normalizedQuery) {
      list = list.filter((e: UsableEmail) => {
        const account: EmailAccount | undefined = accountById.get(e.email_account_id ?? -1);
        const aliases: UsableEmail[] = getAccountAliases(account);
        return (
          e.address.toLowerCase().includes(normalizedQuery) ||
          (e.label || "").toLowerCase().includes(normalizedQuery) ||
          (account?.display_name || "").toLowerCase().includes(normalizedQuery) ||
          aliases.some(
            (aliasEmail: UsableEmail) =>
              aliasEmail.address.toLowerCase().includes(normalizedQuery) ||
              (aliasEmail.label || "").toLowerCase().includes(normalizedQuery),
          )
        );
      });
    }
    return list.sort((left, right) => compareEmailCreatedAt(left, right, sortOrder));
  }, [accountById, emails, groupId, query, showTemp, sortOrder]);

  // 凭证状态计数 (基于当前分组/搜索范围, 未叠加凭证筛选)
  const credCounts = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    for (const e of filtered) {
      const state: CredentialState = accountCredentialState(
        accountById.get(e.email_account_id ?? -1),
      );
      if (state === "valid") valid += 1;
      else if (state === "invalid") invalid += 1;
    }
    return { valid, invalid };
  }, [accountById, filtered]);

  // 凭证筛选后的列表
  const credFiltered = useMemo(() => {
    if (credFilter === "all") return filtered;
    return filtered.filter(
      (e: UsableEmail) =>
        accountCredentialState(accountById.get(e.email_account_id ?? -1)) === credFilter,
    );
  }, [accountById, credFilter, filtered]);

  // 查询/分组/排序/临时邮箱可见性/凭证筛选变化时, 重置懒加载窗口回到第一页
  useEffect(() => {
    setVisibleCount(EMAIL_PAGE_SIZE);
  }, [groupId, query, sortOrder, showTemp, credFilter, credFiltered.length]);

  const visibleEmails = useMemo(
    () => credFiltered.slice(0, visibleCount),
    [credFiltered, visibleCount],
  );
  const hasMore = visibleCount < credFiltered.length;

  const loadMore = React.useCallback(() => {
    setVisibleCount((count) => Math.min(count + EMAIL_PAGE_SIZE, credFiltered.length));
  }, [credFiltered.length]);

  // 滚动接近底部时自动加载下一批 (IntersectionObserver 观察底部哨兵)
  useEffect(() => {
    const sentinel = scrollRef.current;
    if (!sentinel || !hasMore) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root: null, rootMargin: "400px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadMore, visibleCount]);

  const group = groups.find((g) => g.id === groupId);

  // Compute latest sync (mailbox fetch / token refresh) time across the filtered view
  const latestRefreshAt = useMemo(() => {
    const accountIds = new Set(
      credFiltered.map((e) => e.email_account_id).filter(Boolean) as number[],
    );
    let latest: string | null = null;
    for (const a of accounts || []) {
      const syncTime: string | null = accountSyncTime(a);
      if (accountIds.has(a.id) && syncTime) {
        if (!latest || syncTime > latest) latest = syncTime;
      }
    }
    return latest;
  }, [accounts, credFiltered]);

  const refreshTimeLabel = useMemo(() => {
    if (!latestRefreshAt) return "";
    try {
      const d = new Date(latestRefreshAt);
      if (isNaN(d.getTime())) return "";
      const diff = Math.floor((Date.now() - d.getTime()) / 1000);
      if (diff < 60) return "刚刚刷新";
      if (diff < 3600) return `${Math.floor(diff / 60)}分钟前刷新`;
      if (diff < 86400) return `${Math.floor(diff / 3600)}小时前刷新`;
      return d.toLocaleDateString("zh-CN", { month: "short", day: "numeric" }) + " 刷新";
    } catch {
      return "";
    }
  }, [latestRefreshAt]);

  return (
    <div className="w-80 shrink-0 min-h-0 border-r border-gh-border bg-gh-canvas flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-gh-border">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 min-w-0">
            {group && (
              <div className="w-2 h-2 rounded-full shrink-0" style={{ background: group.color }} />
            )}
            <span className="text-sm font-semibold text-gh-text truncate">
              {groupId === UNGROUPED_GROUP_ID ? "未分组邮箱" : group ? group.name : "全部邮箱"}
            </span>
            <span className="text-xs text-gh-text-secondary tabular-nums">
              {credFiltered.length}
            </span>
          </div>
          <button
            onClick={onToggleShowTemp}
            className={`p-1.5 rounded-md transition-colors ${
              showTemp
                ? "text-gh-accent bg-gh-accent/10"
                : "text-gh-text-muted hover:text-gh-text hover:bg-gh-border/40"
            }`}
            title={showTemp ? "隐藏临时邮箱" : "显示临时邮箱（默认隐藏）"}
          >
            <IconTag size={14} />
          </button>
          <button
            onClick={() => {
              refreshAccounts();
              refreshEmails();
            }}
            className="p-1.5 rounded-md text-gh-text-muted hover:text-gh-text hover:bg-gh-border/40 transition-colors"
            title="刷新"
          >
            <IconRefresh size={14} />
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="p-1.5 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors"
            title="添加邮箱"
          >
            <IconPlus size={14} />
          </button>
        </div>
        {refreshTimeLabel && (
          <div className="mt-1 text-[10px] text-gh-text-secondary flex items-center gap-1">
            <IconClock size={10} />
            {refreshTimeLabel}
          </div>
        )}
      </div>

      <div className="px-3 py-2 border-b border-gh-border">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索邮箱..."
              className="w-full bg-gh-canvas-inset border border-gh-border rounded-md pl-8 pr-3 py-1.5 text-sm text-gh-text placeholder:text-gh-text-secondary focus:outline-hidden focus:border-gh-accent"
            />
            <svg
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gh-text-secondary"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <OptionSelect
            value={sortOrder}
            onChange={(value) => setSortOrder(value as EmailSortOrder)}
            options={[
              { value: "desc", label: "最新添加" },
              { value: "asc", label: "最早添加" },
            ]}
            className="w-28 shrink-0"
            selectClassName="px-2 py-1.5 text-xs"
          />
        </div>
        {/* 凭证状态筛选 */}
        <div className="flex items-center gap-1.5 mt-2">
          <CredFilterChip active={credFilter === "all"} onClick={() => setCredFilter("all")}>
            全部
          </CredFilterChip>
          <CredFilterChip
            tone="success"
            active={credFilter === "valid"}
            onClick={() => setCredFilter("valid")}
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-gh-success" />
            凭证有效 {credCounts.valid}
          </CredFilterChip>
          <CredFilterChip
            tone="danger"
            active={credFilter === "invalid"}
            onClick={() => setCredFilter("invalid")}
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-gh-danger" />
            凭证失效 {credCounts.invalid}
          </CredFilterChip>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <AnimatePresence>
          {visibleEmails.map((e) => (
            <EmailCard
              key={e.id}
              email={e}
              accountById={accountById}
              selected={selectedEmailId === e.id}
              onClick={() => onSelect(e)}
              onSettings={() => setShowSettings(e.id)}
              selectedForBulk={selectedEmailIds.has(e.id)}
              onToggleBulkSelect={() => onToggleEmailSelect(e.id)}
              onRefreshAccount={onRefreshAccount}
            />
          ))}
        </AnimatePresence>
        {credFiltered.length === 0 && (
          <div className="text-center py-12 text-sm text-gh-text-secondary">
            {filtered.length === 0 ? "暂无邮箱" : "没有符合筛选条件的邮箱"}
            {filtered.length === 0 && (
              <div className="mt-2">
                <Button variant="ghost" size="sm" onClick={() => setShowAdd(true)}>
                  <IconPlus size={12} /> 添加
                </Button>
              </div>
            )}
          </div>
        )}
        {hasMore && (
          <div
            ref={scrollRef}
            className="flex items-center justify-center gap-2 py-3 text-xs text-gh-text-secondary"
          >
            <span className="text-gh-accent animate-spin inline-block w-3 h-3 border-2 border-gh-accent/40 border-t-gh-accent rounded-full" />
            正在加载更多…
          </div>
        )}
        {!hasMore && credFiltered.length > 0 && (
          <div className="text-center py-3 text-[11px] text-gh-text-muted">
            共 {credFiltered.length} 个邮箱
          </div>
        )}
      </div>

      <AddEmailModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        defaultGroupId={groupId === UNGROUPED_GROUP_ID ? null : groupId}
        onPoolChanged={onPoolChanged}
      />
      <EmailSettingsModal
        emailId={showSettings}
        onClose={() => setShowSettings(null)}
        onPoolChanged={onPoolChanged}
      />
    </div>
  );
};

const EmailCard: React.FC<{
  email: UsableEmail;
  accountById: Map<number, EmailAccount>;
  selected: boolean;
  onClick: () => void;
  onSettings: () => void;
  selectedForBulk?: boolean;
  onToggleBulkSelect?: () => void;
  onRefreshAccount?: () => void;
}> = ({
  email,
  accountById,
  selected,
  onClick,
  onSettings,
  selectedForBulk,
  onToggleBulkSelect,
  onRefreshAccount,
}) => {
  const { refreshAccounts, refreshEmails } = useApp();
  const [copied, setCopied] = useState(false);
  const [aliasesExpanded, setAliasesExpanded] = useState(false);

  const account = accountById.get(email.email_account_id ?? -1);
  const aliases: UsableEmail[] = getAccountAliases(account);
  const credState: CredentialState = accountCredentialState(account);
  const cardName: string = email.label || account?.display_name || email.address;
  const kindLabel: string =
    email.kind === "primary" ? "主邮箱" : email.kind === "temp" ? "临时邮箱" : "自定义邮箱";
  const lastSyncAt: string | null = accountSyncTime(account);
  const refreshTimeLabel = lastSyncAt ? formatRelativeTime(lastSyncAt) : "";
  const createdTimeLabel = email.created_at ? formatDateTimeFull(email.created_at) : "未记录";
  const [loadingCode, setLoadingCode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Codes already shown to the user this session — anything else counts as fresh.
  const seenCodesRef = React.useRef<Set<string>>(new Set());
  const codeWaitGenerationRef = React.useRef(0);

  useEffect(() => {
    return () => {
      // Cancel any in-flight fresh-code wait when the card unmounts.
      codeWaitGenerationRef.current += 1;
    };
  }, []);

  // 三种操作的确认弹窗状态
  type ActionMode = "activate" | "deactivate" | "delete" | null;
  const [actionMode, setActionMode] = useState<ActionMode>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const isInactive = email.status === "inactive";
  const hasAccount = !!email.email_account_id;

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hasAccount) return;
    setRefreshing(true);
    try {
      const res = await api.refreshAccount(email.email_account_id!);
      const refreshStatus = res.status || (res.success ? "success" : "failed");
      toast[
        refreshStatus === "success" ? "success" : refreshStatus === "skipped" ? "info" : "error"
      ](`刷新完成: ${res.email || email.address} - ${res.message || refreshStatus}`);
      onRefreshAccount?.();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    void copyText(
      email.address,
      () => {
        setCopied(true);
        toast.success("已复制邮箱地址");
        setTimeout(() => setCopied(false), 1500);
      },
      () => toast.error("复制失败，请手动复制"),
    );
  };

  const handleCopyAlias = (e: React.MouseEvent, address: string): void => {
    e.stopPropagation();
    void copyText(
      address,
      () => toast.success("已复制别名邮箱"),
      () => toast.error("复制失败，请手动复制"),
    );
  };

  const copyCode = async (
    code: string,
    successMessage: string,
    type: "success" | "info" = "success",
  ): Promise<void> => {
    const copied = await copyToClipboard(code);
    toast[copied ? type : "error"](copied ? successMessage : `验证码 ${code} 复制失败，请手动复制`);
  };

  const loadVerificationMatches = async (): Promise<VerificationMatch[]> => {
    if (email.kind === "temp") {
      const tempCodes = await api.tempCodes(email.id);
      return tempCodes.map((item: { message_id: string; code: string }) => ({
        code: item.code,
        link: null,
        recipient_address: email.address,
        certainty: "certain",
        subject: "",
      }));
    }
    if (hasAccount) {
      const syncResult = await api.fetchEmails(email.id);
      if (syncResult.error) {
        throw new Error(syncResult.error);
      }
    }
    const history = await api.verificationHistory(email.id);
    return newestHistoryMatches(history.matches);
  };

  const loadBaselineCodes = async (): Promise<Set<string>> => {
    const baseline = new Set(seenCodesRef.current);
    if (email.kind === "temp") {
      const currentCodes = await api.tempCodes(email.id);
      return mergeCodeBaseline(baseline, currentCodes);
    }
    // Cached history only — must NOT trigger a live fetch, otherwise a code
    // that just arrived would land in the baseline and never count as fresh.
    const history = await api.verificationHistory(email.id);
    return mergeCodeBaseline(baseline, history.matches);
  };

  const handleGetCode = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const generation = ++codeWaitGenerationRef.current;
    setLoadingCode(true);
    try {
      const baselineCodes = await loadBaselineCodes();
      const outcome = await waitForFreshCode({
        fetchMatches: loadVerificationMatches,
        baselineCodes,
        isCancelled: () => codeWaitGenerationRef.current !== generation,
        onNoFreshCodeYet: async (fallbackCode: string | null) => {
          if (fallbackCode && email.kind !== "temp") {
            await copyCode(
              fallbackCode,
              `已复制最近验证码 ${fallbackCode} (可能为旧)，正在等待新邮件...`,
              "info",
            );
          } else {
            toast.info(
              fallbackCode
                ? "已找到旧验证码，正在等待新邮件..."
                : "暂未找到验证码，正在等待新邮件...",
            );
          }
        },
      });
      outcome.seenCodes.forEach((code: string) => seenCodesRef.current.add(code));
      if (outcome.status === "fresh") {
        await copyCode(
          outcome.code,
          outcome.attempts === 1
            ? `验证码 ${outcome.code} 已复制`
            : `新验证码 ${outcome.code} 已复制`,
        );
      } else if (outcome.status === "timeout") {
        toast.info(
          outcome.fallbackCode
            ? "等待结束：未收到新验证码，此前复制的可能是旧验证码"
            : "等待结束：未收到新邮件，请稍后重试",
        );
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      if (codeWaitGenerationRef.current === generation) {
        setLoadingCode(false);
      }
    }
  };

  // ===== 启用 =====
  const handleActivate = async () => {
    setActionLoading(true);
    try {
      if (hasAccount) {
        await api.updateEmailAccount(email.email_account_id!, { status: "active" });
      } else {
        await api.activateUsableEmail(email.id);
      }
      toast.success(`「${email.address}」已启用`);
      refreshAccounts();
      refreshEmails();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
      setActionMode(null);
    }
  };

  // ===== 停用（软删除，保留数据） =====
  const handleDeactivate = async () => {
    setActionLoading(true);
    try {
      if (hasAccount) {
        await api.deactivateEmailAccount(email.email_account_id!);
      } else {
        await api.deactivateUsableEmail(email.id);
      }
      toast.success(`「${email.address}」已停用（数据保留）`);
      refreshAccounts();
      refreshEmails();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
      setActionMode(null);
    }
  };

  // ===== 删除（硬删除，清空所有关联数据） =====
  const handleDelete = async () => {
    setActionLoading(true);
    try {
      if (hasAccount) {
        await api.deleteEmailAccount(email.email_account_id!);
        toast.success(`「${email.address}」已彻底删除（含关联别名、绑定、日志等）`);
      } else {
        await api.deleteUsableEmail(email.id);
        toast.success(`「${email.address}」已彻底删除`);
      }
      refreshAccounts();
      refreshEmails();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
      setActionMode(null);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
    >
      <Card
        data-selected={selected || undefined}
        onClick={onClick}
        className={`block py-0 cursor-pointer hover:border-gh-text-muted data-[selected]:border-gh-accent data-[selected]:bg-gh-accent/5 p-3 ${isInactive ? "opacity-60" : ""}`}
      >
        <div className="flex items-start gap-2">
          {onToggleBulkSelect ? (
            <div className="shrink-0 pt-1" onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={!!selectedForBulk}
                onCheckedChange={() => onToggleBulkSelect()}
                title="选择此邮箱用于批量操作"
                className="gap-0"
              />
            </div>
          ) : null}
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-gh-canvas-inset border border-gh-border"
            style={{
              background: (email.group?.color || "#58a6ff") + "20",
              color: email.group?.color || "#58a6ff",
            }}
          >
            <EmailProviderIcon
              provider={email.provider}
              address={email.address}
              kind={email.kind}
              size="sm"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1 min-w-0">
              <span className="text-sm text-gh-text font-medium truncate">{cardName}</span>
              {email.status !== "active" && (
                <span className="text-[10px] text-gh-text-secondary shrink-0">{email.status}</span>
              )}
            </div>
            <button
              onClick={handleCopy}
              className="text-xs text-gh-text-muted truncate max-w-full hover:text-gh-accent transition-colors group inline-flex items-center gap-1"
            >
              <span className="text-[11px] text-gh-accent shrink-0">{kindLabel}</span>
              <span className="truncate">{email.address}</span>
              {copied ? (
                <IconCheck size={12} className="shrink-0 text-gh-success" />
              ) : (
                <IconCopy
                  size={12}
                  className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                />
              )}
            </button>
          </div>
        </div>

        {/* 凭证状态: 引用块样式 (左竖线 + 底色), 有效绿 / 失效红; 失效可点击直接刷新 */}
        {credState !== "none" && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={credState === "invalid" && hasAccount ? handleRefresh : undefined}
            className={`mt-2 flex items-center gap-1.5 rounded-r-md border-l-2 py-1 pl-2 pr-1.5 text-[11px] font-medium ${
              credState === "valid"
                ? "border-gh-success bg-gh-success/5 text-gh-success"
                : "border-gh-danger bg-gh-danger/5 text-gh-danger"
            } ${credState === "invalid" && hasAccount ? "cursor-pointer hover:bg-gh-danger/10" : ""}`}
            title={
              credState === "valid"
                ? `凭证有效 — 最近刷新 ${account?.last_refresh_at || "—"}`
                : `凭证失效 — 刷新失败于 ${account?.refresh_failed_at || "—"}，点击可重新刷新`
            }
          >
            <span
              className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                credState === "valid" ? "bg-gh-success" : "bg-gh-danger"
              }`}
            />
            <span className="shrink-0">{credState === "valid" ? "凭证有效" : "凭证失效"}</span>
            <span className="ml-auto truncate text-[10px] font-normal opacity-70">
              {credState === "valid"
                ? account?.last_refresh_at
                  ? `刷新于 ${formatRelativeTime(account.last_refresh_at)}`
                  : ""
                : account?.refresh_failed_at
                  ? `失败于 ${formatRelativeTime(account.refresh_failed_at)}`
                  : "点击刷新"}
            </span>
          </motion.div>
        )}

        {aliases.length > 0 && (
          <div className="mt-2 pl-11">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAliasesExpanded((value: boolean) => !value);
              }}
              className="text-[11px] text-gh-text-secondary hover:text-gh-accent transition-colors"
            >
              {aliasesExpanded ? "收起别名邮箱" : `展开 ${aliases.length} 个别名邮箱`}
            </button>
            {aliasesExpanded && (
              <div className="mt-1.5 space-y-1">
                {aliases.map((aliasEmail: UsableEmail) => (
                  <button
                    type="button"
                    key={aliasEmail.id}
                    onClick={(e) => handleCopyAlias(e, aliasEmail.address)}
                    className="flex items-center gap-1.5 text-xs text-gh-text-muted hover:text-gh-accent transition-colors min-w-0"
                    title="点击复制别名邮箱"
                  >
                    <span className="shrink-0 text-gh-text-secondary">#</span>
                    <span className="font-mono truncate">{aliasEmail.address}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {email.tags && email.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {email.tags.map((t) => (
              <Badge variant="outline" key={t.id} style={tint(t.color)}>
                {t.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-3 pt-2 border-t border-gh-border/60">
          <div className="min-w-0 text-[11px] text-gh-text-secondary">
            <span
              className="flex items-center gap-1 truncate"
              title={`添加时间：${createdTimeLabel}`}
            >
              <IconClock size={10} /> 添加于 {createdTimeLabel}
            </span>
            <span className="block truncate pl-3.5 text-[10px] text-gh-text-muted">
              刷新 {refreshTimeLabel || "—"}
            </span>
          </div>
          <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={handleGetCode}
              disabled={loadingCode}
              className="p-1 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors disabled:opacity-50"
              title={loadingCode ? "正在等待新邮件..." : "获取验证码"}
            >
              {loadingCode ? (
                <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="3"
                    className="opacity-25"
                  />
                  <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
                </svg>
              ) : (
                <IconCode size={13} />
              )}
            </button>
            {hasAccount && onRefreshAccount ? (
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="p-1 rounded-md text-gh-text-muted hover:text-gh-accent hover:bg-gh-accent/10 transition-colors disabled:opacity-50"
                title="刷新 Token"
              >
                {refreshing ? (
                  <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                    <circle
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="opacity-25"
                    />
                    <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
                  </svg>
                ) : (
                  <IconRefresh size={13} />
                )}
              </button>
            ) : null}
            <button
              onClick={onSettings}
              className="p-1 rounded-md text-gh-text-muted hover:text-gh-text hover:bg-gh-border/50 transition-colors"
              title="设置"
            >
              <IconSettings size={13} />
            </button>
            {/* 根据状态显示不同操作按钮 */}
            {isInactive ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActionMode("activate");
                }}
                className="p-1 rounded-md text-gh-text-muted hover:text-green-400 hover:bg-green-400/10 transition-colors"
                title="启用 — 恢复为活跃状态"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </button>
            ) : (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setActionMode("deactivate");
                  }}
                  className="p-1 rounded-md text-gh-text-muted hover:text-gh-warning hover:bg-gh-warning/10 transition-colors"
                  title="停用 — 保留数据，可重新启用"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setActionMode("delete");
                  }}
                  className="p-1 rounded-md text-gh-text-muted hover:text-red-400 hover:bg-red-400/10 transition-colors"
                  title="删除 — 彻底清除所有关联数据，不可恢复"
                >
                  <IconTrash size={13} />
                </button>
              </>
            )}
          </div>
        </div>
      </Card>

      {/* 启用确认 */}
      <ConfirmDialog
        open={actionMode === "activate"}
        title="启用邮箱"
        description={`确定启用邮箱「${email.address}」吗？将恢复为活跃状态。`}
        confirmLabel="启用"
        onConfirm={handleActivate}
        onOpenChange={(open) => {
          if (!open) setActionMode(null);
        }}
      />

      {/* 停用确认 */}
      <ConfirmDialog
        open={actionMode === "deactivate"}
        title="停用邮箱"
        description={`确定停用邮箱「${email.address}」吗？\n\n数据将保留在数据库中，可随时重新启用。关联别名、绑定等不会丢失。`}
        confirmLabel="停用"
        onConfirm={handleDeactivate}
        onOpenChange={(open) => {
          if (!open) setActionMode(null);
        }}
      />

      {/* 删除确认 — 强调不可逆 */}
      <ConfirmDialog
        open={actionMode === "delete"}
        title="彻底删除邮箱"
        description={`确定要彻底删除「${email.address}」吗？\n\n警告：此操作不可撤销！将强制删除以下所有关联数据：\n邮箱账户及所有别名\n平台绑定记录\n邮箱池条目\n验证码读取记录\n刷新日志\n标签关联`}
        confirmLabel="彻底删除"
        onConfirm={handleDelete}
        onOpenChange={(open) => {
          if (!open) setActionMode(null);
        }}
      />
    </motion.div>
  );
};

interface DetailMessage {
  id: number | string;
  from_address: string;
  from_email?: string;
  recipient_address?: string;
  /** 收件人命中邮箱账号下的主邮箱/别名时的地址; other 表示未命中 */
  recipient_kind?: "primary" | "alias" | "other";
  subject: string;
  text: string;
  html?: string;
  verification_code?: string | null;
  received_at?: string;
  created_at?: string;
  /** 来源文件夹: junk = 垃圾邮件箱 (前端显示"垃圾邮件"标签) */
  folder?: string;
}

interface VerificationCodeItem {
  message_id: string;
  code: string;
}

interface VerificationLinkItem {
  message_id: string;
  url: string;
}

/** 归一化投递地址: 小写 + 去 +tag, Gmail 去点 (与后端 delivery 规则一致)。 */
function normalizeDeliveryAddress(value: string): string {
  const raw = value.trim().toLowerCase();
  if (!raw.includes("@")) return raw;
  const at = raw.lastIndexOf("@");
  let local = raw.slice(0, at);
  const domain = raw.slice(at + 1);
  if (local.includes("+")) local = local.slice(0, local.indexOf("+"));
  const normalizedLocal =
    domain === "gmail.com" || domain === "googlemail.com" ? local.replace(/\./g, "") : local;
  return `${normalizedLocal}@${domain === "googlemail.com" ? "gmail.com" : domain}`;
}

/** 从收件人原始串中提取所有邮箱地址。 */
function recipientAddresses(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) ?? [];
}

/**
 * 通过目标收件人邮箱判断该邮件投递到账号下的哪个地址:
 * 命中别名 → alias, 命中主邮箱 → primary, 未命中 → other。
 */
function resolveRecipientKind(
  recipient: string | undefined,
  usableEmails: Array<{ address: string; kind: string }>,
): { kind: "primary" | "alias" | "other"; address: string } | null {
  if (!recipient) return null;
  const addresses = recipientAddresses(recipient);
  if (addresses.length === 0) return null;
  for (const addr of addresses) {
    const normalized = normalizeDeliveryAddress(addr);
    const hit = usableEmails.find(
      (email) => normalizeDeliveryAddress(email.address) === normalized,
    );
    if (hit) {
      return {
        kind: hit.kind === "primary" ? "primary" : hit.kind === "alias" ? "alias" : "other",
        address: hit.address,
      };
    }
  }
  return { kind: "other", address: addresses[0] };
}

function mapStoredMessages(
  messages: StoredEmailMessage[],
  usableEmails: Array<{ address: string; kind: string }>,
): DetailMessage[] {
  return messages.map((message: StoredEmailMessage) => ({
    id: message.id,
    from_address: message.from_address || "—",
    from_email: message.from_email || "",
    recipient_address: message.recipient_address || "",
    recipient_kind: resolveRecipientKind(message.recipient_address, usableEmails)?.kind,
    subject: message.subject || "(无主题)",
    text: message.body || "",
    html: message.body_html || "",
    verification_code: message.verification_code,
    received_at: message.received_at || message.created_at || "",
    created_at: message.created_at,
    folder: message.folder || "inbox",
  }));
}

function newestHistoryMatches(matches: VerificationMatch[]): VerificationMatch[] {
  return [...matches].reverse();
}

function mapCodeItems(matches: VerificationMatch[]): VerificationCodeItem[] {
  return newestHistoryMatches(matches)
    .filter((match: VerificationMatch) => !!match.code)
    .map((match: VerificationMatch, index: number) => ({
      message_id: `v_${index}`,
      code: match.code || "",
    }));
}

function mapLinkItems(matches: VerificationMatch[]): VerificationLinkItem[] {
  return newestHistoryMatches(matches)
    .filter((match: VerificationMatch) => !!match.link)
    .map((match: VerificationMatch, index: number) => ({
      message_id: `v_${index}`,
      url: match.link || "",
    }));
}

// ========== 右侧：邮件详情 ==========
const EmailDetail: React.FC<{ email: UsableEmail | null }> = ({ email }) => {
  const { accounts } = useApp();

  const [messages, setMessages] = React.useState<DetailMessage[]>([]);
  const [messageTotal, setMessageTotal] = React.useState(0);
  const [codes, setCodes] = React.useState<VerificationCodeItem[]>([]);
  const [links, setLinks] = React.useState<VerificationLinkItem[]>([]);
  const [bindings, setBindings] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false); // subtle indicator for background fetch
  const [lastRefreshed, setLastRefreshed] = React.useState<Date | null>(null);
  const [elapsed, setElapsed] = React.useState("");
  const [tab, setTab] = React.useState<"messages" | "verify" | "bindings">("messages");
  const [fetching, setFetching] = React.useState(false);
  const [fetchResult, setFetchResult] = React.useState<string | null>(null);
  // Guard against race conditions when rapidly switching emails
  const activeLoadIdRef = React.useRef<number | null>(null);

  const account = (accounts || []).find((a) => a.id === email?.email_account_id);
  const aliases = account?.usable_emails.filter((u) => u.kind === "alias") || [];
  const hasIMAP = !!email?.email_account_id;

  const handleCopyAlias = (address: string): void => {
    void copyText(
      address,
      () => toast.success("已复制别名邮箱"),
      () => toast.error("复制失败，请手动复制"),
    );
  };

  const loadData = React.useCallback(
    async (showSpinner = true) => {
      if (!email) return;
      const emailId: number = email.id;
      activeLoadIdRef.current = emailId;
      if (showSpinner) setLoading(true);
      else setSyncing(true);
      try {
        if (email.kind === "temp") {
          const [m, c, l] = await Promise.all([
            api.tempMessages(email.id),
            api.tempCodes(email.id),
            api.tempLinks(email.id),
          ]);
          if (activeLoadIdRef.current !== emailId) return;
          setMessages(m);
          setMessageTotal(m.length);
          setCodes(c);
          setLinks(l);
        } else if (hasIMAP) {
          const [messagePage, verifyRes] = await Promise.all([
            api
              .getMessagesPage(email.id, MESSAGE_PAGE_SIZE, 0)
              .catch((): EmailMessagesPage => ({ messages: [], total: 0 })),
            api.verificationHistory(email.id).catch(() => ({ matches: [] as VerificationMatch[] })),
          ]);
          if (activeLoadIdRef.current !== emailId) return;
          setMessages(mapStoredMessages(messagePage.messages, account?.usable_emails ?? []));
          setMessageTotal(messagePage.total);
          setCodes(mapCodeItems(verifyRes.matches));
          setLinks(mapLinkItems(verifyRes.matches));
        } else {
          if (activeLoadIdRef.current !== emailId) return;
          setMessages([]);
          setMessageTotal(0);
          setCodes([]);
          setLinks([]);
        }
        const b = await api.listBindings(email.id);
        if (activeLoadIdRef.current !== emailId) return;
        setBindings(b);
        setLastRefreshed(new Date());
      } catch (err: any) {
        if (activeLoadIdRef.current !== emailId) return;
        console.error(err);
        toast.error(err?.message || "加载失败");
      } finally {
        if (activeLoadIdRef.current === emailId) {
          setLoading(false);
          setSyncing(false);
        }
      }
    },
    [email, hasIMAP],
  );

  const loadMoreMessages = React.useCallback(async () => {
    if (!email || !hasIMAP || loadingMore) return;
    const emailId: number = email.id;
    setLoadingMore(true);
    try {
      const page = await api.getMessagesPage(emailId, MESSAGE_PAGE_SIZE, messages.length);
      if (activeLoadIdRef.current !== emailId) return;
      setMessages((current: DetailMessage[]) => [
        ...current,
        ...mapStoredMessages(page.messages, account?.usable_emails ?? []),
      ]);
      setMessageTotal(page.total);
    } catch (err: any) {
      if (activeLoadIdRef.current !== emailId) return;
      toast.error(err?.message || "加载更多邮件失败");
    } finally {
      if (activeLoadIdRef.current === emailId) {
        setLoadingMore(false);
      }
    }
  }, [email, hasIMAP, loadingMore, messages.length]);

  // 手动触发 IMAP 拉取
  const handleFetchEmails = async () => {
    if (!email || !hasIMAP) return;
    const emailId: number = email.id;
    activeLoadIdRef.current = emailId;
    setFetching(true);
    setFetchResult(null);
    setSyncing(true);
    try {
      const res = await api.fetchEmails(email.id);
      if (activeLoadIdRef.current !== emailId) return;
      const error = res.error || "";
      if (error) {
        toast.error(`拉取失败: ${error}`);
        setFetchResult(`失败: ${error}`);
      } else if (res.messages_stored === 0) {
        setFetchResult("已是最新");
      } else {
        toast.success(`拉取完成: ${res.messages_stored} 封新邮件, ${res.codes_found} 个验证码`);
        setFetchResult(`${res.messages_stored} 封新邮件, ${res.codes_found} 个验证码`);
        // Reload data without spinner to merge new messages into display
        setTimeout(() => loadData(false), 300);
      }
    } catch (err: any) {
      if (activeLoadIdRef.current !== emailId) return;
      toast.error(`网络错误: ${err.message}`);
      setFetchResult(`失败: ${err.message}`);
    } finally {
      if (activeLoadIdRef.current === emailId) {
        setFetching(false);
        setSyncing(false);
      }
    }
  };

  const fetchTriggeredRef = React.useRef<number | null>(null);

  useEffect(() => {
    if (!email) return;
    // Clear previous email's data immediately to avoid showing stale content
    setMessages([]);
    setMessageTotal(0);
    setCodes([]);
    setLinks([]);
    setBindings([]);
    setFetchResult(null);
    // Cache-first: load immediately with spinner (first load), then background sync
    loadData(true);
    // Auto-trigger IMAP fetch to get latest emails (each email only once per selection)
    if (hasIMAP && fetchTriggeredRef.current !== email.id) {
      fetchTriggeredRef.current = email.id;
      setTimeout(() => handleFetchEmails(), 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  // 更新 "X 秒前" 显示
  useEffect(() => {
    if (!lastRefreshed) {
      setElapsed("");
      return;
    }
    const update = () => {
      const diff = Math.floor((Date.now() - lastRefreshed.getTime()) / 1000);
      if (diff < 5) setElapsed("刚刚");
      else if (diff < 60) setElapsed(`${diff}秒前`);
      else if (diff < 3600) setElapsed(`${Math.floor(diff / 60)}分钟前`);
      else setElapsed(`${Math.floor(diff / 3600)}小时前`);
    };
    update();
    const timer = setInterval(update, 10000);
    return () => clearInterval(timer);
  }, [lastRefreshed]);

  if (!email) {
    return (
      <div className="flex-1 flex items-center justify-center text-gh-text-secondary text-sm">
        <div className="text-center">
          <IconMail size={48} className="mx-auto mb-3 opacity-30" />
          <div>选择一个邮箱查看详情</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      {/* 头部信息 */}
      <motion.div
        key={email.id}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="px-6 py-4 border-b border-gh-border bg-gradient-to-r from-gh-canvas-subtle to-gh-canvas"
      >
        <div className="flex items-start gap-3">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 bg-gh-canvas-inset border border-gh-border"
            style={{
              background: (email.group?.color || "#58a6ff") + "20",
              color: email.group?.color || "#58a6ff",
            }}
          >
            <EmailProviderIcon
              provider={email.provider}
              address={email.address}
              kind={email.kind}
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-gh-text truncate">
                {email.label || email.address}
              </h2>
              <Badge
                variant="outline"
                style={tint(
                  email.kind === "primary"
                    ? "#58a6ff"
                    : email.kind === "alias"
                      ? "#a371f7"
                      : email.kind === "temp"
                        ? "#f0883e"
                        : "#6e7681",
                )}
              >
                {email.kind === "primary"
                  ? "主邮箱"
                  : email.kind === "alias"
                    ? "别名"
                    : email.kind === "temp"
                      ? "临时"
                      : "自定义"}
              </Badge>
              {email.status === "active" ? (
                <Badge variant="outline" style={tint("#3fb950")}>
                  活跃
                </Badge>
              ) : (
                <Badge variant="outline" style={tint("#6e7681")}>
                  {email.status}
                </Badge>
              )}
            </div>
            <div className="text-sm text-gh-text-muted font-mono mt-0.5">{email.address}</div>
            {email.group && (
              <div className="flex items-center gap-1 mt-1 text-xs text-gh-text-secondary">
                <div className="w-2 h-2 rounded-xs" style={{ background: email.group.color }} />
                {email.group.name}
              </div>
            )}
          </div>
        </div>

        {account && (
          <div className="mt-3 pt-3 border-t border-gh-border/60 flex items-center gap-2 text-xs text-gh-text-secondary flex-wrap">
            <IconUser size={12} />
            <span>
              关联账户：<span className="text-gh-text">{account.display_name}</span>
            </span>
            <span>·</span>
            <span>{account.provider}</span>
            {aliases.length > 0 && (
              <>
                <span>·</span>
                <span>{aliases.length} 个别名</span>
              </>
            )}
            <div className="flex-1" />
            {elapsed && (
              <span className="text-[11px] text-gh-text-secondary whitespace-nowrap">
                <IconClock size={10} className="inline mr-1" />
                {elapsed}
              </span>
            )}
            {fetchResult && <span className="text-xs text-gh-text-muted">{fetchResult}</span>}
          </div>
        )}

        {/* 别名列表 */}
        {aliases.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {aliases.map((a) => (
              <button
                type="button"
                key={a.id}
                onClick={() => handleCopyAlias(a.address)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-gh-canvas-inset border border-gh-border text-xs text-gh-text-muted hover:text-gh-accent hover:border-gh-accent/40 transition-colors"
                title="点击复制别名邮箱"
              >
                <span className="text-gh-text-secondary">#</span>
                <span className="font-mono">{a.address}</span>
              </button>
            ))}
          </div>
        )}
      </motion.div>

      {/* Tabs */}
      <div className="sticky top-0 z-10 flex items-center gap-1 px-6 border-b border-gh-border bg-gh-canvas-subtle/40 backdrop-blur-xs">
        {[
          { k: "messages", label: "邮件", icon: IconMail, count: messages.length },
          { k: "verify", label: "验证码/链接", icon: IconKey, count: codes.length + links.length },
          { k: "bindings", label: "平台绑定", icon: IconLink, count: bindings.length },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k as any)}
            className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === t.k
                ? "border-gh-accent text-gh-accent"
                : "border-transparent text-gh-text-muted hover:text-gh-text"
            }`}
          >
            <t.icon size={13} />
            {t.label}
            {t.count > 0 && (
              <span className="ml-1 px-1.5 py-0 text-[10px] rounded-full bg-gh-border/50 tabular-nums">
                {t.count}
              </span>
            )}
          </button>
        ))}
        {/* 刷新按钮 */}
        <div className="flex-1" />
        <div className="flex items-center gap-2 pr-2">
          <button
            onClick={() => {
              if (hasIMAP) handleFetchEmails();
              else loadData();
            }}
            disabled={loading || fetching}
            className="px-2 py-1 rounded-sm text-xs text-gh-accent bg-gh-accent/10 border border-gh-accent/20 hover:bg-gh-accent/20 transition-colors disabled:opacity-50 flex items-center gap-1"
            title={hasIMAP ? "从 IMAP 拉取最新邮件并存入数据库" : "刷新视图"}
          >
            {loading || fetching ? (
              <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24" fill="none">
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="opacity-25"
                />
                <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
              </svg>
            ) : (
              <IconRefresh size={12} />
            )}
            {hasIMAP ? "拉取" : "刷新"}
          </button>
        </div>
      </div>

      {/* Content */}
      {/* Custom scrollbar styles */}
      <style>{`
        .email-detail-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
        .email-detail-scroll::-webkit-scrollbar-track { background: transparent; }
        .email-detail-scroll::-webkit-scrollbar-thumb { background: #30363d; border-radius: 3px; }
        .email-detail-scroll::-webkit-scrollbar-thumb:hover { background: #484f58; }
        .email-detail-scroll::-webkit-scrollbar-corner { background: transparent; }
        /* Firefox */
        .email-detail-scroll { scrollbar-width: thin; scrollbar-color: #30363d transparent; }
      `}</style>
      <div className="flex-1 overflow-y-auto p-6 email-detail-scroll">
        {/* Subtle syncing indicator */}
        {syncing && (
          <div className="mb-3 flex items-center gap-2 text-xs text-gh-accent/70">
            <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24" fill="none">
              <circle
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="3"
                className="opacity-25"
              />
              <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
            </svg>
            正在同步最新邮件…
          </div>
        )}
        <AnimatePresence mode="wait">
          {loading && messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gh-text-secondary">
              <svg
                className="animate-spin h-8 w-8 mb-3 text-gh-accent"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="opacity-25"
                />
                <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
              </svg>
              <span className="text-sm">正在加载邮件数据…</span>
            </div>
          ) : tab === "messages" ? (
            <MessagesTab
              messages={messages}
              total={messageTotal}
              loadingMore={loadingMore}
              onLoadMore={hasIMAP && messages.length < messageTotal ? loadMoreMessages : undefined}
            />
          ) : tab === "verify" ? (
            <VerifyTab codes={codes} links={links} />
          ) : (
            <BindingsTab
              bindings={bindings}
              emailId={email.id}
              onChanged={() => void loadData(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

const MessagesTab: React.FC<{
  messages: DetailMessage[];
  total: number;
  loadingMore: boolean;
  onLoadMore?: () => void;
}> = ({ messages, total, loadingMore, onLoadMore }) => {
  const [expandedId, setExpandedId] = React.useState<string | number | null>(null);
  const [darkMode, setDarkMode] = React.useState(true);
  if (messages.length === 0) {
    return <div className="text-center py-12 text-gh-text-secondary text-sm">暂无邮件</div>;
  }
  return (
    <>
      {/* Dark-mode override for email HTML bodies */}
      {darkMode && (
        <style>{`
        .email-body-dark, .email-body-dark * { color-scheme: dark !important; }
        .email-body-dark { color: #c9d1d9 !important; background-color: #0d1117 !important; }
        .email-body-dark a, .email-body-dark a:link, .email-body-dark a:visited { color: #58a6ff !important; }
        .email-body-dark table, .email-body-dark td, .email-body-dark th, .email-body-dark tr,
        .email-body-dark tbody, .email-body-dark thead, .email-body-dark div, .email-body-dark p,
        .email-body-dark span, .email-body-dark h1, .email-body-dark h2, .email-body-dark h3,
        .email-body-dark h4, .email-body-dark h5, .email-body-dark h6, .email-body-dark li,
        .email-body-dark dl, .email-body-dark dt, .email-body-dark dd, .email-body-dark section,
        .email-body-dark article, .email-body-dark header, .email-body-dark footer {
          background-color: transparent !important; color: #c9d1d9 !important; border-color: #30363d !important;
        }
        .email-body-dark img { filter: brightness(0.85) contrast(0.9) !important; }
        .email-body-dark hr { border-color: #30363d !important; }
        .email-body-dark blockquote { border-left-color: #30363d !important; color: #8b949e !important; }
        .email-body-dark code, .email-body-dark pre { background-color: #161b22 !important; color: #c9d1d9 !important; border-color: #30363d !important; }
        .email-body-dark input, .email-body-dark textarea, .email-body-dark button, .email-body-dark select { background-color: #161b22 !important; color: #c9d1d9 !important; border-color: #30363d !important; }
      `}</style>
      )}
      <div className="space-y-1.5">
        {/* Dark mode toggle */}
        <div className="flex items-center justify-end mb-1">
          {total > messages.length && (
            <span className="mr-auto text-xs text-gh-text-secondary">
              已加载 {messages.length}/{total}
            </span>
          )}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs transition-colors ${
              darkMode
                ? "bg-gh-accent/10 text-gh-accent border border-gh-accent/20"
                : "bg-gh-canvas-inset text-gh-text-muted border border-gh-border hover:text-gh-text"
            }`}
            title={darkMode ? "关闭邮件暗色模式" : "开启邮件暗色模式"}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {darkMode ? (
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </>
              )}
            </svg>
            暗色模式
          </button>
        </div>
        {messages.map((m, i) => {
          const isExpanded = expandedId === m.id;
          const timeValue = m.received_at || m.created_at || "";
          const timeLabel = timeValue ? formatRelativeTime(timeValue) : "";
          const preview = getMessagePreview(m.text);
          return (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i, 8) * 0.015 }}
              onClick={() => setExpandedId(isExpanded ? null : m.id)}
              className={`rounded-lg border transition-all cursor-pointer ${
                isExpanded
                  ? "border-gh-accent/40 bg-gh-canvas shadow-xs"
                  : "border-gh-border/60 bg-gh-canvas-subtle hover:border-gh-text-muted hover:bg-gh-canvas"
              }`}
            >
              {/* Compact card header — always visible */}
              <div className="flex items-center gap-3 px-3 py-2.5">
                <div
                  title={m.from_address || "未知发件人"}
                  aria-label={m.from_address || "未知发件人"}
                >
                  <PlatformLogo name={m.from_address} size="sm" className="w-9 h-9" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex-1 min-w-0 font-medium truncate ${isExpanded ? "text-gh-accent" : "text-gh-text"}`}
                    >
                      {m.subject || "(无主题)"}
                    </div>
                    {m.folder === "junk" && (
                      <span
                        title="该邮件来自垃圾邮件箱"
                        className="inline-flex shrink-0 items-center rounded-sm px-1 py-px text-[10px] font-medium bg-[#d29922]/15 text-[#d29922]"
                      >
                        垃圾邮件
                      </span>
                    )}
                    {m.verification_code && (
                      <button
                        type="button"
                        aria-label={`复制验证码 ${m.verification_code}`}
                        title="点击复制验证码"
                        onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
                          event.stopPropagation();
                          void copyText(
                            m.verification_code || "",
                            () => toast.success("验证码已复制"),
                            () => toast.error("验证码复制失败，请手动复制"),
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-gh-accent/30 bg-gh-accent/10 px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-gh-accent transition-colors hover:border-gh-accent hover:bg-gh-accent/20 focus:outline-hidden focus:ring-2 focus:ring-gh-accent/50 cursor-pointer shrink-0"
                      >
                        {m.verification_code}
                        <IconCopy size={11} aria-hidden="true" />
                      </button>
                    )}
                    {timeLabel && (
                      <span className="text-[10px] text-gh-text-secondary whitespace-nowrap shrink-0">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                  {!isExpanded && (
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-gh-text-secondary">
                      {m.recipient_kind && (
                        <span
                          className={`inline-flex shrink-0 items-center rounded-sm px-1 py-px text-[10px] font-medium ${
                            m.recipient_kind === "alias"
                              ? "bg-[#a371f7]/15 text-[#a371f7]"
                              : m.recipient_kind === "primary"
                                ? "bg-[#58a6ff]/15 text-[#58a6ff]"
                                : "bg-gh-border/40 text-gh-text-muted"
                          }`}
                          title="该邮件投递到的邮箱类型 (按收件人地址判定)"
                        >
                          {m.recipient_kind === "alias"
                            ? "别名"
                            : m.recipient_kind === "primary"
                              ? "主邮箱"
                              : "其他"}
                        </span>
                      )}
                      <span className="truncate">{preview || "(无正文)"}</span>
                    </div>
                  )}
                </div>
                <svg
                  className={`w-4 h-4 text-gh-text-muted shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </div>
              {/* Expanded body */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div
                      className="px-3 pb-3 pt-0 border-t border-gh-border/40 mx-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(m.from_email || m.recipient_address) && (
                        <div className="mt-3 flex flex-col gap-1 text-xs text-gh-text-secondary">
                          {m.from_email && (
                            <div className="flex items-center gap-1.5">
                              <IconUser size={11} className="shrink-0" />
                              <span className="truncate">
                                发件人：
                                <span className="text-gh-text font-mono">{m.from_email}</span>
                              </span>
                            </div>
                          )}
                          {m.recipient_address && (
                            <div className="flex items-center gap-1.5">
                              <IconMail size={11} className="shrink-0" />
                              <span className="truncate">
                                收件人：
                                <span className="font-mono text-gh-text">
                                  {m.recipient_address}
                                </span>
                              </span>
                              {m.recipient_kind && (
                                <span
                                  className={`inline-flex shrink-0 items-center rounded-sm px-1 py-px text-[10px] font-medium ${
                                    m.recipient_kind === "alias"
                                      ? "bg-[#a371f7]/15 text-[#a371f7]"
                                      : m.recipient_kind === "primary"
                                        ? "bg-[#58a6ff]/15 text-[#58a6ff]"
                                        : "bg-gh-border/40 text-gh-text-muted"
                                  }`}
                                >
                                  {m.recipient_kind === "alias"
                                    ? "别名邮箱"
                                    : m.recipient_kind === "primary"
                                      ? "主邮箱"
                                      : "其他地址"}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                      <div className="mt-3 text-sm text-gh-text leading-relaxed break-words font-sans bg-gh-canvas-inset rounded-lg p-3 max-h-96 overflow-y-auto">
                        {m.html ? (
                          <div
                            className={darkMode ? "email-body-dark" : ""}
                            style={EMAIL_BODY_STYLE}
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(m.html) }}
                          />
                        ) : looksLikeHtml(m.text) ? (
                          <div
                            className={darkMode ? "email-body-dark" : ""}
                            style={EMAIL_BODY_STYLE}
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(m.text) }}
                          />
                        ) : (
                          <div className="whitespace-pre-wrap">{m.text || "(无正文)"}</div>
                        )}
                      </div>
                      {m.received_at && (
                        <div className="mt-2 text-[11px] text-gh-text-secondary flex items-center gap-1">
                          <IconClock size={10} />
                          收到时间: {formatDateTimeFull(m.received_at)}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
        {onLoadMore && messages.length < total && (
          <div className="flex justify-center pt-3">
            <Button disabled={loadingMore} variant="ghost" size="sm" onClick={onLoadMore}>
              {loadingMore && <Spin size="sm" />}
              加载更多邮件 ({total - messages.length})
            </Button>
          </div>
        )}
      </div>
    </>
  );
};

/** Deterministic color from string for avatar backgrounds */
function getMessagePreview(text: string): string {
  return text
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePoolEntries(response: any): any[] {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.entries)) return response.entries;
  return [];
}

function getPoolEntryUsableEmailId(entry: any): number | null {
  const raw = entry?.usable_email?.id ?? entry?.usable_email_id;
  const id = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(id) ? id : null;
}

function getPoolEmailIdSet(response: any): Set<number> {
  const ids = normalizePoolEntries(response)
    .map(getPoolEntryUsableEmailId)
    .filter((id): id is number => id !== null);
  return new Set(ids);
}

const VerifyTab: React.FC<{ codes: any[]; links: any[] }> = ({ codes, links }) => {
  if (codes.length === 0 && links.length === 0) {
    return <div className="text-center py-12 text-gh-text-secondary text-sm">暂无验证码或链接</div>;
  }
  return (
    <div className="space-y-4">
      {codes.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gh-text-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <IconKey size={12} /> 验证码 ({codes.length})
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {codes.map((c) => (
              <button
                key={c.message_id}
                onClick={async () => {
                  const copied = await copyToClipboard(c.code);
                  toast[copied ? "success" : "error"](
                    copied ? "验证码已复制" : "验证码复制失败，请手动复制",
                  );
                }}
                className="px-3 py-2.5 rounded-lg border border-gh-border bg-gh-canvas-subtle hover:border-gh-accent hover:bg-gh-accent/5 transition-colors text-left"
              >
                <div className="text-xs text-gh-text-secondary mb-0.5">CODE</div>
                <div className="text-lg font-mono font-bold text-gh-accent tracking-wider">
                  {c.code}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
      {links.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gh-text-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <IconLink size={12} /> 验证链接 ({links.length})
          </h4>
          <div className="space-y-2">
            {links.map((l) => (
              <a
                key={l.message_id}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="block px-3 py-2 rounded-lg border border-gh-border bg-gh-canvas-subtle hover:border-gh-accent hover:bg-gh-accent/5 transition-colors"
              >
                <div className="text-xs text-gh-text-secondary mb-0.5">LINK</div>
                <div className="text-xs font-mono text-gh-accent truncate">{l.url}</div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const BindingsTab: React.FC<{
  bindings: any[];
  emailId: number;
  onChanged?: () => void;
}> = ({ bindings, emailId, onChanged }) => {
  const { platforms, refreshEmails } = useApp();

  const [showBind, setShowBind] = useState(false);
  const [selPlatform, setSelPlatform] = useState<number | "">("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<string | null>(null);
  const selectedPlatform =
    typeof selPlatform === "number"
      ? platforms.find((platform) => platform.id === selPlatform)
      : null;

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setAnalyzeResult(null);
    try {
      const results = await api.analyzeEmailPlatforms(emailId);
      if (results.length === 0) {
        toast.info("未发现可绑定的平台（仅识别已配置识别规则的平台）");
        setAnalyzeResult("未发现可绑定平台（请在「平台 → 智能识别」里配置规则）");
        return;
      }
      const bound = results.filter((r) => r.bindings_created > 0);
      toast[bound.length > 0 ? "success" : "info"](
        bound.length > 0 ? `已自动绑定 ${bound.length} 个平台` : "平台均已绑定过",
      );
      setAnalyzeResult(results.map((r) => `${r.platform}（${r.message_count} 封邮件）`).join("、"));
      onChanged?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "分析邮件失败");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleBind = async () => {
    if (typeof selPlatform !== "number") return;
    try {
      await api.createBinding(emailId, selPlatform);
      toast.success("已绑定平台");
      setShowBind(false);
      setSelPlatform("");
      refreshEmails();
      onChanged?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "平台绑定失败");
    }
  };

  const statusColors: Record<string, string> = {
    active: "#3fb950",
    pending_verification: "#d29922",
    risk: "#f85149",
    disabled: "#6e7681",
    archived: "#6e7681",
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-gh-text">平台绑定</h4>
        <div className="flex items-center gap-2">
          <Button
            disabled={analyzing}
            size="sm"
            variant="outline"
            onClick={() => void handleAnalyze()}
            title="按已配置的识别规则分析该邮箱的历史邮件，自动创建并绑定命中的平台"
          >
            {analyzing && <Spin size="sm" />}
            <IconSearch size={12} /> 分析邮件并绑定
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowBind(true)}>
            <IconPlus size={12} /> 绑定平台
          </Button>
        </div>
      </div>

      {analyzeResult && (
        <div className="mb-3 rounded-lg border border-gh-accent/30 bg-gh-accent/10 px-3 py-2 text-xs text-gh-text">
          已自动识别并绑定：{analyzeResult}
        </div>
      )}

      {bindings.length === 0 ? (
        <div className="text-center py-12 text-gh-text-secondary text-sm">
          暂无绑定
          <div className="mt-2">
            <Button size="sm" variant="ghost" onClick={() => setShowBind(true)}>
              <IconPlus size={12} /> 绑定第一个平台
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {bindings.map((b) => (
            <div
              key={b.id}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gh-border bg-gh-canvas-subtle"
            >
              <PlatformLogo name={b.platform.name} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gh-text">{b.platform.name}</div>
                {b.notes && (
                  <div className="text-xs text-gh-text-secondary truncate">{b.notes}</div>
                )}
              </div>
              <Badge variant="outline" style={tint(statusColors[b.status])}>
                {b.status === "active"
                  ? "活跃"
                  : b.status === "pending_verification"
                    ? "待验证"
                    : b.status}
              </Badge>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={showBind}
        onOpenChange={(open) => {
          if (!open) setShowBind(false);
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>绑定平台</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <OptionSelect
                label="选择平台"
                value={selPlatform}
                onChange={(value) => setSelPlatform(value ? Number(value) : "")}
                options={[
                  { value: "", label: "请选择..." },
                  ...platforms.map((platform) => ({ value: platform.id, label: platform.name })),
                ]}
              />
              {selectedPlatform && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-gh-border bg-gh-canvas-subtle px-3 py-2">
                  <PlatformLogo name={selectedPlatform.name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gh-text truncate">
                      {selectedPlatform.name}
                    </div>
                    <div className="text-xs text-gh-text-secondary">将绑定到该平台</div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            {
              <>
                <Button variant="ghost" onClick={() => setShowBind(false)}>
                  取消
                </Button>
                <Button variant="default" onClick={handleBind} disabled={!selPlatform}>
                  绑定
                </Button>
              </>
            }
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ========== 凭证导入 Modal ==========
const AddEmailModal: React.FC<{
  open: boolean;
  onClose: () => void;
  defaultGroupId: number | null;
  onPoolChanged?: () => void | Promise<void>;
}> = ({ open, onClose, defaultGroupId, onPoolChanged }) => {
  const { refreshAccounts, refreshEmails, groups } = useApp();

  const [groupId, setGroupId] = useState<number | "">("");
  const [provider, setProvider] = useState("outlook");
  const [gmailMethod, setGmailMethod] = useState<"oauth" | "app-password">("oauth");
  const [customImapHost, setCustomImapHost] = useState("");
  const [customImapPort, setCustomImapPort] = useState("993");
  const [credentialText, setCredentialText] = useState("");
  const [addToPool, setAddToPool] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AccountImportResult | null>(null);
  const [progress, setProgress] = useState<{
    processed: number;
    total: number;
    imported: number;
    skipped: number;
    failed: number;
  } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (open) {
      setGroupId(defaultGroupId ?? "");
      setResult(null);
    }
  }, [open, defaultGroupId]);

  const reset = () => {
    setGroupId("");
    setProvider("outlook");
    setGmailMethod("oauth");
    setCustomImapHost("");
    setCustomImapPort("993");
    setCredentialText("");
    setAddToPool(false);
    setResult(null);
  };

  const handleSave = async () => {
    if (!credentialText.trim()) return;
    setLoading(true);
    setResult(null);
    setProgress({ processed: 0, total: 0, imported: 0, skipped: 0, failed: 0 });
    startedAtRef.current = Date.now();
    setElapsed(0);
    try {
      const job = await api.startEmailImport(credentialText, {
        provider,
        group_id: groupId || null,
        add_to_pool: addToPool,
        custom_imap_host: customImapHost,
        custom_imap_port: Number(customImapPort) || 993,
      });
      await pollImport(job.job_id);
      // 不清空表单，让用户可以查看结果后继续导入或关闭
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  const pollImport = (jobId: string): Promise<void> =>
    new Promise((resolve) => {
      const tick = async () => {
        setElapsed(Math.round((Date.now() - startedAtRef.current) / 1000));
        try {
          const snap = await api.getImportJob(jobId);
          setProgress({
            processed: snap.processed,
            total: snap.total,
            imported: snap.imported,
            skipped: snap.skipped,
            failed: snap.failed,
          });
          if (snap.status === "done") {
            const res = snap.result;
            if (res) {
              setResult(res);
              await Promise.all([
                refreshAccounts(),
                refreshEmails(),
                addToPool ? onPoolChanged?.() : Promise.resolve(),
              ]);
              if (res.imported > 0) toast.success(`成功导入 ${res.imported} 个账户`);
              if (res.skipped > 0) toast.info(`跳过 ${res.skipped} 个重复账户`);
              if (res.failed > 0) toast.error(`${res.failed} 个账户导入失败`);
            }
            resolve();
          } else if (snap.status === "error") {
            toast.error(snap.error || "导入失败");
            resolve();
          } else {
            setTimeout(tick, 400);
          }
        } catch (err: any) {
          toast.error(err.message);
          resolve();
        }
      };
      void tick();
    });

  const handleClose = () => {
    reset();
    onClose();
  };

  const isOutlook = provider === "outlook";
  const isGmail = provider === "gmail";
  const isGmailOAuth = isGmail && gmailMethod === "oauth";
  const isCustom = provider === "custom";
  const hasResult = result !== null;
  const totalProcessed = (result?.imported ?? 0) + (result?.skipped ?? 0) + (result?.failed ?? 0);
  const lineCount = credentialText
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("#")).length;
  const progressTotal = progress?.total ?? lineCount;
  const progressPct =
    progressTotal > 0
      ? Math.min(100, Math.round(((progress?.processed ?? 0) / progressTotal) * 100))
      : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>凭证导入</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* 导入结果摘要 */}
          {hasResult && (
            <div className="rounded-lg border border-gh-border bg-gh-canvas-inset overflow-hidden">
              <div className="px-4 py-3 border-b border-gh-border bg-gh-canvas-subtle">
                <span className="text-sm font-semibold text-gh-text">导入结果</span>
                <span className="text-xs text-gh-text-secondary ml-2">
                  共处理 {totalProcessed} 个账户
                </span>
              </div>
              <div className="px-4 py-3">
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <div className="text-center p-2 rounded-md bg-gh-success/10 border border-gh-success/20">
                    <div className="text-lg font-bold text-gh-success tabular-nums">
                      {result.imported}
                    </div>
                    <div className="text-[11px] text-gh-text-secondary">成功导入</div>
                  </div>
                  <div className="text-center p-2 rounded-md bg-gh-warning/10 border border-gh-warning/20">
                    <div className="text-lg font-bold text-gh-warning tabular-nums">
                      {result.skipped}
                    </div>
                    <div className="text-[11px] text-gh-text-secondary">跳过（重复）</div>
                  </div>
                  <div className="text-center p-2 rounded-md bg-gh-danger/10 border border-gh-danger/20">
                    <div className="text-lg font-bold text-gh-danger tabular-nums">
                      {result.failed}
                    </div>
                    <div className="text-[11px] text-gh-text-secondary">失败</div>
                  </div>
                </div>
                {/* 错误详情 */}
                {(result.errors?.length ?? 0) > 0 && (
                  <details className="mt-2">
                    <summary className="text-xs text-gh-text-muted cursor-pointer hover:text-gh-text">
                      查看 {result.errors.length} 条错误详情（含{" "}
                      {result.errors_total ?? result.errors.length} 条）
                    </summary>
                    <div className="mt-2 max-h-40 overflow-y-auto space-y-1">
                      {result.errors.map((err, i) => (
                        <div
                          key={i}
                          className="text-xs font-mono px-2 py-1 rounded-sm bg-gh-danger/5 border border-gh-danger/10"
                        >
                          <span className="text-gh-text-secondary">#{err.line}</span>
                          {err.email && (
                            <span className="text-gh-text-muted ml-2">{err.email}</span>
                          )}
                          <span className="text-gh-danger ml-2">{err.error}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
                {result.errors_total > (result.errors?.length ?? 0) && (
                  <p className="text-xs text-gh-text-secondary mt-1">
                    仅显示前 {result.errors.length} 条，共 {result.errors_total} 条错误
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 导入进度 (异步 job, 实时可见, 避免"卡在导入中"的焦虑) */}
          {loading && !hasResult && (
            <div className="rounded-lg border border-gh-border bg-gh-canvas-inset overflow-hidden">
              <div className="px-4 py-3 border-b border-gh-border bg-gh-canvas-subtle flex items-center justify-between">
                <span className="text-sm font-semibold text-gh-text">
                  正在导入 {lineCount} 条凭证…
                </span>
                <span className="text-xs text-gh-text-secondary tabular-nums">
                  已等待 {elapsed}s
                </span>
              </div>
              <div className="px-4 py-3 space-y-2">
                <div className="flex justify-between text-xs text-gh-text-secondary tabular-nums">
                  <span>
                    已处理 {progress?.processed ?? 0} / {progressTotal}
                  </span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-gh-border/40 overflow-hidden">
                  <div
                    className="h-full bg-gh-accent transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="text-xs text-gh-text-secondary tabular-nums">
                  成功 {progress?.imported ?? 0} · 跳过 {progress?.skipped ?? 0} · 失败{" "}
                  {progress?.failed ?? 0}
                </div>
                <p className="text-[11px] text-gh-text-muted leading-relaxed">
                  导入在后台逐条写入：进度条持续前进说明一切正常；关闭弹窗不会中断导入。
                </p>
              </div>
            </div>
          )}

          {/* 分组 */}
          <OptionSelect
            label="分组"
            value={groupId}
            onChange={(value) => setGroupId(value ? Number(value) : "")}
            options={[
              { value: "", label: "无分组" },
              ...groups.map((group) => ({ value: group.id, label: group.name })),
            ]}
          />

          {/* 服务商 */}
          <OptionSelect
            label="服务商"
            value={provider}
            onChange={(value) => {
              setProvider(value);
              setResult(null);
            }}
            options={[
              { value: "outlook", label: "Microsoft Outlook" },
              { value: "gmail", label: "Google Gmail" },
              { value: "auto", label: "自动识别" },
              { value: "yahoo", label: "Yahoo" },
              { value: "qq", label: "QQ 邮箱" },
              { value: "163", label: "163 邮箱" },
              { value: "126", label: "126 邮箱" },
              { value: "aliyun", label: "阿里邮箱" },
              { value: "custom", label: "自定义 IMAP" },
            ]}
          />

          {isGmail && (
            <>
              <OptionSelect
                label="Gmail 接入方式"
                value={gmailMethod}
                onChange={(value) => setGmailMethod(value as "oauth" | "app-password")}
                options={[
                  { value: "oauth", label: "Google 一键授权（OAuth）" },
                  { value: "app-password", label: "应用专用密码（IMAP，免 OAuth 配置）" },
                ]}
              />
              {gmailMethod === "app-password" && (
                <div className="rounded-md bg-gh-canvas-inset border border-gh-border px-3 py-2.5 text-xs text-gh-text-secondary leading-relaxed space-y-1.5">
                  <p>
                    应用专用密码（16 位）走 IMAP 直连，不需要配置 Google Cloud OAuth； 只要不在
                    Google 后台撤销，凭证不会像 OAuth Token 那样自动过期。
                  </p>
                  <p>
                    生成位置：Google 账号 → 安全 → 两步验证 → 应用专用密码（需先开启两步验证）。
                    密码显示形如 <code className="font-mono text-gh-text">abcd efgh ijkl mnop</code>
                    ，粘贴时无需手动去空格，系统会自动兼容。
                  </p>
                </div>
              )}
            </>
          )}

          {isGmailOAuth && (
            <GoogleOAuthCreatePath
              groupId={groupId || null}
              onChanged={async () => {
                await Promise.all([refreshAccounts(), refreshEmails()]);
              }}
            />
          )}

          {isCustom && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="IMAP 主机">
                <Input
                  value={customImapHost}
                  onChange={(e) => setCustomImapHost(e.target.value)}
                  placeholder="imap.example.com"
                />
              </Field>
              <Field label="IMAP 端口">
                <Input
                  type="number"
                  value={customImapPort}
                  onChange={(e) => setCustomImapPort(e.target.value)}
                />
              </Field>
            </div>
          )}

          {/* 凭证输入 */}
          {!isGmailOAuth && (
            <div>
              <label className="text-xs font-medium text-gh-text-muted block mb-1.5">
                凭证信息（每行一个账户）
              </label>
              <textarea
                value={credentialText}
                onChange={(e) => setCredentialText(e.target.value)}
                className="w-full min-h-40 bg-gh-canvas-inset border border-gh-border rounded-md px-3 py-2 text-sm text-gh-text font-mono focus:outline-hidden focus:border-gh-accent"
                placeholder={
                  isOutlook
                    ? "邮箱----密码----client_id----refresh_token"
                    : isGmail
                      ? "邮箱----16位应用专用密码（如 abcd efgh ijkl mnop）"
                      : "邮箱----IMAP授权码/应用密码"
                }
              />
              <p className="text-xs text-gh-text-secondary mt-1.5">
                {isOutlook
                  ? "Outlook 格式：邮箱----密码----client_id----refresh_token"
                  : isGmail
                    ? "格式：邮箱----16位应用专用密码，每行一个；密码可带空格，系统自动兼容"
                    : "格式：邮箱----IMAP授权码/应用密码"}
              </p>
            </div>
          )}

          {/* 导入到邮箱池 */}
          {!isGmailOAuth && (
            <Field
              orientation="horizontal"
              label={<span className="text-sm text-gh-text-secondary">导入到邮箱池</span>}
            >
              <Checkbox
                checked={addToPool}
                onCheckedChange={(state) => setAddToPool(state === true)}
              />
            </Field>
          )}
        </div>
        <DialogFooter>
          {
            <>
              <Button variant="ghost" onClick={handleClose}>
                {hasResult ? "关闭" : "取消"}
              </Button>
              {!isGmailOAuth && (
                <Button variant="default" onClick={handleSave} disabled={loading || loading}>
                  {loading && <Spin size="sm" />}
                  {loading ? "导入中…" : hasResult ? "继续导入" : "导入"}
                </Button>
              )}
            </>
          }
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ========== 邮箱设置 Modal ==========
const accountSyncTime = (account: EmailAccount | undefined): string | null => {
  if (!account) return null;
  return account.last_fetch_at || account.last_refresh_at || null;
};

const TimeInfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const display: string = value ? formatDateTimeFull(value) : "未记录";
  const relative: string = value ? formatRelativeTime(value) : "—";
  return (
    <div className="flex items-baseline justify-between gap-2 text-xs">
      <span className="text-gh-text-secondary shrink-0">{label}</span>
      <span
        className="text-gh-text truncate text-right"
        title={relative === "—" ? undefined : `${label}：${relative}`}
      >
        {display}
      </span>
    </div>
  );
};

const EmailSettingsModal: React.FC<{
  emailId: number | null;
  onClose: () => void;
  onPoolChanged?: () => void | Promise<void>;
}> = ({ emailId, onClose, onPoolChanged }) => {
  const {
    emails,
    groups,
    tags,
    organizeEmail,
    addAlias,
    accounts,
    refreshAccounts,
    refreshEmails,
  } = useApp();

  const email = emails.find((e) => e.id === emailId);
  const account = (accounts || []).find((a) => a.id === email?.email_account_id);
  const [activeTab, setActiveTab] = useState<"info" | "credentials">("info");
  const [primaryAddress, setPrimaryAddress] = useState("");
  const [label, setLabel] = useState("");
  const [groupId, setGroupId] = useState<number | "">("");
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [createdTags, setCreatedTags] = useState<Tag[]>([]);
  const [creatingTag, setCreatingTag] = useState(false);
  const [newAlias, setNewAlias] = useState("");
  const [loading, setLoading] = useState(false);
  // Credential fields
  const [credPwd, setCredPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [credCid, setCredCid] = useState("");
  const [credRtk, setCredRtk] = useState("");
  const [credStatus, setCredStatus] = useState("active");
  const [credentialAccount, setCredentialAccount] = useState<EmailAccount | null>(null);
  // Account remark (多行备注)
  const [remark, setRemark] = useState("");
  // 浏览器通知
  const [notifyEnabled, setNotifyEnabled] = useState(true);
  // 邮箱池
  const [inPool, setInPool] = useState(false);
  const [initialInPool, setInitialInPool] = useState(false);
  const [poolLoaded, setPoolLoaded] = useState(false);
  // 已有别名列表
  const settingsAccount = credentialAccount ?? account;
  const aliases = (settingsAccount?.usable_emails || []).filter((u) => u.kind === "alias");
  const availableTags = useMemo(() => {
    const existingIds: Set<number> = new Set(tags.map((tag: Tag) => tag.id));
    return [...tags, ...createdTags.filter((tag: Tag) => !existingIds.has(tag.id))];
  }, [createdTags, tags]);

  useEffect(() => {
    if (email) {
      setPrimaryAddress(email.address);
      setLabel(email.label || "");
      setGroupId(email.group?.id || "");
      setTagIds(email.tags?.map((t) => t.id) || []);
      setCredentialAccount(null);
      setCredPwd("");
      setCredCid("");
      setCredRtk("");
      setCredStatus("active");
      setInPool(false);
      setInitialInPool(false);
      setPoolLoaded(false);
      setShowPwd(false);
      setRemark("");
      setNewTagName("");
      setNotifyEnabled(email.notify_enabled !== false);
    }
  }, [email]);

  // 加载凭证信息
  useEffect(() => {
    if (!email?.email_account_id) {
      setCredentialAccount(null);
      return;
    }
    let cancelled = false;
    const accountId: number = email.email_account_id;
    api
      .getEmailAccount(accountId)
      .then((acc: EmailAccount) => {
        if (cancelled) return;
        setCredentialAccount(acc);
        setPrimaryAddress(acc.primary_address);
        setCredPwd(acc.imap_password || "");
        setCredCid(acc.client_id || "");
        setCredRtk("");
        setCredStatus(acc.status || "active");
        setRemark(acc.remark || "");
      })
      .catch(() => {
        if (!cancelled) setCredentialAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [email?.email_account_id]);

  // 加载邮箱池状态
  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    const emailId = email.id;
    setPoolLoaded(false);
    setInPool(false);
    setInitialInPool(false);
    api
      .listPoolEntries()
      .then((entries: any) => {
        if (cancelled) return;
        const currentInPool = getPoolEmailIdSet(entries).has(emailId);
        setInPool(currentInPool);
        setInitialInPool(currentInPool);
      })
      .catch(() => {
        if (!cancelled) {
          setInPool(false);
          setInitialInPool(false);
        }
      })
      .finally(() => {
        if (!cancelled) setPoolLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [email?.id]);

  const handleSave = async () => {
    if (!email) return;
    const normalizedAddress = primaryAddress.trim().toLowerCase();
    if (email.kind === "primary" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedAddress)) {
      toast.error("请输入有效的邮箱地址");
      return;
    }
    setLoading(true);
    try {
      await organizeEmail(email.id, {
        label,
        group_id: groupId || null,
        tag_ids: tagIds,
      });
      if (email.email_account_id) {
        await api.updateEmailAccount(email.email_account_id, {
          email: email.kind === "primary" ? normalizedAddress : undefined,
          password: credPwd || null,
          client_id: credCid || null,
          refresh_token: credRtk || null,
          group_id: groupId || null,
          status: credStatus,
          remark: remark || null,
        });
      }
      if (inPool && !initialInPool && email.email_account_id) {
        await api.addPoolEntry(email.id);
        await onPoolChanged?.();
        setInitialInPool(true);
      } else if (!inPool && initialInPool && email.email_account_id) {
        await api.removePoolEntry(email.id);
        await onPoolChanged?.();
        setInitialInPool(false);
      }
      toast.success("已保存");
      refreshAccounts();
      refreshEmails();
      onClose();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddAlias = async () => {
    if (!email || !newAlias) return;
    if (!email.email_account_id) {
      toast.error("该邮箱没有关联的账户");
      return;
    }
    try {
      await addAlias(email.email_account_id, newAlias);
      toast.success("别名已添加");
      setNewAlias("");
      refreshAccounts();
      refreshEmails();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateTag = async (): Promise<void> => {
    const name: string = newTagName.trim();
    if (!name) return;
    setCreatingTag(true);
    try {
      const tag = await api.createTag(name);
      setCreatedTags((current: Tag[]) =>
        current.some((item: Tag) => item.id === tag.id) ? current : [...current, tag],
      );
      setTagIds((current: number[]) => (current.includes(tag.id) ? current : [...current, tag.id]));
      setNewTagName("");
      toast.success("标签已创建");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setCreatingTag(false);
    }
  };

  const handleCopyAlias = (address: string): void => {
    void copyText(
      address,
      () => toast.success("已复制别名邮箱"),
      () => toast.error("复制失败，请手动复制"),
    );
  };

  const handleEmailNotifyToggle = async (value: boolean): Promise<void> => {
    if (!email) return;
    setNotifyEnabled(value);
    try {
      await api.toggleEmailNotify(email.id, value);
      await refreshEmails();
      toast.success(value ? "该邮箱的通知与转发已开启" : "该邮箱的通知与转发已暂停");
    } catch (err: any) {
      setNotifyEnabled(!value);
      toast.error(err.message);
    }
  };

  const isOutlook = settingsAccount?.provider === "outlook";
  const isGmail = settingsAccount?.provider === "gmail";

  const handleGoogleAuthorized = async (): Promise<void> => {
    if (!email?.email_account_id) return;
    const refreshedAccount = await api.getEmailAccount(email.email_account_id);
    setCredentialAccount(refreshedAccount);
    setCredPwd(refreshedAccount.imap_password || "");
    setCredCid(refreshedAccount.client_id || "");
    setCredRtk("");
    await Promise.all([refreshAccounts(), refreshEmails()]);
  };

  return (
    <Dialog
      open={!!emailId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>邮箱设置</DialogTitle>
        </DialogHeader>
        {email && (
          <div className="space-y-4">
            {/* Tab bar */}
            <div className="flex border-b border-gh-border -mx-5 -mt-4 px-5">
              <button
                type="button"
                onClick={() => setActiveTab("info")}
                className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === "info"
                    ? "border-gh-accent text-gh-accent"
                    : "border-transparent text-gh-text-muted hover:text-gh-text"
                }`}
              >
                信息
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("credentials")}
                className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === "credentials"
                    ? "border-gh-accent text-gh-accent"
                    : "border-transparent text-gh-text-muted hover:text-gh-text"
                }`}
              >
                凭证
              </button>
            </div>

            {activeTab === "info" && (
              <>
                {/* 账号时间信息: 首次导入 / 最近更新邮件 / 最近刷新凭证 / 最近刷新失败 */}
                <div className="px-3 py-2.5 rounded-md bg-gh-canvas-inset border border-gh-border space-y-1.5">
                  <div className="text-xs font-medium text-gh-text-muted">账号时间信息</div>
                  <TimeInfoRow label="首次导入" value={settingsAccount?.created_at || ""} />
                  <TimeInfoRow label="最近更新邮件" value={settingsAccount?.last_fetch_at || ""} />
                  <TimeInfoRow
                    label="最近刷新凭证"
                    value={settingsAccount?.last_refresh_at || ""}
                  />
                  <TimeInfoRow
                    label="刷新凭证失败"
                    value={settingsAccount?.refresh_failed_at || ""}
                  />
                </div>

                {email.kind === "primary" ? (
                  <div>
                    <Field label="邮箱地址">
                      <Input
                        type="email"
                        value={primaryAddress}
                        onChange={(event) => setPrimaryAddress(event.target.value)}
                        placeholder="name@example.com"
                      />
                    </Field>
                    {primaryAddress.trim().toLowerCase() !== email.address.toLowerCase() && (
                      <p className="mt-1.5 text-xs text-gh-warning">
                        修改主地址后，旧 OAuth Token 将失效，需要重新授权。
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-md bg-gh-canvas-inset border border-gh-border">
                    <div className="text-xs text-gh-text-secondary">别名邮箱</div>
                    <div className="text-sm font-mono text-gh-text">{email.address}</div>
                  </div>
                )}

                {/* 备注名称 */}
                <Field label="备注名称">
                  <Input
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="例如：主邮箱"
                  />
                </Field>

                {/* 账号备注（多行） */}
                <div>
                  <label className="text-xs font-medium text-gh-text-muted block mb-1.5">
                    账号备注
                  </label>
                  <textarea
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="添加账号备注信息…"
                    rows={3}
                    className="w-full bg-gh-canvas-inset border border-gh-border rounded-md px-3 py-2 text-sm text-gh-text placeholder:text-gh-text-secondary focus:outline-hidden focus:border-gh-accent resize-y"
                  />
                </div>

                {/* 分组 */}
                <OptionSelect
                  label="分组"
                  value={groupId}
                  onChange={(v) => setGroupId(v ? Number(v) : "")}
                  options={[
                    { value: "", label: "无分组" },
                    ...groups.map((g) => ({ value: g.id, label: g.name })),
                  ]}
                />

                {/* 邮箱池 */}
                {email.email_account_id ? (
                  <Field
                    orientation="horizontal"
                    title={poolLoaded ? undefined : "正在检测邮箱池状态…"}
                    label={inPool ? "已加入邮箱池" : "加入邮箱池"}
                  >
                    <Checkbox
                      checked={inPool}
                      onCheckedChange={(state) => setInPool(state === true)}
                      disabled={!poolLoaded}
                    />
                  </Field>
                ) : (
                  <div className="text-sm text-gh-text-secondary">无关联账户，不能加入邮箱池</div>
                )}

                {/* 浏览器通知 */}
                <Field orientation="horizontal" label="新邮件通知与转发">
                  <Checkbox
                    checked={notifyEnabled}
                    onCheckedChange={(state) => void handleEmailNotifyToggle(state === true)}
                  />
                </Field>

                {/* 别名邮箱 */}
                <div className="pt-3 border-t border-gh-border">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-gh-text-muted">别名邮箱</label>
                    {isOutlook && (
                      <a
                        href={OUTLOOK_ALIAS_MANAGE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-gh-accent hover:underline"
                      >
                        <IconLink size={11} />
                        设置别名邮箱
                      </a>
                    )}
                  </div>
                  {aliases.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {aliases.map((a) => (
                        <button
                          type="button"
                          key={a.id}
                          onClick={() => handleCopyAlias(a.address)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-gh-canvas-inset border border-gh-border text-xs text-gh-text-muted hover:text-gh-accent hover:border-gh-accent/40 transition-colors"
                          title="点击复制别名邮箱"
                        >
                          <span className="text-gh-text-secondary">#</span>
                          <span className="font-mono">{a.address}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Input
                      value={newAlias}
                      onChange={(e) => setNewAlias(e.target.value)}
                      placeholder="alias@domain.com"
                      className="flex-1"
                    />
                    <Button variant="outline" onClick={handleAddAlias} disabled={!newAlias}>
                      <IconPlus size={12} /> 添加
                    </Button>
                  </div>
                </div>

                {/* 标签 */}
                <div>
                  <label className="text-xs font-medium text-gh-text-muted block mb-1.5">
                    标签
                  </label>
                  <div className="flex gap-2 mb-2">
                    <Input
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleCreateTag();
                        }
                      }}
                      placeholder="输入新标签名称"
                      className="flex-1"
                    />
                    <Button
                      variant="outline"
                      onClick={handleCreateTag}
                      disabled={!newTagName.trim() || creatingTag}
                    >
                      {creatingTag && <Spin size="sm" />}
                      <IconPlus size={12} /> 新建
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableTags.length === 0 ? (
                      <div className="text-xs text-gh-text-secondary">
                        暂无标签，输入名称后新建。
                      </div>
                    ) : (
                      availableTags.map((t) => {
                        const active = tagIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            onClick={() =>
                              setTagIds(
                                active ? tagIds.filter((x) => x !== t.id) : [...tagIds, t.id],
                              )
                            }
                            className={`px-2.5 py-1 text-xs font-medium rounded-full border transition-all ${
                              active
                                ? "border-transparent"
                                : "border-gh-border text-gh-text-muted hover:border-gh-text-muted"
                            }`}
                            style={
                              active
                                ? {
                                    background: t.color + "20",
                                    borderColor: t.color + "50",
                                    color: t.color,
                                  }
                                : undefined
                            }
                          >
                            {active && <IconCheck size={11} className="mr-1 inline-block" />}
                            {t.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === "credentials" && (
              <>
                {email.email_account_id ? (
                  <>
                    {isGmail && (
                      <GoogleOAuthControls
                        accountId={email.email_account_id}
                        email={email.address}
                        onAuthorized={handleGoogleAuthorized}
                      />
                    )}

                    {/* 状态 */}
                    <OptionSelect
                      label="状态"
                      value={credStatus}
                      onChange={setCredStatus}
                      options={[
                        { value: "active", label: "正常" },
                        { value: "inactive", label: "停用" },
                      ]}
                    />

                    {/* 凭证信息 */}
                    <div className="pt-3 border-t border-gh-border">
                      <label className="text-xs font-semibold text-gh-text-muted block mb-3">
                        凭证信息
                      </label>
                      <div className="space-y-2">
                        {/* 密码 - 带显隐切换 */}
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-medium text-gh-text-muted">
                            {isOutlook ? "密码" : "IMAP 授权码 / 应用密码"}
                          </label>
                          <div className="relative">
                            <input
                              type={showPwd ? "text" : "password"}
                              value={credPwd}
                              onChange={(e) => setCredPwd(e.target.value)}
                              placeholder={isOutlook ? "Outlook 密码" : "IMAP 授权码或应用密码"}
                              className="w-full bg-gh-canvas-inset border border-gh-border rounded-md pl-3 pr-10 py-1.5 text-sm text-gh-text font-mono placeholder:text-gh-text-secondary focus:outline-hidden focus:border-gh-accent focus:ring-1 focus:ring-gh-accent/50 transition-colors"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPwd(!showPwd)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-sm text-gh-text-muted hover:text-gh-text transition-colors"
                              title={showPwd ? "隐藏密码" : "显示密码"}
                            >
                              {showPwd ? (
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                  <line x1="1" y1="1" x2="23" y2="23" />
                                </svg>
                              ) : (
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                              )}
                            </button>
                          </div>
                        </div>
                        {isGmail && (
                          <p className="text-[11px] text-gh-text-secondary leading-relaxed">
                            Gmail 应用专用密码为 16 位（如 abcd efgh ijkl mnop），粘贴时可带空格，
                            无需手动去空格；它不会像 OAuth Token 一样过期。
                          </p>
                        )}
                        {isOutlook && (
                          <>
                            <Field label="Client ID">
                              <Input
                                value={credCid}
                                onChange={(e) => setCredCid(e.target.value)}
                                placeholder="OAuth Client ID"
                              />
                            </Field>
                            <div>
                              <label className="text-xs font-medium text-gh-text-muted block mb-1.5">
                                Refresh Token（不填写则不更新）
                              </label>
                              {(settingsAccount?.has_refresh_token ||
                                settingsAccount?.refresh_token) && (
                                <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] text-gh-success">
                                  <IconCheck size={11} /> Refresh Token 已安全保存，页面不会回显
                                </div>
                              )}
                              <textarea
                                value={credRtk}
                                onChange={(e) => setCredRtk(e.target.value)}
                                placeholder="OAuth Refresh Token"
                                rows={3}
                                className="w-full bg-gh-canvas-inset border border-gh-border rounded-md px-3 py-2 text-sm text-gh-text font-mono focus:outline-hidden focus:border-gh-accent"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8 text-gh-text-muted text-sm">
                    该邮箱没有关联的账户，无法管理凭证
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <DialogFooter>
          {
            <>
              <Button variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button disabled={loading} variant="default" onClick={handleSave}>
                {loading && <Spin size="sm" />}
                保存
              </Button>
            </>
          }
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ========== SSE 进度条（增强版：实时成功/失败计数 + 最近账号列表 + 完成摘要） ==========
const SSEProgressBar: React.FC<{
  progress: SSERefreshEvent | null;
  running: boolean;
  onClose: () => void;
}> = ({ progress, running, onClose }) => {
  const [recentItems, setRecentItems] = useState<Array<{ email: string; success: boolean }>>([]);

  // Track per-account results in real-time
  useEffect(() => {
    if (progress?.type === "progress" && progress.email) {
      setRecentItems((prev) => {
        const next = [{ email: progress.email!, success: !!progress.success }, ...prev];
        return next.slice(0, 5); // keep last 5
      });
    }
  }, [progress]);

  // Reset on new run
  useEffect(() => {
    if (running) {
      setRecentItems([]);
    }
  }, [running]);

  if (!running) return null;

  const current = progress?.current ?? 0;
  const total = progress?.total ?? 1;
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  const successCount: number = recentItems.filter((x) => x.success).length;
  const failCount: number = recentItems.filter((x) => !x.success).length;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="border-b border-gh-border bg-gh-canvas-subtle overflow-hidden"
    >
      <div className="px-6 py-3">
        {/* 头部：标题 + 计数 */}
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2.5">
            <svg className="animate-spin h-4 w-4 text-gh-accent" viewBox="0 0 24 24" fill="none">
              <circle
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="3"
                className="opacity-25"
              />
              <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
            </svg>
            <span className="text-sm font-semibold text-gh-text">正在刷新 Token...</span>
            {/* 实时成功/失败计数 */}
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="flex items-center gap-1 text-gh-success">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-gh-success" />
                {successCount}
              </span>
              <span className="flex items-center gap-1 text-gh-danger">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-gh-danger" />
                {failCount}
              </span>
              <span className="text-gh-text-secondary">
                {current}/{total}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* 当前处理的邮箱 */}
            {progress?.email && (
              <span
                className="text-xs text-gh-text-secondary font-mono truncate max-w-56"
                title={progress.email}
              >
                {progress.email}
              </span>
            )}
            <button
              onClick={onClose}
              className="p-1 rounded-md text-gh-text-muted hover:text-gh-text hover:bg-gh-border/50 transition-colors"
            >
              <IconX size={14} />
            </button>
          </div>
        </div>

        {/* 进度条 */}
        <div className="h-1.5 bg-gh-canvas-inset rounded-full overflow-hidden mb-2">
          <motion.div
            className="h-full rounded-full transition-colors duration-500 bg-gradient-to-r from-gh-accent to-gh-purple"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 80, damping: 18 }}
          />
        </div>

        {/* 最近处理的账号列表 */}
        {recentItems.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {recentItems.map((item, i) => (
              <span
                key={`${item.email}-${i}`}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[11px] font-mono ${
                  item.success
                    ? "bg-gh-success/10 text-gh-success border border-gh-success/20"
                    : "bg-gh-danger/10 text-gh-danger border border-gh-danger/20"
                }`}
                title={item.email}
              >
                <span
                  className={`inline-block w-1 h-1 rounded-full ${item.success ? "bg-gh-success" : "bg-gh-danger"}`}
                />
                {item.email.length > 28 ? item.email.slice(0, 28) + "…" : item.email}
              </span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

// ========== 刷新确认弹窗 ==========
interface RefreshPreviewItem {
  id: number;
  email: string;
  provider?: string;
  status?: string;
  last_error?: string;
}

const RefreshConfirmModal: React.FC<{
  open: boolean;
  mode: "all" | "failed";
  accounts: RefreshPreviewItem[];
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, mode, accounts, loading, onConfirm, onCancel }) => {
  const title = mode === "all" ? "刷新全部账户" : "刷新失败账户";
  const description =
    mode === "all"
      ? "以下活跃账户将被刷新 Token，此操作可能需要较长时间。"
      : "以下上次刷新失败的账户将被重新刷新。";

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-gh-text-secondary">{description}</p>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <svg className="animate-spin h-6 w-6 text-gh-accent" viewBox="0 0 24 24" fill="none">
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="opacity-25"
                />
                <path d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" />
              </svg>
              <span className="ml-2 text-sm text-gh-text-secondary">正在获取账户列表…</span>
            </div>
          ) : accounts.length === 0 ? (
            <div className="text-center py-8 text-gh-text-secondary text-sm">
              <IconMail size={32} className="mx-auto mb-2 opacity-30" />
              {mode === "all" ? "没有需要刷新的账户" : "没有刷新失败的账户"}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 text-xs text-gh-text-secondary px-1">
                <span>
                  共 <span className="text-gh-text font-semibold">{accounts.length}</span>{" "}
                  个账户待刷新
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto border border-gh-border rounded-lg">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gh-canvas-subtle">
                    <tr className="border-b border-gh-border text-left text-xs text-gh-text-muted">
                      <th className="px-3 py-2 font-medium">邮箱</th>
                      <th className="px-3 py-2 font-medium w-16">服务商</th>
                      {mode === "failed" && <th className="px-3 py-2 font-medium">上次错误</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.id} className="border-b border-gh-border/50 hover:bg-gh-border/20">
                        <td className="px-3 py-2 font-mono text-xs text-gh-text truncate max-w-56">
                          {a.email}
                        </td>
                        <td className="px-3 py-2 text-xs text-gh-text-secondary">
                          {a.provider || "—"}
                        </td>
                        {mode === "failed" && (
                          <td
                            className="px-3 py-2 text-xs text-gh-danger truncate max-w-48"
                            title={a.last_error}
                          >
                            {a.last_error || "—"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          {
            <>
              <Button variant="ghost" onClick={onCancel} disabled={loading}>
                取消
              </Button>
              <Button
                variant="default"
                onClick={onConfirm}
                disabled={loading || accounts.length === 0 || loading}
              >
                {loading && <Spin size="sm" />}
                确认刷新 ({accounts.length})
              </Button>
            </>
          }
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ========== 主页面 ==========
export const Accounts: React.FC = () => {
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<UsableEmail | null>(null);
  const [selectedEmailIds, setSelectedEmailIds] = useState<Set<number>>(new Set());
  const [poolEmailIds, setPoolEmailIds] = useState<Set<number>>(new Set());
  const [bulkGroupOpen, setBulkGroupOpen] = useState(false);
  const [bulkGroupId, setBulkGroupId] = useState<number | "">("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState<SSERefreshEvent | null>(null);
  const [refreshRunning, setRefreshRunning] = useState(false);
  const [refreshConfirm, setRefreshConfirm] = useState<"all" | "failed" | null>(null);
  const [refreshPreviewAccounts, setRefreshPreviewAccounts] = useState<RefreshPreviewItem[]>([]);
  const [refreshPreviewLoading, setRefreshPreviewLoading] = useState(false);
  const [showTemp, setShowTemp] = useState(false); // 临时邮箱可见性: 侧边栏计数与列表共用
  const { emails, accounts, groups, refreshAccounts, refreshEmails } = useApp();

  const refreshTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // 轻量轮询分组 token 索引: 页面可见时定时刷新, 隐藏时暂停;
  // 本页的增删改会通过 context 立即触发刷新, 这里只兜底外部变化
  useGroupTokenStatusPolling(20000);

  const selectedEmails = useMemo(
    () => emails.filter((email) => selectedEmailIds.has(email.id)),
    [emails, selectedEmailIds],
  );

  const selectedAccountIds = useMemo(
    () =>
      Array.from(
        new Set(
          selectedEmails
            .map((email) => email.email_account_id)
            .filter((id): id is number => typeof id === "number"),
        ),
      ),
    [selectedEmails],
  );

  const refreshPoolEmailIds = React.useCallback(async () => {
    const entries = await api.listPoolEntries();
    setPoolEmailIds(getPoolEmailIdSet(entries));
  }, []);

  useEffect(() => {
    refreshPoolEmailIds().catch(() => setPoolEmailIds(new Set()));
  }, [refreshPoolEmailIds]);

  // 安全超时：防止 SSE 流异常时进度条永久卡住（兜底机制，正常由 complete 事件关闭）
  useEffect(() => {
    if (refreshRunning) {
      refreshTimeoutRef.current = setTimeout(
        () => {
          setRefreshRunning(false);
          toast.error("刷新超时（服务器可能已断开），请重试");
        },
        10 * 60 * 1000,
      ); // 10 分钟超时
    }
    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
    };
  }, [refreshRunning]);

  // 当选中的邮箱被删除时清空
  useEffect(() => {
    if (selectedEmail && !emails.find((e) => e.id === selectedEmail.id)) {
      setSelectedEmail(null);
    }
    const validEmailIds = new Set(emails.map((e) => e.id));
    setSelectedEmailIds((prev) => {
      const next = new Set(Array.from(prev).filter((id) => validEmailIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [emails, selectedEmail]);

  const toggleSelectEmail = (emailId: number): void => {
    setSelectedEmailIds((prev) => {
      const next = new Set(prev);
      if (next.has(emailId)) {
        next.delete(emailId);
      } else {
        next.add(emailId);
      }
      return next;
    });
  };

  // 打开刷新确认弹窗并加载待刷新账户列表
  const openRefreshConfirm = async (mode: "all" | "failed"): Promise<void> => {
    setRefreshConfirm(mode);
    setRefreshPreviewLoading(true);
    setRefreshPreviewAccounts([]);
    try {
      if (mode === "all") {
        const accts = await api.listEmailAccounts();
        setRefreshPreviewAccounts(
          accts
            .filter((a: any) => a.status === "active")
            .map((a: any) => ({
              id: a.id,
              email: a.primary_address || a.display_name || "—",
              provider: a.provider,
              status: a.status,
            })),
        );
      } else {
        // 获取刷新失败的账户
        const failedLogs = await api.getFailedRefreshLogs();
        // 从 accounts 中匹配失败账户信息
        const currentAccounts = accounts.length > 0 ? accounts : await api.listEmailAccounts();
        const failedMap = new Map<string, string>(); // email -> error_detail
        failedLogs.logs?.forEach((log: any) => {
          if (log.email && !failedMap.has(log.email)) {
            failedMap.set(log.email, log.error_detail || log.message || "");
          }
        });
        setRefreshPreviewAccounts(
          Array.from(failedMap.entries()).map(([email, error]) => {
            const matched = currentAccounts.find((a: any) => a.primary_address === email);
            return {
              id: matched?.id ?? 0,
              email,
              provider: matched?.provider,
              last_error: error,
            };
          }),
        );
      }
    } catch (err: any) {
      toast.error(err.message);
      setRefreshConfirm(null);
    } finally {
      setRefreshPreviewLoading(false);
    }
  };

  const handleBulkGroup = async (): Promise<void> => {
    const ids = Array.from(selectedEmailIds);
    if (ids.length === 0) return;
    setBulkLoading(true);
    try {
      await Promise.all(
        ids.map((id) => api.organizeUsableEmail(id, { group_id: bulkGroupId || null })),
      );
      await refreshEmails();
      toast.success(`已更新 ${ids.length} 个邮箱的分组`);
      setSelectedEmailIds(new Set());
      setBulkGroupOpen(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkAddToPool = async (): Promise<void> => {
    if (selectedEmails.length === 0) return;
    setBulkLoading(true);
    try {
      const currentPoolIds =
        poolEmailIds.size > 0 ? poolEmailIds : getPoolEmailIdSet(await api.listPoolEntries());
      const candidates = selectedEmails.filter(
        (email) => !!email.email_account_id && !currentPoolIds.has(email.id),
      );
      if (candidates.length === 0) {
        toast.info("选中的邮箱都已在邮箱池，或没有关联账户");
        return;
      }
      const results = await Promise.allSettled(
        candidates.map((email) => api.addPoolEntry(email.id)),
      );
      const success = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - success;
      await refreshPoolEmailIds();
      if (success > 0) {
        toast[failed > 0 ? "info" : "success"](`已加入邮箱池 ${success} 个邮箱`);
        setSelectedEmailIds(new Set());
      }
      if (failed > 0) toast.error(`${failed} 个邮箱加入失败或已存在`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBulkLoading(false);
    }
  };

  const doRefresh = async (): Promise<void> => {
    const mode = refreshConfirm;
    setRefreshConfirm(null);
    if (!mode) return;
    setRefreshRunning(true);
    setRefreshProgress(null);
    const url = mode === "all" ? "/email-accounts/refresh-all" : "/email-accounts/refresh-failed";
    try {
      // POST: 触发刷新是有副作用的操作, 不应走 GET
      await streamRefresh(url, {}, (e: SSERefreshEvent) => {
        setRefreshProgress(e);
        if (e.type === "complete") {
          setRefreshRunning(false);
          setRefreshProgress(null);
          toast[(e.failed ?? 0) > 0 ? "error" : "success"](
            `刷新完成: 成功 ${e.success ?? 0}, 失败 ${e.failed ?? 0}`,
          );
          refreshAccounts();
          refreshEmails();
        }
      });
    } catch (err: any) {
      toast.error(err.message);
      setRefreshRunning(false);
    }
  };

  const handleRefreshSelected = async (): Promise<void> => {
    const ids = selectedAccountIds;
    if (ids.length === 0) return;
    setRefreshRunning(true);
    setRefreshProgress(null);
    try {
      await streamRefresh(
        "/email-accounts/refresh/selected",
        { account_ids: ids },
        (e: SSERefreshEvent) => {
          setRefreshProgress(e);
          if (e.type === "complete") {
            setRefreshRunning(false);
            setRefreshProgress(null);
            toast[(e.failed ?? 0) > 0 ? "error" : "success"](
              `刷新完成: 成功 ${e.success ?? 0}, 失败 ${e.failed ?? 0}`,
            );
            setSelectedEmailIds(new Set());
            refreshAccounts();
            refreshEmails();
          }
        },
      );
    } catch (err: any) {
      toast.error(err.message);
      setRefreshRunning(false);
    }
  };

  const handleRefreshAccountDone = (): void => {
    refreshAccounts();
    refreshEmails();
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      <Topbar
        title="可用邮箱"
        subtitle="按分组管理可用邮箱、验证码读取、平台绑定和邮箱池操作"
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openRefreshConfirm("all")}
              disabled={refreshRunning}
              title="查看并确认刷新全部活跃账户的 Token"
            >
              <IconRefresh size={14} /> 刷新全部
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openRefreshConfirm("failed")}
              disabled={refreshRunning}
              title="查看并确认刷新上次失败的账户"
            >
              <IconAlertTriangle size={14} /> 刷新失败
            </Button>
            {selectedEmailIds.size > 0 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setBulkGroupId(
                      selectedGroupId === UNGROUPED_GROUP_ID || selectedGroupId == null
                        ? ""
                        : selectedGroupId,
                    );
                    setBulkGroupOpen(true);
                  }}
                  disabled={bulkLoading}
                >
                  <IconTag size={14} /> 分组选中 ({selectedEmailIds.size})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkAddToPool}
                  disabled={bulkLoading}
                >
                  <IconFolderPlus size={14} /> 加入邮箱池 ({selectedEmailIds.size})
                </Button>
                {selectedAccountIds.length > 0 && (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleRefreshSelected}
                    disabled={refreshRunning}
                  >
                    <IconRefresh size={14} /> 刷新选中源 ({selectedAccountIds.length})
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      <SSEProgressBar
        progress={refreshProgress}
        running={refreshRunning}
        onClose={() => {
          setRefreshRunning(false);
          setRefreshProgress(null);
        }}
      />

      <RefreshConfirmModal
        open={refreshConfirm !== null}
        mode={refreshConfirm ?? "all"}
        accounts={refreshPreviewAccounts}
        loading={refreshPreviewLoading}
        onConfirm={doRefresh}
        onCancel={() => setRefreshConfirm(null)}
      />

      <Dialog
        open={bulkGroupOpen}
        onOpenChange={(open) => {
          if (!open) setBulkGroupOpen(false);
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>批量分组</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-gh-text-secondary">
              将选中的 {selectedEmailIds.size} 个邮箱移动到目标分组。
            </p>
            <OptionSelect
              label="目标分组"
              value={bulkGroupId}
              onChange={(v) => setBulkGroupId(v ? Number(v) : "")}
              options={[
                { value: "", label: "无分组" },
                ...groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          </div>
          <DialogFooter>
            {
              <>
                <Button
                  variant="ghost"
                  onClick={() => setBulkGroupOpen(false)}
                  disabled={bulkLoading}
                >
                  取消
                </Button>
                <Button
                  variant="default"
                  onClick={handleBulkGroup}
                  disabled={selectedEmailIds.size === 0 || bulkLoading}
                >
                  {bulkLoading && <Spin size="sm" />}
                  更新分组 ({selectedEmailIds.size})
                </Button>
              </>
            }
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <GroupSidebar
          selectedGroupId={selectedGroupId}
          onSelect={(id) => {
            setSelectedGroupId(id);
            setSelectedEmail(null);
          }}
          showTemp={showTemp}
        />
        <EmailList
          groupId={selectedGroupId}
          selectedEmailId={selectedEmail?.id || null}
          onSelect={setSelectedEmail}
          selectedEmailIds={selectedEmailIds}
          poolEmailIds={poolEmailIds}
          onToggleEmailSelect={toggleSelectEmail}
          onRefreshAccount={handleRefreshAccountDone}
          onPoolChanged={refreshPoolEmailIds}
          showTemp={showTemp}
          onToggleShowTemp={() => setShowTemp((value) => !value)}
        />
        <EmailDetail email={selectedEmail} />
      </div>
    </div>
  );
};
