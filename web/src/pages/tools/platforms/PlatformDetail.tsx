import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyContent, EmptyDescription } from "@hx/ui/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@hx/ui/ui/item";
import type React from "react";
import { IconChevronLeft, IconLink, IconPlus, IconShield } from "../../../components/icons";
import type { Platform } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";
import type { PlatformEmailBinding } from "./usePlatformBindings";

interface PlatformDetailProps {
  platform: Platform;
  count: number;
  bindings: PlatformEmailBinding[];
  onAddEmail: () => void;
  onBack: () => void;
}

export const PlatformDetail: React.FC<PlatformDetailProps> = ({
  platform,
  count,
  bindings,
  onAddEmail,
  onBack,
}) => (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex items-center gap-4 border-b px-4 py-4 sm:px-6">
      <Button
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        aria-label="返回列表"
        onClick={onBack}
      >
        <IconChevronLeft size={16} />
      </Button>
      <PlatformLogo name={platform.name} size="lg" className="shadow-md" />
      <div className="min-w-0">
        <h2 className="truncate text-xl font-bold">{platform.name}</h2>
        <div className="mt-1 text-sm text-muted-foreground">{count} 个绑定</div>
      </div>
    </div>

    <div className="flex-1 overflow-auto p-4 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <IconShield size={14} /> 绑定的邮箱
        </h3>
        <Button size="sm" variant="outline" onClick={onAddEmail}>
          <IconPlus size={12} /> 添加邮箱
        </Button>
      </div>
      {bindings.length === 0 ? (
        <Empty size="compact" variant="outline">
          <EmptyDescription>暂无邮箱绑定到此平台</EmptyDescription>
          <EmptyContent>
            <Button size="sm" variant="ghost" onClick={onAddEmail}>
              <IconPlus size={12} /> 添加邮箱
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {bindings.map((binding) => (
            <Item key={binding.id} variant="outline">
              <ItemMedia variant="icon" className="bg-info/10 text-info">
                <IconLink size={14} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{binding.email.address}</ItemTitle>
                {(binding.notes || binding.email.label) && (
                  <ItemDescription>{binding.notes || binding.email.label}</ItemDescription>
                )}
              </ItemContent>
              <ItemActions reveal="always">
                <Badge variant="outline" dot="success">
                  已绑定
                </Badge>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  </div>
);
