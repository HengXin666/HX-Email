import { Badge } from "@hx/ui/ui/badge";
import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@hx/ui/ui/item";
import React from "react";
import type { EmailAccount, UsableEmail } from "../../types";
import { formatRelativeTime } from "../../utils/time";
import { tint } from "../../utils/tint";

interface OverviewEmailListProps {
  emails: UsableEmail[];
  accounts: EmailAccount[];
  selectedEmailId: number | null;
  onSelectEmail: (emailId: number) => void;
}

const VISIBLE_LIMIT = 12;

export function getEmailKindLabel(kind: UsableEmail["kind"]): string {
  if (kind === "primary") return "主邮箱";
  if (kind === "alias") return "别名";
  if (kind === "temp") return "临时";
  return "自定义";
}

function getEmailDisplayName(email: UsableEmail, accounts: EmailAccount[]): string {
  const account = accounts.find((item: EmailAccount) => item.id === email.email_account_id);
  return email.label || account?.display_name || email.address;
}

function getRelativeCreatedAt(email: UsableEmail): string {
  if (!email.created_at) return "未记录";
  return formatRelativeTime(email.created_at);
}

export const OverviewEmailList: React.FC<OverviewEmailListProps> = ({
  emails,
  accounts,
  selectedEmailId,
  onSelectEmail,
}) => (
  <div className="min-w-0">
    <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-5 py-2.5 text-xs">
      <div className="min-w-0">
        <div className="font-semibold tracking-wider text-muted-foreground uppercase">邮箱</div>
        <div className="truncate text-muted-foreground">
          最近 {Math.min(emails.length, VISIBLE_LIMIT)} 个可用邮箱
        </div>
      </div>
      <div className="hidden font-semibold tracking-wider text-muted-foreground uppercase sm:block">
        状态
      </div>
    </div>
    {emails.length === 0 ? (
      <Empty size="compact" animate="fade" className="py-16">
        <EmptyTitle as="p">暂无可用邮箱</EmptyTitle>
      </Empty>
    ) : (
      <ItemGroup roving size="lg" className="gap-1 p-2">
        {emails.slice(0, VISIBLE_LIMIT).map((email: UsableEmail) => (
          <Item
            key={email.id}
            asChild
            interactive
            active={selectedEmailId === email.id}
            className="flex-col items-stretch sm:flex-row sm:items-center"
          >
            <button type="button" onClick={() => onSelectEmail(email.id)}>
              <ItemContent>
                <ItemTitle className="truncate">{getEmailDisplayName(email, accounts)}</ItemTitle>
                <ItemDescription className="font-mono">{email.address}</ItemDescription>
              </ItemContent>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:max-w-[260px] sm:justify-end">
                <Badge variant={email.kind === "temp" ? "outline" : "secondary"}>
                  {getEmailKindLabel(email.kind)}
                </Badge>
                {email.group?.name && (
                  <Badge variant="outline" style={tint(email.group.color)}>
                    {email.group.name}
                  </Badge>
                )}
                <span className="whitespace-nowrap">{email.platform_binding_count ?? 0} 绑定</span>
                <span className="whitespace-nowrap">添加 {getRelativeCreatedAt(email)}</span>
              </span>
            </button>
          </Item>
        ))}
      </ItemGroup>
    )}
  </div>
);
