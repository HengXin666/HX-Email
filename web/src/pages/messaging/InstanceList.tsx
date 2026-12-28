import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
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
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { IconLink, IconTrash, IconZap } from "../../components/icons";
import type { MessagingInstance } from "../../types";
import { isEmbedded } from "./useQqLogin";

type Dot = "success" | "warning" | "destructive" | "muted";

const STATUS: Record<string, { label: string; dot: Dot }> = {
  stopped: { label: "未连接", dot: "muted" },
  connecting: { label: "连接中", dot: "warning" },
  online: { label: "在线", dot: "success" },
  error: { label: "错误", dot: "destructive" },
};

const statusOf = (status: string) => STATUS[status] ?? { label: status, dot: "muted" as Dot };

interface Props {
  instances: MessagingInstance[];
  selectedId: number | null;
  busy: string | null;
  onOpen: (instance: MessagingInstance) => void;
  onConnect: (instance: MessagingInstance) => void;
  onDisconnect: (instance: MessagingInstance) => void;
  onLogin: (instance: MessagingInstance) => void;
  onStopEngine: (instance: MessagingInstance) => void;
  onDelete: (instance: MessagingInstance) => Promise<boolean>;
}

/** 我的实例: 点名称打开控制台, 尾部连接 / 扫码 / 关引擎 / 删除 */
export const InstanceList: React.FC<Props> = ({
  instances,
  selectedId,
  busy,
  onOpen,
  onConnect,
  onDisconnect,
  onLogin,
  onStopEngine,
  onDelete,
}) => {
  if (instances.length === 0) {
    return (
      <Empty size="compact" variant="outline">
        <EmptyDescription>还没有实例，点右上角「添加 QQ」即可开始</EmptyDescription>
      </Empty>
    );
  }
  return (
    <ItemGroup className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {instances.map((instance) => {
        const status = statusOf(instance.status);
        const connecting = busy === `connect-${instance.id}`;
        const stopping = busy === `engine-stop-${instance.id}`;
        return (
          <Item
            key={instance.id}
            variant="outline"
            active={selectedId === instance.id}
            className="flex-wrap"
          >
            <ItemContent className="min-w-40">
              <ItemTitle className="flex items-center gap-2">
                <ItemTrigger onClick={() => onOpen(instance)} className="truncate">
                  {instance.name}
                </ItemTrigger>
                <Badge variant="outline" dot={status.dot}>
                  {status.label}
                </Badge>
              </ItemTitle>
              <ItemDescription>
                {instance.kind.toUpperCase()} · {instance.config.api_base_url || "本地默认"}
              </ItemDescription>
            </ItemContent>
            <ItemActions reveal="always" className="flex-wrap max-sm:w-full max-sm:justify-end">
              {instance.status === "online" ? (
                <Button size="sm" variant="ghost" onClick={() => onDisconnect(instance)}>
                  断开
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={connecting}
                  onClick={() => onConnect(instance)}
                >
                  {connecting && <Spin size="sm" />}
                  连接
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => onLogin(instance)}>
                <IconLink size={14} />
                扫码
              </Button>
              {isEmbedded(instance) && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={stopping}
                  title="彻底关闭内置引擎（停止容器，释放内存）"
                  onClick={() => onStopEngine(instance)}
                >
                  {stopping ? <Spin size="sm" /> : <IconZap size={14} />}关
                </Button>
              )}
              <ConfirmDialog
                tone="destructive"
                title={`确认删除实例「${instance.name}」？`}
                confirmLabel="删除"
                onConfirm={async () => {
                  if (!(await onDelete(instance))) throw new Error("删除失败");
                }}
                trigger={
                  <Button size="sm" variant="destructive" aria-label={`删除 ${instance.name}`}>
                    <IconTrash size={14} />
                  </Button>
                }
              />
            </ItemActions>
          </Item>
        );
      })}
    </ItemGroup>
  );
};
