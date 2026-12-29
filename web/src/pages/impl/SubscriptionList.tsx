import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  ItemTrigger,
} from "@hx/ui/ui/item";
import type React from "react";
import { IconActivity, IconPause, IconPlay, IconTrash } from "../../components/icons";
import type { RouterSubscription } from "../../types/messaging";
import { describeDelivery, describeFilter } from "./subscription_snippets";

interface Props {
  items: RouterSubscription[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onWatch: (id: number) => void;
  onToggle: (item: RouterSubscription) => void;
  onRemove: (item: RouterSubscription) => Promise<void>;
}

/** 订阅列表: 点名称选中, 尾部实时查看 / 暂停恢复 / 删除 */
export const SubscriptionList: React.FC<Props> = ({
  items,
  selectedId,
  onSelect,
  onWatch,
  onToggle,
  onRemove,
}) => (
  <Card className="gap-0 overflow-hidden py-0">
    {items.length === 0 ? (
      <Empty size="compact">
        <EmptyDescription>还没有订阅。</EmptyDescription>
      </Empty>
    ) : (
      <ItemGroup className="gap-1 p-2">
        {items.map((item) => {
          const active = item.status === "active";
          return (
            <Item key={item.id} active={item.id === selectedId} className="flex-wrap">
              <ItemContent className="min-w-0">
                <ItemTitle className="flex w-full flex-wrap items-center gap-2">
                  <ItemTrigger onClick={() => onSelect(item.id)}>
                    #{item.id} {item.name || "未命名"}
                  </ItemTrigger>
                  <Badge variant="outline" dot={active ? "success" : "warning"}>
                    {active ? "运行中" : "已暂停"}
                  </Badge>
                  {item.delivery === "webhook" && <Badge variant="secondary">Webhook</Badge>}
                  <span className="flex-1" />
                  <Badge variant="outline" dot="info">
                    积压 {item.backlog ?? 0}
                    {item.backlog_capped ? "+" : ""}
                  </Badge>
                </ItemTitle>
                <ItemDescription className="font-mono">
                  {item.address || item.source}
                </ItemDescription>
                <ItemDescription>
                  {describeFilter(item.filter)} · {describeDelivery(item)}
                </ItemDescription>
              </ItemContent>
              <ItemActions reveal="always" className="basis-full">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!active}
                  onClick={() => onWatch(item.id)}
                >
                  <IconActivity size={12} />
                  实时查看
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onToggle(item)}>
                  {active ? <IconPause size={12} /> : <IconPlay size={12} />}
                  {active ? "暂停" : "恢复"}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => void onRemove(item)}>
                  <IconTrash size={12} />
                  删除
                </Button>
              </ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
    )}
  </Card>
);
