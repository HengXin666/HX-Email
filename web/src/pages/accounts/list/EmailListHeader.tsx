import { Button } from "@hx/ui/ui/button";
import { Chip, ChipGroup } from "@hx/ui/ui/chip-group";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import type React from "react";
import { IconClock, IconPlus, IconRefresh, IconSearch, IconTag } from "../../../components/icons";
import type { Group } from "../../../types";
import { SORT_OPTIONS } from "../constants";
import type { EmailSortOrder } from "../model/emails";
import { ColorDot } from "../parts";
import type { CredFilter } from "./useFilteredEmails";

interface EmailListHeaderProps {
  title: string;
  group: Group | undefined;
  count: number;
  refreshLabel: string;
  showTemp: boolean;
  onToggleShowTemp: () => void;
  onRefresh: () => void;
  onAdd: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  sortOrder: EmailSortOrder;
  onSortChange: (value: EmailSortOrder) => void;
  credFilter: CredFilter;
  onCredFilterChange: (value: CredFilter) => void;
  credCounts: { valid: number; invalid: number };
  /** 窄屏: 打开分组抽屉的按钮 */
  leading?: React.ReactNode;
}

export function EmailListHeader(props: EmailListHeaderProps): React.JSX.Element {
  return (
    <>
      <div className="border-b px-3 py-2">
        <div className="flex items-center gap-1">
          {props.leading}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {props.group && <ColorDot color={props.group.color} className="rounded-full" />}
            <h2 className="truncate text-sm font-semibold">{props.title}</h2>
            <span className="text-xs tabular-nums text-muted-foreground">{props.count}</span>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-pressed={props.showTemp}
            onClick={props.onToggleShowTemp}
            className="aria-pressed:bg-brand-soft aria-pressed:text-brand"
            title={props.showTemp ? "隐藏临时邮箱" : "显示临时邮箱（默认隐藏）"}
            aria-label="显示临时邮箱"
          >
            <IconTag size={14} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={props.onRefresh}
            title="刷新"
            aria-label="刷新"
          >
            <IconRefresh size={14} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={props.onAdd}
            title="添加邮箱"
            aria-label="添加邮箱"
          >
            <IconPlus size={14} />
          </Button>
        </div>
        {props.refreshLabel && (
          <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
            <IconClock size={10} />
            {props.refreshLabel}
          </div>
        )}
      </div>
      <div className="space-y-2 border-b px-3 py-2">
        <div className="flex items-center gap-2">
          <Input
            size="sm"
            className="min-w-0 flex-1"
            type="search"
            value={props.query}
            onChange={(e) => props.onQueryChange(e.target.value)}
            placeholder="搜索邮箱..."
            aria-label="搜索邮箱"
            leading={<IconSearch size={14} />}
          />
          <Field className="w-28 shrink-0">
            <OptionSelect
              value={props.sortOrder}
              onValueChange={(value) => props.onSortChange(value as EmailSortOrder)}
              options={SORT_OPTIONS}
              className="h-8 w-full min-w-0 text-xs"
            />
          </Field>
        </div>
        <ChipGroup
          size="sm"
          all="全部"
          value={props.credFilter === "all" ? null : props.credFilter}
          onValueChange={(value: string) =>
            props.onCredFilterChange((value || "all") as CredFilter)
          }
          aria-label="凭证状态筛选"
        >
          <Chip
            value="valid"
            count={props.credCounts.valid}
            icon={<span className="size-1.5 rounded-full bg-success" />}
          >
            凭证有效
          </Chip>
          <Chip
            value="invalid"
            count={props.credCounts.invalid}
            icon={<span className="size-1.5 rounded-full bg-destructive" />}
          >
            凭证失效
          </Chip>
        </ChipGroup>
      </div>
    </>
  );
}
