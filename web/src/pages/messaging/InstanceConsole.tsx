import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import { Input } from "@hx/ui/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@hx/ui/ui/item";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useState } from "react";
import { IconZap } from "../../components/icons";
import type { MessagingGroup } from "../../types";
import { type GroupAction, GroupActionDialog } from "./GroupActionDialog";
import type { useConsole } from "./useConsole";

type ConsoleState = ReturnType<typeof useConsole>;

const Placeholder: React.FC<{ text: string }> = ({ text }) => (
  <Empty size="compact">
    <EmptyDescription>{text}</EmptyDescription>
  </Empty>
);

/** 实例控制台: 会话列表, 消息与发送, 群组管理 */
export const InstanceConsole: React.FC<{ state: ConsoleState; instanceId: number }> = ({
  state,
  instanceId,
}) => {
  const [action, setAction] = useState<{ group: MessagingGroup; kind: GroupAction } | null>(null);
  const { conversations, groups, messages, activeChat } = state;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-sm">会话</CardTitle>
        </CardHeader>
        <CardContent className="max-h-80 overflow-y-auto px-2">
          {conversations.length === 0 ? (
            <Placeholder text="无会话（需先扫码登录）" />
          ) : (
            <ItemGroup size="sm" roving>
              {conversations.map((conversation) => (
                <Item
                  key={`${conversation.chat_type}-${conversation.chat_id}`}
                  asChild
                  size="sm"
                  active={activeChat?.chat_id === conversation.chat_id}
                >
                  <button type="button" onClick={() => void state.selectConversation(conversation)}>
                    <ItemContent>
                      <ItemTitle className="truncate">
                        {conversation.name || conversation.chat_id}
                      </ItemTitle>
                    </ItemContent>
                    <Badge
                      variant="outline"
                      dot={conversation.chat_type === "group" ? "info" : "muted"}
                    >
                      {conversation.chat_type === "group" ? "群" : "私聊"}
                    </Badge>
                  </button>
                </Item>
              ))}
            </ItemGroup>
          )}
        </CardContent>
      </Card>

      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="truncate text-sm">
            {activeChat ? activeChat.name || activeChat.chat_id : "消息"}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-3 px-4">
          <ul aria-label="消息" className="max-h-80 flex-1 space-y-2 overflow-y-auto">
            {messages.length === 0 ? (
              <Placeholder text="选择会话查看消息" />
            ) : (
              messages.map((message) => {
                const mine = message.direction === "outbound";
                return (
                  <li
                    key={`${message.message_id}-${message.created_at}`}
                    data-mine={mine || undefined}
                    className="max-w-[85%] rounded-lg border bg-muted px-3 py-2 text-xs data-[mine]:ml-auto data-[mine]:border-brand/40 data-[mine]:bg-brand-soft"
                  >
                    <div className="mb-0.5 text-muted-foreground">
                      {mine ? "我" : message.sender_name || message.sender_id}
                    </div>
                    <div className="whitespace-pre-wrap text-foreground">{message.text}</div>
                  </li>
                );
              })
            )}
          </ul>
          {activeChat && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void state.send();
              }}
            >
              <Input
                aria-label="消息内容"
                value={state.sendText}
                onChange={(event) => state.setSendText(event.target.value)}
                placeholder="输入消息，Enter 发送"
              />
              <Button type="submit" size="sm" disabled={state.sending}>
                {state.sending ? <Spin size="sm" /> : <IconZap size={14} />}
                发送
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-sm">群组管理</CardTitle>
        </CardHeader>
        <CardContent className="max-h-80 overflow-y-auto px-4">
          {groups.length === 0 ? (
            <Placeholder text="无群组" />
          ) : (
            <ItemGroup size="sm" className="gap-1">
              {groups.map((group) => (
                <Item key={group.group_id} size="sm" variant="outline">
                  <ItemContent>
                    <ItemTitle className="truncate">{group.name}</ItemTitle>
                    <ItemDescription>
                      {group.group_id} · {group.member_count} 人
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions reveal="always">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAction({ group, kind: "kick" })}
                    >
                      踢人
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAction({ group, kind: "ban" })}
                    >
                      禁言
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </CardContent>
      </Card>

      <GroupActionDialog instanceId={instanceId} target={action} onClose={() => setAction(null)} />
    </div>
  );
};
