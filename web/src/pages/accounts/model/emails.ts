import type { EmailAccount, MailPoolEntry, UsableEmail } from "../../../types";
import { copyToClipboard } from "../../../utils/clipboard";
import { UNGROUPED_GROUP_ID } from "../constants";

export type EmailSortOrder = "asc" | "desc";

export function compareEmailCreatedAt(
  left: UsableEmail,
  right: UsableEmail,
  order: EmailSortOrder,
): number {
  const leftTime: number = Date.parse(left.created_at || "") || 0;
  const rightTime: number = Date.parse(right.created_at || "") || 0;
  if (leftTime !== rightTime) {
    return order === "asc" ? leftTime - rightTime : rightTime - leftTime;
  }
  return order === "asc" ? left.id - right.id : right.id - left.id;
}

export function getAccountAliases(account: EmailAccount | undefined): UsableEmail[] {
  return account?.usable_emails.filter((email: UsableEmail) => email.kind === "alias") || [];
}

export function accountSyncTime(account: EmailAccount | undefined): string | null {
  if (!account) return null;
  return account.last_fetch_at || account.last_refresh_at || null;
}

/** 卡片列表可见: 别名永远隐藏, 临时邮箱仅在 showTemp 时 */
export function isCardVisible(email: UsableEmail, showTemp: boolean): boolean {
  return email.kind !== "alias" && (showTemp || email.kind !== "temp");
}

export function inGroup(email: UsableEmail, groupId: number | null): boolean {
  if (groupId === null) return true;
  if (groupId === UNGROUPED_GROUP_ID) return email.group == null;
  return email.group?.id === groupId;
}

function includesQuery(value: string | undefined | null, query: string): boolean {
  return (value || "").toLowerCase().includes(query);
}

export function matchesQuery(
  email: UsableEmail,
  account: EmailAccount | undefined,
  query: string,
): boolean {
  if (!query) return true;
  return (
    includesQuery(email.address, query) ||
    includesQuery(email.label, query) ||
    includesQuery(account?.display_name, query) ||
    getAccountAliases(account).some(
      (alias: UsableEmail) =>
        includesQuery(alias.address, query) || includesQuery(alias.label, query),
    )
  );
}

export async function copyText(
  text: string,
  onCopied: () => void,
  onFailed?: () => void,
): Promise<void> {
  if (await copyToClipboard(text)) {
    onCopied();
    return;
  }
  onFailed?.();
}

export function getPoolEmailIdSet(entries: MailPoolEntry[]): Set<number> {
  const ids: Set<number> = new Set();
  for (const entry of entries) {
    const id: number | undefined = entry?.usable_email?.id;
    if (typeof id === "number" && Number.isFinite(id)) ids.add(id);
  }
  return ids;
}

export function formatRefreshLabel(iso: string | null): string {
  if (!iso) return "";
  const date: Date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diff: number = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return "刚刚刷新";
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前刷新`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前刷新`;
  return `${date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" })} 刷新`;
}

export function formatElapsed(since: Date): string {
  const diff: number = Math.floor((Date.now() - since.getTime()) / 1000);
  if (diff < 5) return "刚刚";
  if (diff < 60) return `${diff}秒前`;
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
  return `${Math.floor(diff / 3600)}小时前`;
}
