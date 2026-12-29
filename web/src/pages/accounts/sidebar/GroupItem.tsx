import { Checkbox } from "@hx/ui/ui/checkbox";
import { Reorder, useDragControls } from "framer-motion";
import type React from "react";
import {
  IconEdit,
  IconGripVertical,
  IconMail,
  IconRefresh,
  IconTag,
  IconTrash,
} from "../../../components/icons";
import type { Group } from "../../../types";
import type { TokenCount } from "./useGroupSidebar";

const ROW =
  "group flex items-center gap-1 rounded-md px-1.5 py-1.5 text-sm transition-colors duration-150 text-muted-foreground hover:bg-accent hover:text-foreground data-[active]:bg-brand-soft data-[active]:text-brand";
const ICON_BUTTON =
  "shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors duration-150 hover:text-brand focus-visible:outline-2 focus-visible:outline-ring";
// 计数在悬停/聚焦时让位给操作按钮; 触屏没有悬停, 两者常显
const COUNT_SLOT =
  "flex shrink-0 items-center gap-1 overflow-hidden transition-all duration-200 max-w-14 group-hover:max-w-0 group-hover:opacity-0 group-focus-within:max-w-0 group-focus-within:opacity-0 pointer-coarse:max-w-14 pointer-coarse:opacity-100";
const ACTION_SLOT =
  "flex shrink-0 items-center gap-0.5 overflow-hidden transition-all duration-200 max-w-0 opacity-0 group-hover:max-w-16 group-hover:opacity-100 group-focus-within:max-w-16 group-focus-within:opacity-100 pointer-coarse:max-w-16 pointer-coarse:opacity-100";

function Count({ count, token }: { count: number; token?: TokenCount }): React.JSX.Element {
  const valid: number = token?.valid ?? 0;
  return (
    <>
      <span className="text-xs tabular-nums">{count}</span>
      {valid > 0 && (
        <span
          className="text-[10px] tabular-nums text-success"
          title={`${token?.total ?? count} 个账号, ${valid} 个 token 有效`}
        >
          {valid}✓
        </span>
      )}
    </>
  );
}

function PatrolButton({
  patrolling,
  title,
  onPatrol,
}: {
  patrolling: boolean;
  title: string;
  onPatrol: () => void;
}): React.JSX.Element {
  if (patrolling) {
    return <IconRefresh size={12} className="shrink-0 animate-spin text-brand" />;
  }
  return (
    <button
      type="button"
      onClick={onPatrol}
      className={ICON_BUTTON}
      title={title}
      aria-label={title}
    >
      <IconRefresh size={12} />
    </button>
  );
}

interface GroupItemProps {
  group: Group;
  count: number;
  tokenCount?: TokenCount;
  patrolling: boolean;
  selected: boolean;
  selectionMode: boolean;
  isSelected: boolean;
  onClick: () => void;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPatrol: () => void;
}

export function GroupItem(props: GroupItemProps): React.JSX.Element {
  const { group, count, tokenCount, patrolling, selected, selectionMode, isSelected } = props;
  const dragControls = useDragControls();
  return (
    <Reorder.Item
      value={group}
      dragListener={false}
      dragControls={dragControls}
      className="relative"
    >
      <div className={ROW} data-active={selected || undefined}>
        <button
          type="button"
          onPointerDown={(e) => dragControls.start(e)}
          className="shrink-0 cursor-grab rounded-sm p-0.5 text-muted-foreground/50 hover:text-foreground active:cursor-grabbing"
          title="拖拽排序"
          aria-label="拖拽排序"
        >
          <IconGripVertical size={12} />
        </button>
        {selectionMode && (
          <Checkbox
            checked={isSelected}
            onCheckedChange={props.onToggleSelect}
            aria-label={isSelected ? "取消选择" : "选择此分组"}
            className="gap-0"
          />
        )}
        <button
          type="button"
          onClick={props.onClick}
          aria-current={selected || undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-xs"
            style={{
              background: group.color,
              boxShadow: selected ? `0 0 6px ${group.color}` : "none",
            }}
          />
          <span className="flex-1 truncate">{group.name}</span>
        </button>
        <span className={selectionMode ? "flex shrink-0 items-center gap-1" : COUNT_SLOT}>
          <Count count={count} token={tokenCount} />
        </span>
        {!selectionMode && (
          <span className={patrolling ? "flex shrink-0 items-center" : ACTION_SLOT}>
            <PatrolButton
              patrolling={patrolling}
              title="巡查本组账号 Token（批量刷新）"
              onPatrol={props.onPatrol}
            />
            {!patrolling && (
              <>
                <button
                  type="button"
                  onClick={props.onEdit}
                  className={ICON_BUTTON}
                  title="编辑分组"
                  aria-label="编辑分组"
                >
                  <IconEdit size={12} />
                </button>
                <button
                  type="button"
                  onClick={props.onDelete}
                  className={`${ICON_BUTTON} hover:text-destructive`}
                  title="删除分组"
                  aria-label="删除分组"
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
}

interface FixedRowProps {
  selected: boolean;
  count: number;
  onClick: () => void;
}

export function AllGroupsRow({ selected, count, onClick }: FixedRowProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected || undefined}
      data-active={selected || undefined}
      className={`${ROW} w-full gap-2`}
    >
      <IconMail size={13} className="shrink-0" />
      <span className="flex-1 truncate text-left">全部</span>
      <span className="shrink-0 text-xs tabular-nums">{count}</span>
    </button>
  );
}

interface UngroupedRowProps extends FixedRowProps {
  tokenCount: TokenCount;
  patrolling: boolean;
  onPatrol: () => void;
}

export function UngroupedRow(props: UngroupedRowProps): React.JSX.Element {
  return (
    <div className={ROW} data-active={props.selected || undefined}>
      <IconTag size={13} className="ml-0.5 shrink-0" />
      <button
        type="button"
        onClick={props.onClick}
        aria-current={props.selected || undefined}
        className="min-w-0 flex-1 truncate pl-1 text-left"
      >
        未分组
      </button>
      <span className={COUNT_SLOT}>
        <Count count={props.count} token={props.tokenCount} />
      </span>
      <span className={props.patrolling ? "flex shrink-0 items-center" : ACTION_SLOT}>
        <PatrolButton
          patrolling={props.patrolling}
          title="巡查未分组账号的 Token"
          onPatrol={props.onPatrol}
        />
      </span>
    </div>
  );
}
