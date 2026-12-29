import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Reorder } from "framer-motion";
import { useState } from "react";
import { toast } from "sonner";
import { IconCheckSquare, IconFolderPlus, IconTrash, IconX } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { Group } from "../../../types";
import { UNGROUPED_GROUP_ID } from "../constants";
import { errorMessage } from "../model/errors";
import { CreateGroupDialog } from "./CreateGroupDialog";
import { EditGroupDialog } from "./EditGroupDialog";
import { AllGroupsRow, GroupItem, UngroupedRow } from "./GroupItem";
import { useGroupSelection, useGroupSidebar } from "./useGroupSidebar";

interface GroupSidebarProps {
  selectedGroupId: number | null;
  onSelect: (id: number | null) => void;
  showTemp: boolean;
  className?: string;
  /** 窄屏返回按钮 */
  headerLeading?: React.ReactNode;
}

/**
 * 分组栏; 窄屏作为单栏之一
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function GroupSidebar({
  selectedGroupId,
  onSelect,
  showTemp,
  className,
  headerLeading,
}: GroupSidebarProps): React.JSX.Element {
  const { groups, deleteGroup, deleteGroups } = useApp();
  const { counts, tokenCounts, orderedGroups, handleReorder, patrollingTarget, runPatrol } =
    useGroupSidebar(showTemp);
  const selection = useGroupSelection();
  const [showNew, setShowNew] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const confirmDelete = async (): Promise<void> => {
    const id: number | null = deleteConfirmId;
    if (!id) return;
    try {
      await deleteGroup(id);
      if (selectedGroupId === id) onSelect(null);
      toast.success("分组已删除");
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const confirmBulkDelete = async (): Promise<void> => {
    const ids: number[] = Array.from(selection.selectedIds);
    if (ids.length === 0) return;
    try {
      await deleteGroups(ids);
      toast.success(`已删除 ${ids.length} 个分组`);
      if (selectedGroupId !== null && ids.includes(selectedGroupId)) onSelect(null);
      selection.clear();
      setBulkDeleteOpen(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    }
  };

  const editingGroup: Group | undefined = groups.find((g: Group) => g.id === editingId);

  return (
    <nav
      aria-label="分组"
      className={`flex min-h-0 flex-col overflow-hidden bg-sidebar ${className ?? ""}`}
    >
      <div className="flex h-12 items-center justify-between gap-1 border-b px-3">
        {headerLeading}
        <span className="flex-1 text-xs font-semibold tracking-wider text-muted-foreground">
          分组
        </span>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-pressed={selection.selectionMode}
            onClick={() => selection.setMode(!selection.selectionMode)}
            className="aria-pressed:bg-brand-soft aria-pressed:text-brand"
            title={selection.selectionMode ? "退出多选" : "多选删除"}
            aria-label={selection.selectionMode ? "退出多选" : "多选删除"}
          >
            <IconCheckSquare size={14} />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setShowNew(true)}
            title="新建分组"
            aria-label="新建分组"
          >
            <IconFolderPlus size={14} />
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
        <AllGroupsRow
          selected={selectedGroupId === null}
          count={counts.all}
          onClick={() => onSelect(null)}
        />
        <Reorder.Group
          axis="y"
          values={orderedGroups}
          onReorder={handleReorder}
          className="space-y-0.5"
        >
          {orderedGroups.map((g: Group) => (
            <GroupItem
              key={g.id}
              group={g}
              count={counts.byGroup.get(g.id) || 0}
              tokenCount={tokenCounts.byGroup.get(g.id)}
              patrolling={patrollingTarget === g.id}
              selected={selectedGroupId === g.id}
              selectionMode={selection.selectionMode}
              isSelected={selection.selectedIds.has(g.id)}
              onClick={() => (selection.selectionMode ? selection.toggle(g.id) : onSelect(g.id))}
              onToggleSelect={() => selection.toggle(g.id)}
              onEdit={() => setEditingId(g.id)}
              onDelete={() => setDeleteConfirmId(g.id)}
              onPatrol={() => void runPatrol(g.id)}
            />
          ))}
        </Reorder.Group>
        <UngroupedRow
          selected={selectedGroupId === UNGROUPED_GROUP_ID}
          count={counts.ungrouped}
          tokenCount={tokenCounts.ungrouped}
          patrolling={patrollingTarget === "ungrouped"}
          onClick={() => onSelect(UNGROUPED_GROUP_ID)}
          onPatrol={() => void runPatrol("ungrouped")}
        />
      </div>

      {selection.selectionMode && (
        <div className="shrink-0 space-y-1.5 border-t p-2">
          <div className="text-xs text-muted-foreground">
            已选{" "}
            <span className="font-medium tabular-nums text-brand">
              {selection.selectedIds.size}
            </span>{" "}
            个分组
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="destructive"
              size="sm"
              className="flex-1"
              disabled={selection.selectedIds.size === 0}
              onClick={() => setBulkDeleteOpen(true)}
            >
              <IconTrash size={12} /> 删除
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="flex-1"
              onClick={() => selection.setMode(false)}
            >
              <IconX size={12} /> 取消
            </Button>
          </div>
        </div>
      )}

      <CreateGroupDialog open={showNew} onClose={() => setShowNew(false)} />
      <EditGroupDialog
        key={editingId ?? "none"}
        group={editingGroup}
        onClose={() => setEditingId(null)}
      />
      <ConfirmDialog
        open={deleteConfirmId !== null}
        title="删除分组"
        tone="destructive"
        description="确定删除该分组吗？此操作不可撤销。"
        confirmLabel="删除"
        onConfirm={confirmDelete}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        title="删除分组"
        tone="destructive"
        description={`确定删除选中的 ${selection.selectedIds.size} 个分组吗？此操作不可撤销。`}
        confirmLabel="删除"
        onConfirm={confirmBulkDelete}
        onOpenChange={(open) => !open && setBulkDeleteOpen(false)}
      />
    </nav>
  );
}
