import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import { Input } from "@hx/ui/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  ItemTrigger,
} from "@hx/ui/ui/item";
import type React from "react";
import { IconEdit, IconSearch, IconTrash } from "../../../components/icons";
import type { Platform } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";

interface PlatformListProps {
  platforms: Platform[];
  counts: Record<number, number>;
  selectedId: number | null;
  query: string;
  onQueryChange: (value: string) => void;
  onSelect: (id: number) => void;
  onEdit: (platform: Platform) => void;
  onDelete: (platform: Platform) => void;
}

export const PlatformList: React.FC<PlatformListProps> = ({
  platforms,
  counts,
  selectedId,
  query,
  onQueryChange,
  onSelect,
  onEdit,
  onDelete,
}) => (
  <>
    <div className="border-b p-3">
      <Input
        aria-label="搜索平台"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="搜索平台..."
        leading={<IconSearch size={14} />}
        size="sm"
      />
    </div>
    <div className="flex-1 overflow-y-auto p-2">
      {platforms.length === 0 ? (
        <Empty size="compact">
          <EmptyDescription>暂无平台</EmptyDescription>
        </Empty>
      ) : (
        <ItemGroup highlight="slide" roving>
          {platforms.map((p) => (
            <Item key={p.id} active={selectedId === p.id} size="lg">
              <ItemMedia>
                <PlatformLogo name={p.name} size="sm" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  <ItemTrigger onClick={() => onSelect(p.id)}>{p.name}</ItemTrigger>
                </ItemTitle>
                <ItemDescription>{counts[p.id] || 0} 个邮箱绑定</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`编辑 ${p.name}`}
                  title="编辑"
                  onClick={() => onEdit(p)}
                >
                  <IconEdit size={13} />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`删除 ${p.name}`}
                  title="删除"
                  onClick={() => onDelete(p)}
                >
                  <IconTrash size={13} />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  </>
);
