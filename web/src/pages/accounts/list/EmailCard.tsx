import { Badge } from "@hx/ui/ui/badge";
import { Card } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { memo, useState } from "react";
import { toast } from "sonner";
import { IconCheck, IconCopy } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { EmailAccount, Tag, UsableEmail } from "../../../types";
import { accountCredentialState, type CredentialState } from "../../../utils/credential";
import { formatRelativeTime } from "../../../utils/time";
import { tint } from "../../../utils/tint";
import { COPY_FAILED } from "../constants";
import { accountSyncTime, copyText, getAccountAliases } from "../model/emails";
import { copyAlias, EmailAvatar } from "../parts";
import { EmailCardFooter } from "./EmailCardFooter";
import { useEmailStatusActions } from "./useEmailStatusActions";

const KIND_LABELS: Record<string, string> = { primary: "主邮箱", temp: "临时邮箱" };

function CredentialStrip({
  state,
  account,
  onRefresh,
}: {
  state: CredentialState;
  account: EmailAccount | undefined;
  onRefresh?: () => void;
}): React.JSX.Element | null {
  if (state === "none") return null;
  const valid: boolean = state === "valid";
  const detail: string = valid
    ? account?.last_refresh_at
      ? `刷新于 ${formatRelativeTime(account.last_refresh_at)}`
      : ""
    : account?.refresh_failed_at
      ? `失败于 ${formatRelativeTime(account.refresh_failed_at)}`
      : "点击刷新";
  const className = `relative z-10 mt-2 flex w-full items-center gap-1.5 rounded-r-md border-l-2 py-1 pr-1.5 pl-2 text-left text-[11px] font-medium ${
    valid
      ? "border-success bg-success/5 text-success"
      : "border-destructive bg-destructive/5 text-destructive"
  }`;
  const content = (
    <>
      <span
        className={`inline-block size-1.5 shrink-0 rounded-full ${valid ? "bg-success" : "bg-destructive"}`}
      />
      <span className="shrink-0">{valid ? "凭证有效" : "凭证失效"}</span>
      <span className="ml-auto truncate text-[10px] font-normal opacity-70">{detail}</span>
    </>
  );
  const title: string = valid
    ? `凭证有效 — 最近刷新 ${account?.last_refresh_at || "—"}`
    : `凭证失效 — 刷新失败于 ${account?.refresh_failed_at || "—"}，点击可重新刷新`;
  if (!onRefresh) {
    return (
      <div className={className} title={title}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onRefresh}
      className={`${className} hover:bg-destructive/10`}
      title={title}
    >
      {content}
    </button>
  );
}

interface EmailCardProps {
  email: UsableEmail;
  account: EmailAccount | undefined;
  selected: boolean;
  onSelect: (email: UsableEmail) => void;
  onSettings: (emailId: number) => void;
  selectedForBulk: boolean;
  onToggleBulkSelect: (emailId: number) => void;
  onRefreshAccount?: () => void;
}

export const EmailCard = memo(function EmailCard({
  email,
  account,
  selected,
  onSelect,
  onSettings,
  selectedForBulk,
  onToggleBulkSelect,
  onRefreshAccount,
}: EmailCardProps): React.JSX.Element {
  const { refreshAccounts, refreshEmails } = useApp();
  const [copied, setCopied] = useState(false);
  const [aliasesExpanded, setAliasesExpanded] = useState(false);
  const actions = useEmailStatusActions(
    email,
    () => {
      refreshAccounts();
      refreshEmails();
    },
    onRefreshAccount,
  );
  const aliases: UsableEmail[] = getAccountAliases(account);
  const credState: CredentialState = accountCredentialState(account);
  const hasAccount = !!email.email_account_id;
  const cardName: string = email.label || account?.display_name || email.address;

  const handleCopy = (): void => {
    void copyText(
      email.address,
      () => {
        setCopied(true);
        toast.success("已复制邮箱地址");
        setTimeout(() => setCopied(false), 1500);
      },
      () => toast.error(COPY_FAILED),
    );
  };

  return (
    <Card
      data-selected={selected || undefined}
      className={`relative block cursor-pointer gap-0 p-3 transition-colors duration-150 hover:border-ring data-[selected]:border-brand data-[selected]:bg-brand-soft ${
        email.status === "inactive" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="relative z-10 shrink-0 pt-1">
          <Checkbox
            checked={selectedForBulk}
            onCheckedChange={() => onToggleBulkSelect(email.id)}
            title="选择此邮箱用于批量操作"
            aria-label={`选择 ${email.address} 用于批量操作`}
            className="gap-0"
          />
        </div>
        <EmailAvatar email={email} size="sm" />
        <div className="min-w-0 flex-1">
          {/* 整卡点击区: ::after 铺满卡片 */}
          <button
            type="button"
            onClick={() => onSelect(email)}
            aria-pressed={selected}
            className="mb-1 flex w-full min-w-0 items-center gap-1.5 text-left after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            <span className="truncate text-sm font-medium">{cardName}</span>
            {email.status !== "active" && (
              <span className="shrink-0 text-[10px] text-muted-foreground">{email.status}</span>
            )}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="group/copy relative z-10 inline-flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground transition-colors duration-150 hover:text-brand"
          >
            <span className="shrink-0 text-[11px] text-brand">
              {KIND_LABELS[email.kind] ?? "自定义邮箱"}
            </span>
            <span className="truncate">{email.address}</span>
            {copied ? (
              <IconCheck size={12} className="shrink-0 text-success" />
            ) : (
              <IconCopy
                size={12}
                className="shrink-0 opacity-0 transition-opacity group-hover/copy:opacity-100"
              />
            )}
          </button>
        </div>
      </div>

      <CredentialStrip
        state={credState}
        account={account}
        onRefresh={
          credState === "invalid" && hasAccount ? () => void actions.refreshToken() : undefined
        }
      />

      {aliases.length > 0 && (
        <div className="relative z-10 mt-2 pl-11">
          <button
            type="button"
            onClick={() => setAliasesExpanded((value: boolean) => !value)}
            aria-expanded={aliasesExpanded}
            className="text-[11px] text-muted-foreground transition-colors duration-150 hover:text-brand"
          >
            {aliasesExpanded ? "收起别名邮箱" : `展开 ${aliases.length} 个别名邮箱`}
          </button>
          {aliasesExpanded && (
            <div className="mt-1.5 space-y-1">
              {aliases.map((alias: UsableEmail) => (
                <button
                  type="button"
                  key={alias.id}
                  onClick={() => copyAlias(alias.address)}
                  className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground transition-colors duration-150 hover:text-brand"
                  title="点击复制别名邮箱"
                >
                  <span aria-hidden="true">#</span>
                  <span className="truncate font-mono">{alias.address}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {email.tags && email.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {email.tags.map((t: Tag) => (
            <Badge variant="outline" key={t.id} style={tint(t.color)}>
              {t.name}
            </Badge>
          ))}
        </div>
      )}

      <EmailCardFooter
        email={email}
        lastSyncAt={accountSyncTime(account)}
        canRefresh={hasAccount && !!onRefreshAccount}
        actions={actions}
        onSettings={() => onSettings(email.id)}
      />
    </Card>
  );
});
