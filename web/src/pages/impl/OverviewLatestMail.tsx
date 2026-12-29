import { Badge } from "@hx/ui/ui/badge";
import { Empty, EmptyMedia, EmptyTitle } from "@hx/ui/ui/empty";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@hx/ui/ui/item";
import React from "react";
import { IconKey, IconMail } from "../../components/icons";
import type { LatestMailMessage } from "../../types";
import { formatRelativeTime } from "../../utils/time";
import { tint } from "../../utils/tint";

interface OverviewLatestMailProps {
  messages: LatestMailMessage[];
  selectedEmailId: number | null;
  onSelectEmail: (emailId: number) => void;
}

function bodyPreview(message: LatestMailMessage): string {
  const compactBody: string = message.body.replace(/\s+/g, " ").trim();
  return compactBody || "无正文预览";
}

export const OverviewLatestMail: React.FC<OverviewLatestMailProps> = ({
  messages,
  selectedEmailId,
  onSelectEmail,
}) => {
  if (messages.length === 0) {
    return (
      <Empty size="compact" animate="fade" className="py-16">
        <EmptyMedia variant="icon">
          <IconMail size={20} />
        </EmptyMedia>
        <EmptyTitle as="p">尚未收取邮件</EmptyTitle>
      </Empty>
    );
  }
  return (
    <ItemGroup roving size="lg" className="gap-1 p-2">
      {messages.map((message: LatestMailMessage) => (
        <Item
          key={message.id}
          asChild
          interactive
          active={selectedEmailId === message.usable_email_id}
          className="items-start"
        >
          <button type="button" onClick={() => onSelectEmail(message.usable_email_id)}>
            <ItemMedia variant="icon" className="mt-0.5 rounded-md bg-brand-soft text-brand">
              <IconMail size={14} />
            </ItemMedia>
            <ItemContent className="gap-0.5">
              <span className="flex min-w-0 items-center gap-2">
                <ItemTitle className="truncate">{message.subject || "(无主题)"}</ItemTitle>
                {message.folder === "junk" && (
                  <Badge
                    variant="outline"
                    title="该邮件来自垃圾邮件箱"
                    className="shrink-0 border-warning/30 bg-warning/10 text-warning"
                  >
                    垃圾邮件
                  </Badge>
                )}
                {message.verification_code && (
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-warning">
                    <IconKey size={11} /> {message.verification_code}
                  </span>
                )}
              </span>
              <ItemDescription>
                {message.from_address || "未知发件人"} · {bodyPreview(message)}
              </ItemDescription>
              <span className="mt-1 flex min-w-0 items-center gap-2">
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {message.address}
                </span>
                {message.group && (
                  <Badge variant="outline" style={tint(message.group.color)}>
                    {message.group.name}
                  </Badge>
                )}
                <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground">
                  {formatRelativeTime(message.received_at)}
                </span>
              </span>
            </ItemContent>
          </button>
        </Item>
      ))}
    </ItemGroup>
  );
};
