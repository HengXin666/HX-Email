import { Badge } from "@hx/ui/ui/badge";
import type React from "react";
import { IconClock, IconUser } from "../../../components/icons";
import type { EmailAccount, UsableEmail } from "../../../types";
import { tint } from "../../../utils/tint";
import { getAccountAliases } from "../model/emails";
import { AliasChips, ColorDot, EmailAvatar } from "../parts";

const KIND_BADGES: Record<string, { label: string; color: string }> = {
  primary: { label: "主邮箱", color: "var(--info)" },
  alias: { label: "别名", color: "var(--chart-4)" },
  temp: { label: "临时", color: "var(--chart-3)" },
};
const OTHER_KIND = { label: "自定义", color: "var(--muted-foreground)" };

interface DetailHeaderProps {
  email: UsableEmail;
  account: EmailAccount | undefined;
  elapsed: string;
  fetchResult: string | null;
  /** 窄屏返回按钮 */
  leading?: React.ReactNode;
}

export function DetailHeader({
  email,
  account,
  elapsed,
  fetchResult,
  leading,
}: DetailHeaderProps): React.JSX.Element {
  const aliases: UsableEmail[] = getAccountAliases(account);
  const kind = KIND_BADGES[email.kind] ?? OTHER_KIND;
  const active: boolean = email.status === "active";
  return (
    <header className="border-b bg-card px-4 py-4 sm:px-6">
      <div className="flex items-start gap-3">
        {leading}
        <EmailAvatar email={email} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{email.label || email.address}</h2>
            <Badge variant="outline" style={tint(kind.color)}>
              {kind.label}
            </Badge>
            <Badge variant="outline" dot={active ? "success" : "muted"}>
              {active ? "活跃" : email.status}
            </Badge>
          </div>
          <div className="mt-0.5 truncate font-mono text-sm text-muted-foreground">
            {email.address}
          </div>
          {email.group && (
            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <ColorDot color={email.group.color} />
              {email.group.name}
            </div>
          )}
        </div>
      </div>
      {account && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
          <IconUser size={12} />
          <span>
            关联账户：<span className="text-foreground">{account.display_name}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{account.provider}</span>
          {aliases.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{aliases.length} 个别名</span>
            </>
          )}
          <div className="flex-1" />
          {elapsed && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px]">
              <IconClock size={10} />
              {elapsed}
            </span>
          )}
          {fetchResult && <span>{fetchResult}</span>}
        </div>
      )}
      <AliasChips aliases={aliases} className="mt-3" />
    </header>
  );
}
